/* Cours C++ : section « CUDA : programmer le GPU ». Les défis sont en CUDA C, émulé sur le processeur par minicuda
   (assets/py/minicuda.py) : pas de GPU dans le navigateur ni en CI. Mêmes règles que sur un vrai GPU (mémoire séparée,
   lancement asynchrone, erreurs collantes) ; les courses critiques et les accès illégaux sont signalés en fin de
   programme par une note « (Boucle : …) », comme le ferait compute-sanitizer. */
const R = String.raw;
const E = "#include <stdio.h>\n#include <stdlib.h>\n\n";

/* ---------- cu-01 : premier noyau ---------- */
const REMPLIR_DEBUT = E + `__global__ void remplir(int *v) {
    // chaque thread écrit 10 × son numéro de bloc + son numéro dans le bloc, à sa place dans v

}

int main(void) {
    int *v;
    cudaMallocManaged(&v, 8 * sizeof(int));
    remplir<<<2, 4>>>(v);

    for (int i = 0; i < 8; i++) printf("%d ", v[i]);
    printf("\\n");
    cudaFree(v);
    return 0;
}
`;
const REMPLIR = E + `__global__ void remplir(int *v) {
    // chaque thread écrit 10 × son numéro de bloc + son numéro dans le bloc, à sa place dans v
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    v[i] = 10 * blockIdx.x + threadIdx.x;
}

int main(void) {
    int *v;
    cudaMallocManaged(&v, 8 * sizeof(int));
    remplir<<<2, 4>>>(v);
    cudaDeviceSynchronize();
    for (int i = 0; i < 8; i++) printf("%d ", v[i]);
    printf("\\n");
    cudaFree(v);
    return 0;
}
`;

/* ---------- cu-02 : mémoire CPU / GPU ---------- */
const SAXPY_DEBUT = E + `// y = a·x + y, l'opération de base de l'algèbre linéaire sur GPU
__global__ void saxpy(int n, float a, const float *x, float *y) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) y[i] = a * x[i] + y[i];
}

int main(void) {
    int n = 1000;
    size_t octets = n * sizeof(float);
    float *x = (float *)malloc(octets), *y = (float *)malloc(octets);
    for (int i = 0; i < n; i++) { x[i] = 1.0f; y[i] = (float)i; }

    // 1. alloue d_x et d_y sur le GPU, 2. copie x et y vers le GPU,
    // 3. lance saxpy avec a = 2 et 256 threads par bloc, 4. rapatrie y

    saxpy<<<1, n>>>(n, 2.0f, x, y);

    printf("y[0] = %.1f, y[999] = %.1f\\n", y[0], y[999]);
    free(x); free(y);
    return 0;
}
`;
const SAXPY = E + `// y = a·x + y, l'opération de base de l'algèbre linéaire sur GPU
__global__ void saxpy(int n, float a, const float *x, float *y) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) y[i] = a * x[i] + y[i];
}

int main(void) {
    int n = 1000;
    size_t octets = n * sizeof(float);
    float *x = (float *)malloc(octets), *y = (float *)malloc(octets);
    for (int i = 0; i < n; i++) { x[i] = 1.0f; y[i] = (float)i; }

    float *d_x, *d_y;
    cudaMalloc(&d_x, octets);
    cudaMalloc(&d_y, octets);
    cudaMemcpy(d_x, x, octets, cudaMemcpyHostToDevice);
    cudaMemcpy(d_y, y, octets, cudaMemcpyHostToDevice);

    int threads = 256;
    int blocs = (n + threads - 1) / threads;
    saxpy<<<blocs, threads>>>(n, 2.0f, d_x, d_y);
    cudaMemcpy(y, d_y, octets, cudaMemcpyDeviceToHost);

    printf("y[0] = %.1f, y[999] = %.1f\\n", y[0], y[999]);
    cudaFree(d_x); cudaFree(d_y);
    free(x); free(y);
    return 0;
}
`;

/* ---------- cu-03 : erreurs ---------- */
const ERR_DEBUT = `#include <stdio.h>

// Affiche « étape : OK », ou « étape : <message de l'erreur> », et renvoie 0 si tout va bien, 1 sinon.
// Une erreur peut venir du lancement (configuration refusée) ou de l'exécution du noyau.
int verifier(const char *etape) {
    printf("%s : OK\\n", etape);
    return 0;
}
`;
const ERR = `#include <stdio.h>

// Affiche « étape : OK », ou « étape : <message de l'erreur> », et renvoie 0 si tout va bien, 1 sinon.
// Une erreur peut venir du lancement (configuration refusée) ou de l'exécution du noyau.
int verifier(const char *etape) {
    cudaError_t e = cudaGetLastError();          // erreur de lancement
    if (e == cudaSuccess) e = cudaDeviceSynchronize();   // erreur pendant l'exécution
    if (e != cudaSuccess) {
        printf("%s : %s\\n", etape, cudaGetErrorString(e));
        return 1;
    }
    printf("%s : OK\\n", etape);
    return 0;
}
`;
const ERR_TESTS = `__global__ void ecrire(int *v, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    v[i] = i;            // pas de garde : les threads en trop sortent du tableau
}

int main(void) {
    int *v;
    cudaMalloc(&v, 100 * sizeof(int));
    ecrire<<<1, 100>>>(v, 100);
    int a = verifier("100 threads");
    ecrire<<<1, 2000>>>(v, 100);
    int b = verifier("2000 threads par bloc");
    ecrire<<<2, 64>>>(v, 100);
    int c = verifier("128 threads pour 100 cases");
    printf("%d %d %d\\n", a, b, c);
    return 0;
}`;

