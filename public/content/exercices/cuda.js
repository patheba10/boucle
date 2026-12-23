/* Exercices courts de la section CUDA du cours C++ : chaque réponse est vérifiée en exécutant le programme dans
   minicuda, l'émulateur CUDA du navigateur (scripts/validate.mjs). */
const R = String.raw;

export default {
  "cu-01": [
    { type: "sortie", lang: "cuda", consigne: "Quel indice global calcule le thread 2 du bloc 3, avec des blocs de 8 threads ?", code: R`#include <stdio.h>

__global__ void k(int *res) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (blockIdx.x == 3 && threadIdx.x == 2) *res = i;
}

int main(void) {
    int *res;
    cudaMallocManaged(&res, sizeof(int));
    k<<<4, 8>>>(res);
    cudaDeviceSynchronize();
    printf("%d\n", *res);
    return 0;
}`, reponse: "26",
      explain: R`3 blocs complets de 8 threads le précèdent (24), plus sa position 2 dans son bloc : 26.` },
    { type: "ligne", lang: "cuda", consigne: "Le programme n'affiche que des zéros. Quelle ligne corriger ?", code: R`#include <stdio.h>

__global__ void un(int *v) { v[threadIdx.x] = 1; }

int main(void) {
    int *v;
    cudaMallocManaged(&v, 4 * sizeof(int));
    v[0] = v[1] = v[2] = v[3] = 0;
    un<<<1, 4>>>(v);
    printf("%d %d %d %d\n", v[0], v[1], v[2], v[3]);
    return 0;
}`, ligne: 9, correction: R`    un<<<1, 4>>>(v); cudaDeviceSynchronize();`,
      explain: R`Le lancement est asynchrone : sans @@cudaDeviceSynchronize()@@, le CPU affiche le tableau avant que le GPU l'ait rempli.` }
  ],
  "cu-02": [
    { type: "trous", lang: "cuda", consigne: "Copie le tableau vers le GPU, lance le noyau sur assez de blocs de 128 threads, puis rapatrie le résultat.", code: R`#include <stdio.h>

__global__ void carre(int *v, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) v[i] = v[i] * v[i];
}

int main(void) {
    int n = 300, h[300], *d;
    for (int i = 0; i < n; i++) h[i] = i;
    cudaMalloc(&d, n * ⟦sizeof(int)⟧);
    cudaMemcpy(d, h, n * sizeof(int), ⟦cudaMemcpyHostToDevice⟧);
    carre<<<⟦(n + 127) / 128§(n+127)/128⟧, 128>>>(d, n);
    cudaMemcpy(h, d, n * sizeof(int), ⟦cudaMemcpyDeviceToHost⟧);
    printf("%d\n", h[299]);
    return 0;
}`, attendu: "89401",
      explain: R`La taille se compte en octets ; le sens de copie va de la destination vers la source ; le nombre de blocs est arrondi au-dessus (3 blocs, 384 threads, la garde écarte les 84 de trop).` }
  ],
  "cu-03": [
    { type: "sortie", lang: "cuda", consigne: "Qu'affiche ce programme ?", code: R`#include <stdio.h>

__global__ void k(void) {}

int main(void) {
    k<<<0, 128>>>();
    cudaError_t a = cudaGetLastError();
    cudaError_t b = cudaGetLastError();
    printf("%s / %s\n", cudaGetErrorString(a), cudaGetErrorString(b));
    return 0;
}`, reponse: "invalid configuration argument / no error",
      explain: R`Zéro bloc : lancement refusé. @@cudaGetLastError@@ renvoie l'erreur puis la remet à zéro (elle n'est pas collante, contrairement à une erreur d'exécution).` }
  ],
  "cu-04": [
    { type: "trous", lang: "cuda", consigne: "Le pixel (x, y) d'une image rangée ligne par ligne, avec la garde sur les bords.", code: R`#include <stdio.h>

__global__ void negatif(unsigned char *img, int l, int h) {
    int x = blockIdx.x * blockDim.x + threadIdx.⟦x⟧;
    int y = blockIdx.y * blockDim.y + threadIdx.⟦y⟧;
    if (x < l ⟦&&⟧ y < h) img[⟦y * l + x§y*l+x§x + y * l⟧] = 255 - img[y * l + x];
}

int main(void) {
    unsigned char *img;
    cudaMallocManaged(&img, 10 * 6);
    for (int p = 0; p < 60; p++) img[p] = p;
    dim3 bloc(4, 4);
    dim3 grille(3, 2);
    negatif<<<grille, bloc>>>(img, 10, 6);
    cudaDeviceSynchronize();
    printf("%d %d\n", img[0], img[59]);
    return 0;
}`, attendu: "255 196",
      explain: R`x suit @@threadIdx.x@@ (les colonnes), y suit @@threadIdx.y@@ ; la grille de 12 × 8 threads déborde de l'image de 10 × 6, d'où la garde sur les deux dimensions.` }
  ],
  "cu-05": [
    { type: "trous", lang: "cuda", consigne: "Complète la réduction en mémoire partagée : barrières et pas de l'arbre.", code: R`#include <stdio.h>

__global__ void somme(const int *x, int *total, int n) {
    __shared__ int part[64];
    int t = threadIdx.x, i = blockIdx.x * blockDim.x + t;
    part[t] = (i < n) ? x[i] : 0;
    ⟦__syncthreads⟧();
    for (int s = blockDim.x / 2; s > 0; ⟦s >>= 1§s /= 2§s = s / 2⟧) {
        if (t < s) part[t] += part[t + s];
        ⟦__syncthreads⟧();
    }
    if (t == 0) atomicAdd(total, part[0]);
}

int main(void) {
    int *x, *total;
    cudaMallocManaged(&x, 100 * sizeof(int));
    cudaMallocManaged(&total, sizeof(int));
    for (int i = 0; i < 100; i++) x[i] = i;
    *total = 0;
    somme<<<2, 64>>>(x, total, 100);
    cudaDeviceSynchronize();
    printf("%d\n", *total);
    return 0;
}`, attendu: "4950",
      explain: R`Une barrière après le chargement, une à chaque étape ; le pas est divisé par deux à chaque tour (32, 16, … 1).` }
  ],
  "cu-06": [
    { type: "trous", lang: "cuda", consigne: "Compte les valeurs paires sans course critique.", code: R`#include <stdio.h>

__global__ void pairs(const int *v, int n, int *compte) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n && v[i] % 2 == 0) ⟦atomicAdd⟧(compte, 1);
}

int main(void) {
    int *v, *c;
    cudaMallocManaged(&v, 100 * sizeof(int));
    cudaMallocManaged(&c, sizeof(int));
    for (int i = 0; i < 100; i++) v[i] = i;
    *c = 0;
    pairs<<<4, 32>>>(v, 100, c);
    cudaDeviceSynchronize();
    printf("%d\n", *c);
    return 0;
}`, attendu: "50",
      explain: R`@@(*compte)++@@ ferait perdre des incréments entre threads ; @@atomicAdd@@ lit, ajoute et écrit d'un seul tenant.` }
  ]
};
