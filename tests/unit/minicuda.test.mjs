/* minicuda : CUDA C émulé sur le processeur (pas de GPU dans le navigateur ni en CI). Lancement asynchrone, mémoire
   CPU et GPU séparées, accès illégaux, erreurs CUDA collantes, configuration refusée, __syncthreads et mémoire
   partagée, atomiques, courses critiques détectées et reproduites. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cudaProgram } from "../../public/assets/js/lib/engines.js";

const RUNNER = fileURLToPath(new URL("../../scripts/run_py.py", import.meta.url));
const cuda = (code) => JSON.parse(spawnSync("python3", [RUNNER], { input: JSON.stringify({ code: cudaProgram(code), stdin: "" }), encoding: "utf8" }).stdout);
const ENTETE = "#include <stdio.h>\n#include <stdlib.h>\n";

test("addition de vecteurs : cudaMalloc, cudaMemcpy, grille arrondie au-dessus, garde if (i < n)", () => {
  const r = cuda(ENTETE + `__global__ void add(const float *a, const float *b, float *c, int n) {
  int i = blockIdx.x * blockDim.x + threadIdx.x;
  if (i < n) c[i] = a[i] + b[i];
}
int main(void) {
  int n = 300; size_t o = n * sizeof(float);
  float *a = (float *)malloc(o), *c = (float *)malloc(o); float *da, *dc;
  for (int i = 0; i < n; i++) a[i] = i;
  cudaMalloc(&da, o); cudaMalloc(&dc, o);
  cudaMemcpy(da, a, o, cudaMemcpyHostToDevice);
  add<<<(n + 127) / 128, 128>>>(da, da, dc, n);
  cudaMemcpy(c, dc, o, cudaMemcpyDeviceToHost);
  printf("%.0f %.0f\\n", c[1], c[299]);
  return 0;
}`);
  assert.equal(r.err, null); assert.equal(r.out, "2 598\n");
});

test("lancement asynchrone : printf du noyau à la synchronisation, oubli de synchronisation signalé", () => {
  const r = cuda(ENTETE + `__global__ void k(void) { printf("gpu %d\\n", threadIdx.x); }
int main(void) { k<<<1, 2>>>(); printf("cpu\\n"); cudaDeviceSynchronize(); k<<<1, 1>>>(); return 0; }`);
  assert.equal(r.err, null);
  assert.match(r.out, /^cpu\ngpu 0\ngpu 1\n\(Boucle : 1 lancement\(s\) de noyau jamais synchronisé/);
});

test("le CPU qui lit la mémoire du GPU plante ; le noyau qui lit malloc ou dépasse donne une erreur collante", () => {
  assert.match(cuda(ENTETE + "int main(void) { int *d; cudaMalloc(&d, 4); printf(\"%d\", d[0]); return 0; }").err, /Segmentation fault/);
  const r = cuda(ENTETE + `__global__ void k(int *v, int n) { v[threadIdx.x] = 1; }
int main(void) { int *d; cudaMalloc(&d, 4 * sizeof(int)); k<<<1, 8>>>(d, 4);
  cudaError_t e = cudaDeviceSynchronize(); printf("%s\\n", cudaGetErrorString(e));
  printf("%d\\n", cudaMemcpy(d, d, 4, cudaMemcpyDeviceToDevice)); return 0; }`);
  assert.equal(r.err, null);
  assert.equal(r.out, "an illegal memory access was encountered\n700\n");
  const muet = cuda(ENTETE + `__global__ void k(int *v) { v[threadIdx.x] = 1; }
int main(void) { int *d, h[4]; cudaMalloc(&d, 4 * sizeof(int)); k<<<1, 8>>>(d); cudaMemcpy(h, d, sizeof h, cudaMemcpyDeviceToHost); printf("fini\\n"); return 0; }`);
  assert.match(muet.out, /^fini\n\(Boucle : le noyau « k » s'est arrêté : écriture illégale de 4 octets .* après la fin d'un tableau de 16 octets \(élément 4\), par le thread \(4, 0, 0\)/);
});

test("configuration refusée : plus de 1024 threads par bloc, visible seulement par cudaGetLastError", () => {
  const r = cuda(ENTETE + `__global__ void k(void) {}
int main(void) { k<<<1, 2048>>>(); printf("%d %d\\n", cudaGetLastError(), cudaGetLastError()); return 0; }`);
  assert.equal(r.out, "9 0\n");
  assert.match(cuda(ENTETE + "__global__ void k(void) {}\nint main(void) { k<<<1, 2048>>>(); return 0; }").out, /^\(Boucle : lancement de « k » refusé/);
});

test("réduction en mémoire partagée avec __syncthreads, atomicAdd entre blocs ; la version naïve perd des mises à jour", () => {
  const r = cuda(ENTETE + `__global__ void red(const int *x, int *t, int n) {
  __shared__ int p[64]; int i = blockIdx.x * blockDim.x + threadIdx.x;
  p[threadIdx.x] = i < n ? x[i] : 0; __syncthreads();
  for (int s = blockDim.x / 2; s > 0; s >>= 1) { if (threadIdx.x < s) p[threadIdx.x] += p[threadIdx.x + s]; __syncthreads(); }
  if (threadIdx.x == 0) atomicAdd(t, p[0]);
}
__global__ void naif(const int *x, int *t, int n) { int i = blockIdx.x * blockDim.x + threadIdx.x; if (i < n) *t += x[i]; }
int main(void) { int h[200], r, *dx, *dt; for (int i = 0; i < 200; i++) h[i] = i;
  cudaMalloc(&dx, sizeof h); cudaMalloc(&dt, 4); cudaMemcpy(dx, h, sizeof h, cudaMemcpyHostToDevice);
  cudaMemset(dt, 0, 4); red<<<4, 64>>>(dx, dt, 200); cudaMemcpy(&r, dt, 4, cudaMemcpyDeviceToHost); printf("%d\\n", r);
  cudaMemset(dt, 0, 4); naif<<<4, 64>>>(dx, dt, 200); cudaMemcpy(&r, dt, 4, cudaMemcpyDeviceToHost); printf("%d\\n", r);
  return 0; }`);
  assert.equal(r.err, null);
  const [a, b] = r.out.split("\n");
  assert.equal(a, "19900"); assert.notEqual(b, "19900");
  assert.match(r.out, /course critique dans « naif »/); assert.doesNotMatch(r.out, /course critique dans « red »/);
});

test("barrière dans une branche divergente : erreur de lancement, dim3 en 2D", () => {
  const r = cuda(ENTETE + `__global__ void k(int *v) { if (threadIdx.x < 3) { __syncthreads(); } }
__global__ void img(int *v, int l) { int x = blockIdx.x * blockDim.x + threadIdx.x, y = blockIdx.y * blockDim.y + threadIdx.y; v[y * l + x] = x * 10 + y; }
int main(void) { int *v, h[16]; cudaMalloc(&v, 16 * sizeof(int));
  dim3 b(2, 2); dim3 g(2, 2); img<<<g, b>>>(v, 4); cudaMemcpy(h, v, sizeof h, cudaMemcpyDeviceToHost); printf("%d %d\\n", h[15], h[4]);
  k<<<1, 8>>>(v); printf("%d\\n", cudaDeviceSynchronize()); return 0; }`);
  assert.equal(r.err, null);
  assert.equal(r.out, "33 1\n719\n");
});