/* ---------- cu-04 : images ---------- */
const GRIS_DEBUT = E + `// Image RGB de l × h pixels, 3 octets par pixel ; gris = (r + g + b) / 3 en entier.
__global__ void niveaux_de_gris(const unsigned char *rgb, unsigned char *gris, int l, int h) {

}
`;
const GRIS = E + `// Image RGB de l × h pixels, 3 octets par pixel ; gris = (r + g + b) / 3 en entier.
__global__ void niveaux_de_gris(const unsigned char *rgb, unsigned char *gris, int l, int h) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    if (x < l && y < h) {
        int p = y * l + x;
        gris[p] = (rgb[3 * p] + rgb[3 * p + 1] + rgb[3 * p + 2]) / 3;
    }
}
`;
const GRIS_TESTS = `int main(void) {
    int l = 37, h = 21, n = l * h;
    unsigned char *rgb, *gris;
    cudaMallocManaged(&rgb, 3 * n);
    cudaMallocManaged(&gris, n);
    for (int p = 0; p < n; p++) { rgb[3 * p] = p % 256; rgb[3 * p + 1] = (2 * p) % 256; rgb[3 * p + 2] = 30; }
    dim3 bloc(16, 16);
    dim3 grille((l + bloc.x - 1) / bloc.x, (h + bloc.y - 1) / bloc.y);
    niveaux_de_gris<<<grille, bloc>>>(rgb, gris, l, h);
    cudaDeviceSynchronize();
    printf("%d %d %d %d\\n", gris[0], gris[36], gris[37 * 10 + 5], gris[n - 1]);
    return 0;
}`;

/* ---------- cu-05 : réduction ---------- */
const RED_DEBUT = E + `#define BLOC 128

// Somme de x[0..n-1] : chaque bloc additionne ses BLOC valeurs en mémoire partagée,
// puis le thread 0 du bloc ajoute le résultat au total avec atomicAdd.
__global__ void somme(const int *x, int *total, int n) {
    __shared__ int part[BLOC];
    int t = threadIdx.x;
    int i = blockIdx.x * blockDim.x + t;
    part[t] = (i < n) ? x[i] : 0;

    if (t == 0) {
        int s = 0;
        for (int k = 0; k < BLOC; k++) s += part[k];
        atomicAdd(total, s);
    }
}
`;
const RED = E + `#define BLOC 128

// Somme de x[0..n-1] : chaque bloc additionne ses BLOC valeurs en mémoire partagée,
// puis le thread 0 du bloc ajoute le résultat au total avec atomicAdd.
__global__ void somme(const int *x, int *total, int n) {
    __shared__ int part[BLOC];
    int t = threadIdx.x;
    int i = blockIdx.x * blockDim.x + t;
    part[t] = (i < n) ? x[i] : 0;
    __syncthreads();
    for (int s = blockDim.x / 2; s > 0; s >>= 1) {
        if (t < s) part[t] += part[t + s];
        __syncthreads();
    }
    if (t == 0) atomicAdd(total, part[0]);
}
`;
const RED_TESTS = `int main(void) {
    int n = 1000, h[1000], res, *d_x, *d_t;
    for (int i = 0; i < n; i++) h[i] = i % 7;
    cudaMalloc(&d_x, sizeof h);
    cudaMalloc(&d_t, sizeof(int));
    cudaMemcpy(d_x, h, sizeof h, cudaMemcpyHostToDevice);
    cudaMemset(d_t, 0, sizeof(int));
    somme<<<(n + BLOC - 1) / BLOC, BLOC>>>(d_x, d_t, n);
    cudaMemcpy(&res, d_t, sizeof(int), cudaMemcpyDeviceToHost);
    printf("somme = %d (attendu 2997)\\n", res);
    return 0;
}`;

/* ---------- cu-06 : histogramme ---------- */
const HISTO_DEBUT = E + `// Compte combien de valeurs (de 0 à 9) tombent dans chaque case de hist.
__global__ void histogramme(const int *v, int n, int *hist) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) hist[v[i]]++;
}
`;
const HISTO = E + `// Compte combien de valeurs (de 0 à 9) tombent dans chaque case de hist.
__global__ void histogramme(const int *v, int n, int *hist) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) atomicAdd(&hist[v[i]], 1);
}
`;
const HISTO_TESTS = `int main(void) {
    int n = 600, *v, *hist;
    cudaMallocManaged(&v, n * sizeof(int));
    cudaMallocManaged(&hist, 10 * sizeof(int));
    for (int i = 0; i < n; i++) v[i] = (i * i + 3 * i) % 10;
    for (int k = 0; k < 10; k++) hist[k] = 0;
    histogramme<<<(n + 127) / 128, 128>>>(v, n, hist);
    cudaDeviceSynchronize();
    for (int k = 0; k < 10; k++) printf("%d ", hist[k]);
    printf("\\n");
    return 0;
}`;

export default [
  {
    id: "cu-00", section: "CUDA : programmer le GPU", title: "À quoi sert CUDA ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Un processeur (CPU) a quelques cœurs très rapides, faits pour enchaîner des instructions variées. Beaucoup de calculs font pourtant la <em>même</em> opération sur des millions de données : chaque pixel d'une image, chaque neurone d'une couche, chaque particule d'une simulation. Le CPU les traite presque une par une.</p>
<p><strong>Ce que fait un GPU.</strong> Une carte graphique a des milliers de petits cœurs qui exécutent la même instruction sur des données différentes. <strong>CUDA</strong> est la plateforme de NVIDIA pour programmer ces cœurs en C et C++ : on écrit une fonction, le <em>noyau</em> (kernel), et le GPU l'exécute en même temps sur des milliers de <em>threads</em>, chacun sur son élément.</p>
~~~text
CPU : for (i = 0; i < n; i++) c[i] = a[i] + b[i];      n tours de boucle, l'un après l'autre
GPU : add<<<blocs, threads>>>(a, b, c, n);              n threads, chacun fait c[i] = a[i] + b[i]
~~~
<p><strong>Où on s'en sert :</strong> l'entraînement et l'inférence des réseaux de neurones (PyTorch et TensorFlow s'appuient sur CUDA, cuBLAS et cuDNN), la vision et la robotique embarquée (cartes Jetson), la simulation physique, le traitement d'images, la finance (Monte-Carlo). Pour un poste en ML, en robotique ou en calcul haute performance, savoir lire et écrire un noyau est un vrai plus.</p>
<p><strong>Les alternatives :</strong> OpenCL (toutes cartes, plus verbeux), HIP et ROCm chez AMD (proches de CUDA), SYCL ; et, sans écrire de C, CuPy, Numba ou Triton en Python. Les idées de cette section (grille, blocs, mémoire partagée, coalescence) valent pour toutes.</p>
<h3>Essayer gratuitement</h3>
<ul><li><strong>Avec une carte NVIDIA</strong> : pilote récent et CUDA Toolkit (gratuit), sous Windows ou sous WSL 2 ; on compile avec @@nvcc main.cu -o main@@.</li>
<li><strong>Sans carte NVIDIA</strong> : Google Colab propose un GPU gratuit (avec des limites d'usage) ; dans un carnet, @@%%writefile main.cu@@ puis @@!nvcc -arch=sm_75 main.cu -o main && ./main@@. Kaggle offre aussi des heures de GPU gratuites chaque semaine.</li></ul>
<p><strong>Dans Boucle</strong>, il n'y a pas de GPU : les programmes CUDA C sont <em>émulés</em> sur le processeur, avec les mêmes règles (mémoire du GPU séparée, lancement asynchrone, erreurs). L'émulateur signale aussi en fin de programme les accès illégaux et les courses critiques, comme l'outil @@compute-sanitizer@@ de NVIDIA. Il ne mesure pas la vitesse : pour ça, il faut un vrai GPU.</p>`,
    quiz: [
      { q: "Quel calcul profite le plus d'un GPU ?", options: ["Un analyseur de texte plein de if différents", "Appliquer le même filtre à chacun des 8 millions de pixels d'une image", "Lire un fichier ligne par ligne", "Un programme interactif qui attend l'utilisateur"], answer: 1, explain: "Même opération, données indépendantes, en très grand nombre : c'est le cas idéal." },
      { q: "Tu n'as pas de carte NVIDIA. Comment exécuter un vrai programme CUDA gratuitement ?", options: ["Impossible", "Google Colab ou Kaggle, qui prêtent un GPU dans un carnet", "En installant CUDA sur une carte AMD", "Avec g++"], answer: 1, explain: "Colab et Kaggle donnent un GPU NVIDIA gratuit avec des quotas ; nvcc y est installé." }
    ]
  },
  {
    id: "cu-01", section: "CUDA : programmer le GPU", title: "Premier noyau : grille, blocs, threads", xp: 90, lang: "cuda",
    theory: R`<p>Un <strong>noyau</strong> est une fonction marquée @@__global__@@ : appelée par le CPU, exécutée sur le GPU, elle renvoie toujours @@void@@. On la lance avec une <em>configuration</em> entre @@<<< >>>@@ :</p>
~~~cuda
#include <stdio.h>

__global__ void bonjour(void) {
    printf("bloc %d, thread %d\n", blockIdx.x, threadIdx.x);
}

int main(void) {
    bonjour<<<2, 3>>>();          // 2 blocs de 3 threads = 6 exécutions du noyau
    cudaDeviceSynchronize();      // attendre la fin du GPU
    return 0;
}
~~~
<p>Les threads sont rangés en <strong>blocs</strong>, et les blocs forment une <strong>grille</strong>. Dans le noyau, chaque thread lit des variables prédéfinies :</p>
<ul><li>@@threadIdx.x@@ : son numéro dans le bloc ; @@blockDim.x@@ : la taille d'un bloc ;</li>
<li>@@blockIdx.x@@ : le numéro de son bloc ; @@gridDim.x@@ : le nombre de blocs.</li></ul>
<p>D'où l'indice global, la formule que l'on écrit dans presque tous les noyaux :</p>
~~~text
int i = blockIdx.x * blockDim.x + threadIdx.x;      // bloc 1, thread 2, blocs de 4 → i = 6
~~~
<p>Le lancement est <strong>asynchrone</strong> : le CPU continue aussitôt. Il faut @@cudaDeviceSynchronize()@@ avant de lire les résultats (et pour voir les @@printf@@ du noyau). Sur un vrai GPU, l'ordre des lignes affichées par les threads n'est pas garanti.</p>
<p>@@cudaMallocManaged@@ alloue une mémoire <em>unifiée</em>, lisible par le CPU et par le GPU : pratique pour débuter. La leçon suivante montre la méthode classique, avec deux mémoires séparées.</p>`,
    quiz: [
      { q: "noyau<<<4, 256>>>() : combien de threads exécutent le noyau ?", options: ["4", "256", "260", "1024"], answer: 3, explain: "4 blocs de 256 threads." },
      { q: "Le programme lance le noyau puis affiche le tableau sans cudaDeviceSynchronize(). Que risque-t-on ?", options: ["Rien", "Lire les valeurs avant que le GPU les ait écrites", "Une erreur de compilation", "Le noyau s'exécute deux fois"], answer: 1, explain: "Le lancement rend la main tout de suite ; le GPU travaille en parallèle du CPU." }
    ],
    challenge: {
      prompt: R`<p>Complète le noyau @@remplir@@ : chaque thread calcule son indice global @@i@@ et écrit dans @@v[i]@@ la valeur @@10 × numéro de bloc + numéro du thread dans le bloc@@. Puis corrige @@main@@ pour que l'affichage arrive après le travail du GPU.</p><p>Résultat attendu : <code>0 1 2 3 10 11 12 13</code></p>`,
      starter: REMPLIR_DEBUT, solution: REMPLIR, tests: "", expected: "0 1 2 3 10 11 12 13 \n",
      hint: "int i = blockIdx.x * blockDim.x + threadIdx.x; puis v[i] = 10 * blockIdx.x + threadIdx.x; et cudaDeviceSynchronize(); juste après le lancement."
    }
  },
  {
    id: "cu-02", section: "CUDA : programmer le GPU", title: "Mémoire du CPU, mémoire du GPU", xp: 110, lang: "cuda",
    theory: R`<p>Le GPU a sa propre mémoire. Le schéma classique d'un programme CUDA :</p>
~~~text
1. allouer sur le GPU          cudaMalloc(&d_x, octets);
2. copier CPU → GPU            cudaMemcpy(d_x, x, octets, cudaMemcpyHostToDevice);
3. lancer le noyau             noyau<<<blocs, threads>>>(d_x, n);
4. copier GPU → CPU            cudaMemcpy(x, d_x, octets, cudaMemcpyDeviceToHost);   // attend la fin du noyau
5. libérer                     cudaFree(d_x);
~~~
<ul><li>convention : @@d_@@ pour un pointeur du GPU (<em>device</em>), rien ou @@h_@@ pour le CPU (<em>host</em>) ;</li>
<li>un pointeur du GPU ne se lit pas sur le CPU (@@d_x[0]@@ dans @@main@@ plante), et le noyau ne peut pas lire un tableau alloué par @@malloc@@ ;</li>
<li>nombre de blocs <strong>arrondi au-dessus</strong> : @@(n + threads - 1) / threads@@ ; il y a donc souvent plus de threads que de cases, d'où la <strong>garde</strong> @@if (i < n)@@ dans le noyau ;</li>
<li>256 threads par bloc est un bon choix par défaut (un multiple de 32, au plus 1024).</li></ul>
<p>Les copies coûtent cher : sur un PC, le bus PCIe est 10 à 50 fois plus lent que la mémoire du GPU. On copie une fois, on calcule beaucoup sur le GPU, on rapatrie à la fin.</p>`,
    quiz: [
      { q: "n = 1000 et 256 threads par bloc. Combien de blocs ?", options: ["3", "4", "1000", "256"], answer: 1, explain: "(1000 + 255) / 256 = 4 en division entière : 1024 threads, dont 24 sans travail, d'où la garde if (i < n)." },
      { q: "Pourquoi éviter de copier les données entre chaque petit noyau ?", options: ["cudaMemcpy est interdit dans une boucle", "Le transfert par PCIe est bien plus lent que le calcul sur le GPU", "La mémoire du GPU s'efface", "Pour économiser des blocs"], answer: 1, explain: "Le transfert domine souvent le temps total : on garde les données sur le GPU." }
    ],
    challenge: {
      prompt: R`<p>Le programme passe directement les tableaux du CPU au noyau et lance un seul bloc de 1000 threads. Fais-le correctement : alloue @@d_x@@ et @@d_y@@ sur le GPU, copie @@x@@ et @@y@@, lance @@saxpy@@ avec 256 threads par bloc et le bon nombre de blocs, rapatrie @@y@@, libère la mémoire du GPU.</p>`,
      starter: SAXPY_DEBUT, solution: SAXPY, tests: "", expected: "y[0] = 2.0, y[999] = 1001.0\n",
      hint: "float *d_x, *d_y; cudaMalloc(&d_x, octets); … cudaMemcpy(d_x, x, octets, cudaMemcpyHostToDevice); saxpy<<<(n + 255) / 256, 256>>>(n, 2.0f, d_x, d_y); puis cudaMemcpy(y, d_y, octets, cudaMemcpyDeviceToHost)."
    }
  },
  {
    id: "cu-03", section: "CUDA : programmer le GPU", title: "Vérifier les erreurs", xp: 110, lang: "cuda",
    theory: R`<p>Un noyau qui plante ne dit rien. Les erreurs CUDA arrivent par deux chemins :</p>
<ul><li><strong>au lancement</strong> : configuration impossible (plus de 1024 threads par bloc, zéro bloc), noyau absent pour cette carte… Le noyau ne s'exécute pas, et seul @@cudaGetLastError()@@ le dit ;</li>
<li><strong>pendant l'exécution</strong> : accès hors d'un tableau, pointeur du CPU passé au noyau… L'erreur est signalée plus tard, par le prochain appel qui attend le GPU (@@cudaDeviceSynchronize@@, @@cudaMemcpy@@). Elle est <em>collante</em> : tous les appels suivants la renvoient, il faut relancer le programme.</li></ul>
~~~cuda norun
#define CHECK(appel) do { cudaError_t e = (appel); if (e != cudaSuccess) { \
    printf("%s:%d : %s\n", __FILE__, __LINE__, cudaGetErrorString(e)); exit(1); } } while (0)

CHECK(cudaMalloc(&d_x, octets));
noyau<<<blocs, threads>>>(d_x, n);
CHECK(cudaGetLastError());          // erreur de lancement
CHECK(cudaDeviceSynchronize());     // erreur d'exécution (à garder en mode débogage)
~~~
<p>Pour trouver <em>quel</em> thread a lu où : @@compute-sanitizer ./main@@ (outil gratuit du CUDA Toolkit) détaille chaque accès illégal et chaque course critique. Boucle affiche le même genre de détail dans une note quand ton programme ne vérifie pas ses erreurs.</p>`,
    quiz: [
      { q: "Un noyau lit en dehors de son tableau. Quand le programme l'apprend-il ?", options: ["Immédiatement, au lancement", "Au prochain appel qui attend le GPU, par exemple cudaDeviceSynchronize ou cudaMemcpy", "Jamais", "À la compilation"], answer: 1, explain: "Le lancement est asynchrone : l'erreur d'exécution remonte plus tard, et elle reste collante." },
      { q: "noyau<<<1, 2048>>>() : que se passe-t-il ?", options: ["2048 threads s'exécutent", "Le lancement est refusé (au plus 1024 threads par bloc) ; cudaGetLastError renvoie « invalid configuration argument »", "Le GPU découpe en deux blocs tout seul", "Le programme plante"], answer: 1, explain: "Sans vérification, rien ne s'affiche et le résultat est simplement faux." }
    ],
    challenge: {
      prompt: R`<p>Écris @@verifier(etape)@@ : elle récupère l'erreur de lancement avec @@cudaGetLastError()@@, puis, s'il n'y en a pas, celle d'exécution avec @@cudaDeviceSynchronize()@@. Elle affiche @@étape : OK@@ ou @@étape : message@@ (avec @@cudaGetErrorString@@) et renvoie 0 ou 1. Le test lance trois fois un noyau sans garde : une fois correctement, une fois avec trop de threads par bloc, une fois avec plus de threads que de cases.</p>`,
      starter: ERR_DEBUT, solution: ERR, tests: ERR_TESTS,
      expected: "100 threads : OK\n2000 threads par bloc : invalid configuration argument\n128 threads pour 100 cases : an illegal memory access was encountered\n0 1 1\n",
      hint: "cudaError_t e = cudaGetLastError(); if (e == cudaSuccess) e = cudaDeviceSynchronize(); si e != cudaSuccess, affiche etape et cudaGetErrorString(e) puis renvoie 1."
    }
  },
  {
    id: "cu-04", section: "CUDA : programmer le GPU", title: "Grilles en 2D : traiter une image", xp: 110, lang: "cuda",
    theory: R`<p>Pour une image ou une matrice, on organise blocs et threads en deux dimensions avec le type @@dim3@@ :</p>
~~~cuda norun
dim3 bloc(16, 16);                                            // 256 threads par bloc
dim3 grille((largeur + 15) / 16, (hauteur + 15) / 16);        // assez de blocs pour couvrir l'image
filtre<<<grille, bloc>>>(entree, sortie, largeur, hauteur);

__global__ void filtre(const unsigned char *in, unsigned char *out, int l, int h) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;            // colonne
    int y = blockIdx.y * blockDim.y + threadIdx.y;            // ligne
    if (x < l && y < h) {
        int p = y * l + x;                                    // l'image est rangée ligne par ligne
        out[p] = 255 - in[p];                                 // négatif
    }
}
~~~
<ul><li>une image en mémoire est un tableau à une dimension : le pixel (x, y) est à l'indice @@y × largeur + x@@ ; en RGB, chaque pixel occupe 3 octets consécutifs ;</li>
<li>la garde porte sur les deux dimensions : les blocs du bord dépassent ;</li>
<li>@@x@@ doit suivre @@threadIdx.x@@ : des threads voisins lisent alors des pixels voisins, ce qui est bien plus rapide (coalescence, vue plus loin).</li></ul>`,
    quiz: [
      { q: "Image de 1920 × 1080 avec des blocs de 16 × 16 : combien de blocs ?", options: ["120 × 68", "120 × 67", "1920 × 1080", "16 × 16"], answer: 0, explain: "(1920 + 15) / 16 = 120 et (1080 + 15) / 16 = 68 : la dernière rangée de blocs déborde, d'où la garde." }
    ],
    challenge: {
      prompt: R`<p>Écris le noyau @@niveaux_de_gris@@ : chaque thread traite un pixel (x, y), avec la garde sur les deux dimensions, et écrit la moyenne entière de ses trois composantes. Le test utilise une image de 37 × 21 pixels (les blocs de 16 × 16 débordent).</p>`,
      starter: GRIS_DEBUT, solution: GRIS, tests: GRIS_TESTS, expected: "10 46 129 18\n",
      hint: "x = blockIdx.x * blockDim.x + threadIdx.x ; y pareil avec .y ; if (x < l && y < h) { int p = y * l + x; gris[p] = (rgb[3*p] + rgb[3*p+1] + rgb[3*p+2]) / 3; }"
    }
  },
  {
    id: "cu-05", section: "CUDA : programmer le GPU", title: "Mémoire partagée et réduction", xp: 130, lang: "cuda",
    theory: R`<p>Les threads d'un même <strong>bloc</strong> peuvent coopérer grâce à la <strong>mémoire partagée</strong> (@@__shared__@@) : petite (48 Ko par bloc en général), mais bien plus rapide que la mémoire globale. Pour lire ce qu'un autre thread a écrit, il faut une <strong>barrière</strong>, @@__syncthreads()@@, que tous les threads du bloc doivent atteindre.</p>
<p>Exemple type, la <strong>réduction</strong> (somme, maximum) en arbre :</p>
~~~cuda norun
__global__ void somme(const float *x, float *total, int n) {
    __shared__ float part[256];
    int t = threadIdx.x, i = blockIdx.x * blockDim.x + t;
    part[t] = (i < n) ? x[i] : 0.0f;        // chacun charge une valeur
    __syncthreads();                          // tout le bloc a chargé
    for (int s = blockDim.x / 2; s > 0; s >>= 1) {
        if (t < s) part[t] += part[t + s];    // moitié des threads, puis le quart…
        __syncthreads();                      // étape terminée pour tous
    }
    if (t == 0) atomicAdd(total, part[0]);    // un résultat par bloc
}
~~~
<p>En 8 étapes, 256 valeurs sont additionnées, au lieu de 255 additions en série. Règles :</p>
<ul><li>@@__syncthreads()@@ ne synchronise que le bloc, jamais toute la grille ;</li>
<li>jamais de barrière dans un @@if@@ que seuls certains threads empruntent : les autres ne l'atteignent pas, le bloc se bloque ;</li>
<li>la mémoire partagée n'est pas initialisée et disparaît à la fin du bloc.</li></ul>`,
    quiz: [
      { q: "Pourquoi __syncthreads() après avoir rempli part[] ?", options: ["Pour vider la mémoire", "Pour que chaque thread voie les valeurs écrites par les autres avant de les additionner", "Pour synchroniser tous les blocs", "Ce n'est pas nécessaire"], answer: 1, explain: "Sans barrière, un thread peut lire part[t + s] avant que son voisin l'ait écrit." },
      { q: "if (threadIdx.x < 16) { …; __syncthreads(); } dans un bloc de 32 threads :", options: ["Correct", "Interdit : seuls 16 threads atteignent la barrière ; blocage ou résultat indéfini", "Plus rapide", "Synchronise la grille"], answer: 1, explain: "La barrière doit être atteinte par tous les threads du bloc." }
    ],
    challenge: {
      prompt: R`<p>La version de départ fait additionner les 128 valeurs du bloc par le seul thread 0, et oublie la barrière : il lit des cases que les autres threads n'ont peut-être pas encore écrites. Remplace cette boucle par une réduction en arbre avec @@__syncthreads()@@, puis ajoute @@part[0]@@ au total avec @@atomicAdd@@.</p>`,
      starter: RED_DEBUT, solution: RED, tests: RED_TESTS, expected: "somme = 2997 (attendu 2997)\n",
      hint: "Après le chargement : __syncthreads(); puis for (int s = blockDim.x / 2; s > 0; s >>= 1) { if (t < s) part[t] += part[t + s]; __syncthreads(); } et enfin if (t == 0) atomicAdd(total, part[0]);"
    }
  },
  {
    id: "cu-06", section: "CUDA : programmer le GPU", title: "Courses critiques et opérations atomiques", xp: 110, lang: "cuda",
    theory: R`<p>Quand plusieurs threads modifient la <em>même</em> case, @@compteur++@@ se décompose en trois étapes : lire, ajouter, écrire. Deux threads lisent la même valeur, ajoutent 1 chacun, écrivent : une mise à jour est perdue. C'est une <strong>course critique</strong> (data race) ; sur un GPU, avec des milliers de threads, le résultat est faux à chaque fois, et différent d'une exécution à l'autre.</p>
<p>Les <strong>opérations atomiques</strong> font lire-modifier-écrire d'un seul tenant :</p>
~~~cuda norun
atomicAdd(&compteur, 1);          // renvoie l'ancienne valeur
atomicMax(&maximum, valeur);
atomicCAS(&case, attendu, nouveau);   // compare-and-swap : la brique de base des structures sans verrou
~~~
<p>Elles sont correctes mais <em>sérialisent</em> les threads qui visent la même adresse. Un histogramme de 10 cases sur des millions de valeurs fait beaucoup de collisions ; l'astuce classique : un histogramme par bloc en mémoire partagée, puis une seule addition atomique par case et par bloc.</p>
<p>Dans Boucle, une course critique est détectée et son effet reproduit : les lectures concurrentes voient l'ancienne valeur. Une note en fin de programme dit quels threads se sont gênés.</p>`,
    quiz: [
      { q: "1 000 threads font total += 1 sans atomique. Que vaut total sur un GPU ?", options: ["1000", "Une valeur plus petite, qui change d'une exécution à l'autre", "0", "Une erreur de compilation"], answer: 1, explain: "Des lectures simultanées font perdre des incréments." }
    ],
    challenge: {
      prompt: R`<p>L'histogramme compte faux : @@hist[v[i]]++@@ est une course critique entre les threads qui tombent sur la même case. Corrige-le avec une opération atomique.</p>`,
      starter: HISTO_DEBUT, solution: HISTO, tests: HISTO_TESTS, expected: "240 0 0 0 120 0 0 0 240 0 \n",
      hint: "atomicAdd(&hist[v[i]], 1);"
    }
  },
  {
    id: "cu-07", section: "CUDA : programmer le GPU", title: "Performance : ce qui rend un noyau rapide", xp: 60, theoryOnly: true,
    theory: R`<p>Un noyau correct peut être 10 fois plus lent qu'il ne devrait. Les causes principales :</p>
<ul><li><strong>Les transferts</strong> : copier entre CPU et GPU coûte plus que la plupart des calculs. Garder les données sur le GPU entre les noyaux ; mémoire « épinglée » (@@cudaMallocHost@@) et flux (streams) pour recouvrir copies et calculs.</li>
<li><strong>La coalescence</strong> : les threads s'exécutent par groupes de 32, les <em>warps</em>. Si les 32 threads lisent 32 cases consécutives, le GPU fait une seule grande lecture ; s'ils lisent des cases éloignées (accès en colonne d'une matrice rangée par lignes, @@x[i * 32]@@), il en fait 32. Règle : l'indice qui suit @@threadIdx.x@@ doit être celui qui varie le plus vite en mémoire.</li>
<li><strong>La divergence</strong> : dans un warp, un @@if@@ dont la condition diffère fait exécuter les deux branches l'une après l'autre. Éviter les branches qui dépendent de @@threadIdx.x % 2@@ ; regrouper le travail par warp.</li>
<li><strong>L'occupation</strong> : assez de threads actifs pour cacher la latence de la mémoire. Trop de registres ou de mémoire partagée par thread limite le nombre de blocs par multiprocesseur.</li>
<li><strong>La réutilisation</strong> : charger une tuile en mémoire partagée et s'en servir plusieurs fois (multiplication de matrices par tuiles) au lieu de relire la mémoire globale.</li></ul>
<p><strong>Mesurer avant d'optimiser :</strong></p>
~~~cuda norun
cudaEvent_t debut, fin;
cudaEventCreate(&debut); cudaEventCreate(&fin);
cudaEventRecord(debut);
noyau<<<blocs, threads>>>(d_x, n);
cudaEventRecord(fin); cudaEventSynchronize(fin);
float ms; cudaEventElapsedTime(&ms, debut, fin);     // durée sur le GPU, en millisecondes
~~~
<p>Puis les outils gratuits : @@nsys profile ./main@@ (Nsight Systems : la chronologie des copies et des noyaux) et @@ncu ./main@@ (Nsight Compute : débit mémoire, coalescence, occupation d'un noyau). On compare le débit obtenu au débit maximal de la carte : un noyau d'addition de vecteurs est limité par la mémoire, pas par le calcul.</p>
<p>L'émulateur de Boucle ne mesure pas le temps : ces optimisations se vérifient sur un vrai GPU (Colab suffit).</p>`,
    quiz: [
      { q: "Matrice rangée par lignes, thread x = threadIdx.x. Quel accès est coalescent ?", options: ["m[x * largeur + y]", "m[y * largeur + x]", "Les deux", "Aucun"], answer: 1, explain: "Des threads voisins (x, x+1…) lisent des cases voisines de la même ligne." },
      { q: "Ton programme copie 400 Mo vers le GPU pour un noyau de 2 ms. Premier réflexe ?", options: ["Optimiser le noyau", "Mesurer avec nsys : le transfert domine sans doute ; garder les données sur le GPU ou recouvrir copie et calcul", "Ajouter des threads", "Passer en double précision"], answer: 1, explain: "On optimise ce qui coûte, et on le sait en mesurant." }
    ]
  },
  {
    id: "cu-08", section: "CUDA : programmer le GPU", title: "L'écosystème : ne pas tout écrire à la main", xp: 50, theoryOnly: true,
    theory: R`<p>En pratique, on écrit peu de noyaux : on assemble des bibliothèques optimisées par NVIDIA, et on réserve les noyaux maison aux opérations qui n'existent pas.</p>
<ul><li><strong>cuBLAS</strong> (algèbre linéaire, multiplication de matrices), <strong>cuFFT</strong>, <strong>cuRAND</strong>, <strong>cuSPARSE</strong>, <strong>cuDNN</strong> (convolutions et couches de réseaux de neurones, utilisée par PyTorch) ;</li>
<li><strong>Thrust</strong> et <strong>CUB</strong> : tri, réduction, scan en une ligne de C++ (@@thrust::sort(d_vec.begin(), d_vec.end())@@) ;</li>
<li><strong>TensorRT</strong> : optimise un réseau entraîné pour l'inférence (précision réduite, fusion de couches), notamment sur Jetson ;</li>
<li>en <strong>Python</strong> : CuPy (NumPy sur GPU), Numba (@@@cuda.jit@@ pour écrire un noyau en Python), PyTorch (@@tensor.to("cuda")@@ et extensions C++/CUDA), Triton (noyaux pour l'apprentissage profond) ;</li>
<li><strong>Jetson</strong> (Orin Nano et suivants) : CUDA embarqué pour la vision et la robotique, avec la même programmation (voir la <a href="#robotique">roadmap Robotique</a>).</li></ul>
<p>Compatibilité : chaque carte a une <em>compute capability</em> (7.5 pour une T4, 8.6 pour une RTX 3060…) ; on compile pour elle avec @@nvcc -arch=sm_86@@. Le pilote doit être au moins aussi récent que le toolkit.</p>`,
    quiz: [
      { q: "Tu dois multiplier deux grandes matrices sur GPU dans un projet. Que fais-tu d'abord ?", options: ["J'écris mon noyau", "J'appelle cuBLAS (ou PyTorch), bien plus optimisé qu'un noyau écrit à la main", "Je le fais sur le CPU", "J'utilise atomicAdd"], answer: 1, explain: "Un noyau maison naïf est souvent 10 fois plus lent que cuBLAS." }
    ]
  },
  {
    id: "cu-09", section: "CUDA : programmer le GPU", title: "Pièges et erreurs classiques en CUDA", xp: 60, theoryOnly: true,
    theory: R`<p>Ce qui fait perdre le plus de temps quand on débute.</p>
<div class="qa">
<details><summary>Le résultat est rempli de zéros, aucun message d'erreur</summary><p><strong>Cause :</strong> lancement refusé (trop de threads par bloc, zéro bloc parce que n &lt; threads dans une division entière) ou noyau planté, sans vérification. <strong>Correction :</strong> @@CHECK(cudaGetLastError())@@ après chaque lancement, @@CHECK(cudaDeviceSynchronize())@@ en débogage, et @@compute-sanitizer@@.</p></details>
<details><summary>Segmentation fault dans main</summary><p><strong>Cause :</strong> le CPU lit un pointeur obtenu avec @@cudaMalloc@@ (@@d_x[0]@@). <strong>Correction :</strong> @@cudaMemcpy@@ vers un tableau du CPU, ou @@cudaMallocManaged@@.</p></details>
<details><summary>« an illegal memory access was encountered »</summary><p><strong>Cause :</strong> garde @@if (i &lt; n)@@ oubliée, indice mal calculé, pointeur du CPU passé au noyau, taille de @@cudaMalloc@@ en éléments au lieu d'octets. <strong>Correction :</strong> @@n * sizeof(float)@@ partout, garde systématique, @@compute-sanitizer ./main@@ pour savoir quel thread et quelle ligne.</p></details>
<details><summary>Le résultat change d'une exécution à l'autre</summary><p><strong>Cause :</strong> course critique (plusieurs threads sur la même case) ou barrière manquante avant de lire la mémoire partagée. <strong>Correction :</strong> opérations atomiques, réduction, @@__syncthreads()@@ ; @@compute-sanitizer --tool racecheck@@.</p></details>
<details><summary>Le programme se bloque</summary><p><strong>Cause :</strong> @@__syncthreads()@@ dans une branche que tous les threads du bloc n'atteignent pas. <strong>Correction :</strong> barrière en dehors des @@if@@ dépendant du thread.</p></details>
<details><summary>Le GPU est plus lent que le CPU</summary><p><strong>Cause :</strong> données trop petites, copies à chaque appel, accès non coalescents, mesure qui inclut l'initialisation du GPU (le premier appel CUDA prend du temps). <strong>Correction :</strong> grouper le travail, garder les données sur le GPU, mesurer avec des événements CUDA après un premier appel « à vide ».</p></details>
<details><summary>« no kernel image is available for execution on the device »</summary><p><strong>Cause :</strong> compilé pour une autre architecture que la carte. <strong>Correction :</strong> @@nvcc -arch=sm_XY@@ avec la compute capability de la carte (@@nvidia-smi@@ et la documentation NVIDIA).</p></details>
</div>`,
    quiz: [
      { q: "n = 100 et threads = 256 : blocs = n / threads vaut 0. Conséquence ?", options: ["Un bloc est lancé quand même", "Lancement refusé (configuration invalide) : le noyau ne tourne pas, rien ne s'affiche sans vérification", "256 threads tournent", "Erreur de compilation"], answer: 1, explain: "D'où l'arrondi au-dessus : (n + threads - 1) / threads." }
    ]
  },
  {
    id: "cu-10", section: "CUDA : programmer le GPU", title: "Mini-projet : un filtre d'image accéléré", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Un programme qui charge une image, lui applique un flou gaussien et une détection de contours (filtre de Sobel) sur le GPU, la sauvegarde, et compare le temps avec la même chose sur le CPU. Gratuit : Google Colab ou Kaggle si tu n'as pas de carte NVIDIA.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>lecture et écriture d'images au format PGM ou PPM (texte simple), ou avec la bibliothèque à un seul fichier @@stb_image@@ ;</li>
<li>une version CPU de référence des deux filtres, et des tests qui comparent pixel à pixel la sortie GPU à celle du CPU ;</li>
<li>les noyaux en grille 2D, avec la garde sur les bords et une version « tuilée » qui charge un bloc de pixels et son voisinage en mémoire partagée ;</li>
<li>la vérification de toutes les erreurs CUDA (macro @@CHECK@@) et une exécution propre sous @@compute-sanitizer@@ ;</li>
<li>des mesures avec des événements CUDA : temps des copies, temps des noyaux, temps total, pour trois tailles d'image ;</li>
<li>un @@Makefile@@ (ou CMake avec @@LANGUAGES CUDA@@) et un README avec les résultats.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
nvcc -O2 -arch=sm_75 filtre.cu -o filtre
./filtre photo.ppm sortie.ppm            # écrit l'image et affiche les temps
compute-sanitizer ./filtre photo.ppm sortie.ppm
nsys profile --stats=true ./filtre photo.ppm sortie.ppm
~~~
<p><strong>Pour aller plus loin :</strong> la même chose en Python avec CuPy ou Numba pour comparer, un traitement vidéo image par image avec deux flux CUDA pour recouvrir copie et calcul, ou l'exécution sur une carte Jetson.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Dans le README : l'image d'entrée et les deux sorties, un tableau des temps (CPU, GPU naïf, GPU tuilé, avec et sans les copies) pour trois tailles, l'accélération obtenue et ce qui la limite (copies, mémoire), et la sortie de @@compute-sanitizer@@ sans erreur.</p>` },
    quiz: [
      { q: "Pourquoi garder une version CPU du filtre dans le projet ?", options: ["Pour faire joli", "C'est la référence qui prouve que le GPU calcule juste, et la base de la comparaison des temps", "Le GPU en a besoin", "Pour les petites images"], answer: 1, explain: "Un noyau rapide mais faux ne sert à rien : on compare toujours à une référence simple." }
    ]
  },
  {
    id: "cu-11", section: "CUDA : programmer le GPU", title: "Questions d'entretien : GPU et CUDA", xp: 70, theoryOnly: true,
    theory: R`<p>Les questions qui reviennent pour un poste en ML, en robotique ou en calcul haute performance. Réponds à voix haute avant d'ouvrir.</p>
<div class="qa">
<details><summary>Thread, bloc, grille, warp : quelles différences ?</summary><p>Un thread exécute le noyau sur un élément. Les threads sont groupés en blocs (jusqu'à 1024), qui partagent une mémoire rapide et peuvent se synchroniser ; les blocs forment la grille, sans synchronisation entre eux. Le matériel exécute les threads par warps de 32, en même temps sur la même instruction.</p></details>
<details><summary>Quels types de mémoire existe-t-il sur un GPU ?</summary><p>Registres (par thread, les plus rapides), mémoire partagée (par bloc, rapide, quelques dizaines de Ko), mémoire globale (toute la carte, plusieurs Go, lente : des centaines de cycles), plus la mémoire constante et les caches L1 et L2. Optimiser, c'est surtout réduire et regrouper les accès à la mémoire globale.</p></details>
<details><summary>Qu'est-ce que la coalescence ?</summary><p>Quand les 32 threads d'un warp accèdent à des adresses consécutives, le GPU regroupe leurs lectures en peu de transactions. Des accès dispersés multiplient les transactions et divisent le débit.</p></details>
<details><summary>Qu'est-ce que la divergence de warp ?</summary><p>Dans un warp, si un if prend des chemins différents selon les threads, les deux branches sont exécutées l'une après l'autre (les threads inactifs attendent). On organise le travail pour que les threads d'un même warp suivent le même chemin.</p></details>
<details><summary>Comment écrire une réduction efficace ?</summary><p>Chaque bloc réduit ses valeurs en arbre en mémoire partagée avec __syncthreads, puis combine les résultats des blocs (atomique, ou second noyau). Améliorations : chaque thread additionne plusieurs éléments au chargement, réduction finale dans un warp avec les instructions shuffle (__shfl_down_sync) ; ou CUB et Thrust.</p></details>
<details><summary>Votre noyau est lent. Votre démarche ?</summary><p>Mesurer : nsys pour voir si le temps est dans les copies ou les noyaux, ncu pour le noyau (débit mémoire comparé au maximum, coalescence, occupation, divergence). Puis agir sur la cause : garder les données sur le GPU, coalescer, utiliser la mémoire partagée, ou appeler une bibliothèque.</p></details>
<details><summary>Quand ne pas utiliser le GPU ?</summary><p>Données trop petites (le lancement et les copies coûtent plus que le calcul), algorithme très séquentiel ou plein de branches, accès mémoire imprévisibles : le CPU reste meilleur.</p></details>
</div>`,
    quiz: [
      { q: "Combien de threads dans un warp sur les GPU NVIDIA ?", options: ["16", "32", "64", "1024"], answer: 1, explain: "Le warp de 32 threads est l'unité d'exécution ; warpSize vaut 32." }
    ]
  }
];
