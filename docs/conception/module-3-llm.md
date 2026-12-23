# Conception du module 3 : LLM

**Statut** : accepté, 21 décembre 2026 (les décisions techniques sont déléguées à l'équipe de développement : voir §7)
**Milestone prévu** : « IA · Module 3 : LLM », sprints 19.11 à 19.13

Ce document fixe, avant d'écrire la moindre leçon, ce qui s'exécutera dans le navigateur, ce qui sera simulé, ce qui sera seulement montré, et comment chaque catégorie sera vérifiée. Il répond à la rétrospective du sprint 19.10 : contrairement aux modules 1 et 2, le module 3 ne peut pas s'appuyer tel quel sur une bibliothèque existante qui tourne dans Pyodide.

## 1. Ce que le module doit couvrir

Repris du cahier des charges de la section IA :

- **Fondations** : modélisation du langage, tokenisation (BPE, WordPiece, SentencePiece), plongements et rappel de word2vec, architecture transformer (auto-attention, multi-têtes, encodage positionnel et RoPE, couches feed-forward, résiduels, normalisation), encodeur seul (BERT), décodeur seul (GPT), encodeur-décodeur (T5).
- **Entraînement** : pré-entraînement, lois d'échelle, fenêtre de contexte, fine-tuning supervisé, instruction tuning, RLHF, DPO, méthodes efficaces (LoRA, QLoRA, PEFT), quantification (INT8, INT4, GGUF), distillation.
- **Inférence** : température, top-k, top-p, beam search, cache KV, latence et débit, batching, vLLM, coûts.
- **Applications** : prompt engineering (zero-shot, few-shot, chain-of-thought, sorties structurées), RAG (découpage, plongements, bases vectorielles, recherche hybride, reranking, évaluation), appel de fonctions et agents, MCP, mémoire et contexte, hallucinations et garde-fous.
- **Évaluation et sécurité** : benchmarks, évaluation par un LLM juge, injection de prompt, fuite de données, biais, alignement.
- **Intégration en service** : appeler une API de LLM, streaming, cache, limites de débit, observabilité, coûts, architecture (API, file d'attente, base vectorielle).

Plus le format habituel : explication rigoureuse, code exécutable commenté, exercice « ligne fautive », questions d'entretien, mini-projet, et le **jalon J3** du fil rouge.

## 2. Contraintes

| Contrainte | Conséquence |
|---|---|
| Site statique ; la politique de sécurité (CSP) n'autorise que `connect-src 'self' https://*.supabase.co` | Aucun appel réseau depuis le code exécuté dans la page : ni API de LLM, ni téléchargement de modèle, ni fichier de vocabulaire distant. |
| Aucune clé d'API dans le site, aucune clé demandée à l'apprenant | Les appels à de vrais LLM restent des extraits non exécutés (`norun`), avec un guide pour les lancer chez soi. |
| Pyodide 0.29.5, processeur seul, environ 20 s par exécution | Les modèles exécutés sont minuscules (quelques dizaines de milliers de paramètres), les corpus courts. |
| Pyodide 0.29.5 fournit : numpy, scipy, scikit-learn 1.7.0, pandas 2.3.3, regex 2024.11.6, tiktoken 0.9.0, pydantic 2.12.5, jsonschema 4.23.0, jinja2 3.1.6, nltk 3.9.1, sqlite3 | Ces paquets sont utilisables tels quels. tiktoken est présent mais télécharge ses vocabulaires au premier appel : bloqué par la CSP, donc non utilisable sans fichier local (voir §4). Le paquet `openai` de Pyodide (1.68.2) a deux versions majeures de retard sur PyPI (3.74.1) : il n'est pas utilisé. |
| Pas de transformers, tokenizers, sentence-transformers, faiss ni torch dans Pyodide | Ces bibliothèques sont enseignées en extraits non exécutés ; leurs équivalents pédagogiques sont écrits en NumPy. |

## 3. Quatre niveaux d'exécution

Chaque extrait et chaque défi du module appartient à un seul de ces niveaux, indiqué dans la leçon.

### Niveau A : exécuté dans le navigateur, en NumPy

Ce qu'on peut écrire entièrement et vérifier exactement :

- un tokeniseur BPE complet (apprentissage des fusions, encodage, décodage), comparé sur un même texte au comportement documenté de BPE ;
- word2vec (skip-gram avec échantillonnage négatif) sur un petit corpus ;
- l'attention multi-têtes, le masque causal, les encodages positionnels sinusoïdal et RoPE, RMSNorm, un bloc transformer complet en propagation avant ;
- la perplexité, le décodage (glouton, température, top-k, top-p, recherche en faisceau), le cache KV (même sortie avec et sans cache, nombre d'opérations mesuré) ;
- la perte DPO, une couche LoRA (produit de rang faible, nombre de paramètres entraînables), la quantification INT8 et INT4 de matrices de poids et son effet mesuré ;
- les calculs de dimensionnement : paramètres, FLOPs d'entraînement (≈ 6 N D), mémoire des poids et du cache KV, coût d'une requête.

**Vérification** : `npm run validate`, comme pour les autres cours ; sorties exactes ou comparaisons à une référence calculée autrement (par exemple, la même attention calculée avec et sans cache).

### Niveau B : un vrai petit transformer entraîné dans le navigateur (mini-GPT)

Pour que l'apprenant voie un modèle de langage apprendre et générer, on entraîne un décodeur minuscule, au niveau des caractères, avec le Keras du navigateur (minikeras). Il faut pour cela ajouter à minikeras la couche `MultiHeadAttention` de Keras, avec l'option `use_causal_mask`.

- **Vérification** : comme au module 2, des tests de parité numérique avec Keras 3 (`tests/tf`), d'abord sortie par sortie avec les mêmes poids, puis après entraînement.
- **Corpus** : les textes des leçons de Boucle eux-mêmes, extraits par un script versionné. Ils appartiennent au dépôt, ce qui évite toute question de licence, et le modèle apprend à « écrire comme Boucle ».
- **Risque principal : le temps d'entraînement dans le navigateur.** Le premier travail du fragment 3a est une mesure. Si un entraînement utile dépasse une vingtaine de secondes, on passe au repli : des poids entraînés hors ligne par un script du dépôt (`scripts/entrainer_minigpt.py`, régénérables, quelques centaines de Ko en `.npz`). Le navigateur ne fait alors que charger le modèle, générer et affiner sur quelques pas.

### Niveau C : le code d'intégration est réel, le modèle est simulé (LLM factice)

Pour enseigner les applications (sorties structurées, appel de fonctions, boucle d'agent, RAG, cache, reprise sur erreur, limite de débit, streaming), ce qui compte est le code autour du modèle. On fournit un module `boucle_llm`, chargé par le harnais comme minikeras, qui expose la même forme d'API qu'un client réel :

- une méthode `messages(...)` qui reçoit `model`, `system`, `messages`, `tools`, `max_tokens`, `temperature`, `stream` et renvoie un objet de même structure qu'une réponse de l'API Messages d'Anthropic (blocs `text` et `tool_use`, `stop_reason`, `usage`) ;
- un comportement déterministe et documenté : des règles et des réponses programmées par la leçon (« si on lui demande la météo, il appelle l'outil `meteo` »), la génération du mini-GPT pour le texte libre, et des pannes simulées sur demande (erreur 429, réponse JSON invalide, délai) pour tester la robustesse ;
- un nom et un affichage sans ambiguïté : chaque leçon qui l'utilise le dit en tête, et ses réponses sont marquées comme simulées.

La forme exacte (noms des champs, valeurs de `stop_reason`, structure des blocs) sera relevée dans le code du SDK `anthropic` à la version épinglée, pas de mémoire. Le même code d'intégration, avec le vrai client, est donné à côté en extrait non exécuté.

**Vérification** : tests unitaires du module `boucle_llm` ; les défis sont validés comme les autres.

### Niveau D : montré, non exécuté (norun), avec guide d'installation

Appels à de vraies API (Anthropic, OpenAI), Hugging Face transformers, PEFT et LoRA, TRL (SFT, DPO), bitsandbytes et QLoRA, llama.cpp et GGUF, vLLM, sentence-transformers, FAISS, Chroma, le SDK MCP, tiktoken avec ses vrais vocabulaires.

Versions relevées sur PyPI le 21 décembre 2026, à revérifier au moment d'écrire chaque leçon :

| Paquet | Version | Paquet | Version |
|---|---|---|---|
| anthropic | 2.23.0 | openai | 3.74.1 |
| transformers | 5.27.1 | tokenizers | 1.0.0 |
| huggingface-hub | 2.8.0 | datasets | 5.2.0 |
| peft | 0.22.0 | trl | 1.20.0 |
| accelerate | 1.16.0 | bitsandbytes | 0.51.0 |
| vllm | 0.35.0 | llama-cpp-python | 0.3.38 |
| sentence-transformers | 6.3.0 | tiktoken | 0.14.0 |
| faiss-cpu | 1.16.1 | chromadb | 1.5.9 |
| mcp | 2.4.0 | ragas | 0.4.4 |
| rank-bm25 | 0.2.2 | pydantic | 2.14.4 |
| fastapi | 0.168.3 | | |

**Vérification, en deux temps.**

1. **Un nouveau job CI, « Vérifier les API citées »** : il installe les paquets épinglés qui s'installent sans GPU, puis un script (`scripts/verifier_api.py`) vérifie que chaque nom utilisé dans les extraits existe bien à cette version (`anthropic.Anthropic().messages.create`, `peft.LoraConfig`, `transformers.AutoModelForCausalLM`…), et que chaque extrait se compile (`py_compile`). Le job ne fait aucun appel réseau et ne télécharge aucun modèle.
2. **Exécution locale quand c'est possible**, comme au module 2 : les extraits qui tournent sur processeur sans téléchargement de modèle sont exécutés en local avant d'en recopier les sorties. Les autres (vLLM, QLoRA, appels d'API) sont marqués « non exécuté par Boucle ; API vérifiée à la version X ». L'environnement de travail ne peut pas joindre huggingface.co : aucune sortie de modèle téléchargé n'est citée sans avoir été produite.

## 4. Choix précis

- **tiktoken** : on n'embarque pas les vocabulaires d'OpenAI (`cl100k_base`, `o200k_base`) dans le site. Le BPE est enseigné avec notre tokeniseur NumPy ; tiktoken est montré en extrait non exécuté, avec les vraies valeurs mesurées en local.
- **Plongements pour le RAG** : dans le navigateur, TF-IDF et BM25 (écrits en NumPy ou avec scikit-learn), plus des plongements denses obtenus par LSA (`TruncatedSVD`) ou par le word2vec de la leçon. On ne prétend pas qu'ils valent un modèle de plongements moderne ; la leçon montre l'API de sentence-transformers en extrait non exécuté.
- **Base vectorielle** : une recherche exacte en NumPy (produit matriciel et `argpartition`), puis le principe des index approchés (HNSW, IVF) avec FAISS et Chroma en extraits non exécutés.
- **Corpus de RAG** : une « politique de crédit » fictive, écrite pour Boucle (une quinzaine de pages, avec des seuils, des exceptions et des contradictions volontaires entre versions), qui sert aussi au jalon J3. Un jeu de questions et de réponses de référence permet d'évaluer la recherche (rappel@k, MRR) et les réponses.
- **Évaluation par un LLM juge** : montrée avec le LLM factice (dont on connaît les biais, puisqu'on les a programmés) pour apprendre à mesurer l'accord entre juges et à repérer les biais de position et de longueur.
- **Sécurité** : l'injection de prompt est démontrée sur le LLM factice et sur la boucle d'agent de la leçon, avec les défenses (séparation des données et des instructions, liste blanche d'outils, validation des arguments, confirmation humaine).

## 5. Plan : 26 leçons, 3 fragments

### Fragment 3a : fondations (sprint 19.11, 9 leçons)

1. Modèles de langage : n-grammes, probabilité d'une phrase, perplexité.
2. Tokenisation : BPE codé de A à Z ; WordPiece, SentencePiece, tokenisation au niveau des octets ; coût et biais de la tokenisation selon les langues.
3. Plongements : word2vec skip-gram, similarité, analogies et leurs limites.
4. Attention multi-têtes et masque causal.
5. Position : encodages sinusoïdal et appris, RoPE.
6. Le bloc transformer : feed-forward, résiduels, pré-normalisation, LayerNorm et RMSNorm.
7. Encodeur, décodeur, encodeur-décodeur : BERT, GPT, T5 et leurs objectifs d'entraînement.
8. Entraîner un mini-GPT (niveau B).
9. Lois d'échelle, fenêtre de contexte et dimensionnement (paramètres, FLOPs, mémoire).

### Fragment 3b : entraînement et inférence (sprint 19.12, 8 leçons)

10. Pré-entraînement : données, nettoyage, déduplication, coûts.
11. Fine-tuning supervisé et instruction tuning, appliqués au mini-GPT.
12. Alignement : RLHF et DPO (perte DPO en NumPy).
13. Méthodes efficaces : LoRA, QLoRA, PEFT.
14. Quantification (INT8, INT4, GGUF) et distillation.
15. Décodage : température, top-k, top-p, recherche en faisceau.
16. Servir un LLM : cache KV, latence et débit, batching continu, vLLM, coûts.
17. Questions d'entretien : fondations et entraînement.

### Fragment 3c : applications et intégration (sprint 19.13, 9 leçons)

18. Prompt engineering et sorties structurées (JSON, validation avec pydantic).
19. RAG (1) : découpage, plongements, recherche lexicale et dense.
20. RAG (2) : recherche hybride, reranking, évaluation.
21. Appel de fonctions et agents : la boucle d'outils, ses pannes, ses limites.
22. MCP : le protocole, un serveur et un client.
23. Hallucinations, garde-fous et sécurité (injection de prompt, fuite de données).
24. Évaluer un LLM : benchmarks, LLM juge, tests de régression.
25. Intégrer un LLM dans un service : streaming, cache, limites de débit, reprise sur erreur, observabilité, coûts, architecture.
26. Mini-projet, jalon J3 du fil rouge, et questions d'entretien sur les applications.

Les numéros définitifs (`llm-01` à `llm-26`), le nom du cours et sa place dans le groupe « Données et IA » seront fixés au premier fragment.

## 6. Jalon J3 du fil rouge : l'assistant d'explication

À partir d'une décision du modèle retenu au jalon J1 (la régression logistique), l'assistant rédige une explication pour le conseiller et pour le client :

- **Les contributions viennent du modèle, pas du LLM.** Pour une régression logistique, la contribution de chaque variable au logit (coefficient × valeur centrée) est exacte. Elle joue le rôle des valeurs SHAP prévues au plan, qui coïncident avec elle pour un modèle linéaire à variables indépendantes.
- **La politique de crédit est retrouvée par RAG** dans le corpus du §4.
- **Le texte est généré par le LLM factice** dans le navigateur, et par un vrai LLM dans la version à lancer chez soi.
- **Une vérification automatique, critère du jalon** : tout nombre cité dans l'explication doit figurer dans le dossier ou dans la politique. Une explication qui invente un chiffre est rejetée.

## 7. Décisions

Les cinq points ouverts sont tranchés ainsi :

1. **Mini-GPT entraîné dans le navigateur** (niveau B), avec `MultiHeadAttention` ajoutée à minikeras et vérifiée contre Keras. C'est ce qui rend le module concret : voir un modèle de langage apprendre et générer sur la page. Le repli (des poids pré-entraînés par un script du dépôt) est décidé par la mesure faite au début du fragment 3a, pas avant.
2. **Le LLM factice `boucle_llm`**, à l'API calquée sur celle d'Anthropic. Sans lui, toute la partie applications serait faite d'extraits non exécutés ; avec lui, le code d'intégration (validation, outils, reprise sur erreur) est réellement exécuté et testé. Il est signalé en tête de chaque leçon qui l'utilise.
3. **Le corpus du mini-GPT : les textes des leçons de Boucle.** Aucune question de licence, un vocabulaire français, et un corpus qui grandit avec le site.
4. **Le job CI « Vérifier les API citées ».** Deux à quatre minutes de plus par passage, pour une règle du cahier des charges : ne citer aucune API sans l'avoir vérifiée à la version annoncée.
5. **Pour J3, les contributions exactes de la régression logistique** (coefficient × valeur centrée), qui sont ce que donnerait SHAP pour ce modèle. Pas de dépendance absente du navigateur, et un calcul que l'apprenant peut refaire à la main.

## 8. Ce que le fragment 3a a mesuré (21 décembre 2026)

- **Temps d'entraînement du mini-GPT** (117 350 paramètres, contexte 64, lots de 32) : 0,52 s par pas avec minikeras sur le processeur de développement, ramené à 0,18 s après deux optimisations (produits matriciels au lieu d'`einsum` dans l'attention, `erf` vectorisée pour GELU) ; 0,08 s avec TensorFlow. Pyodide est plus lent que Python natif, et une exécution est limitée à 20 s dans le navigateur. Un entraînement utile demandant des milliers de pas, **le repli s'applique** : poids entraînés hors ligne par `scripts/entrainer_minigpt.py` (4 000 pas, environ 5 minutes avec TensorFlow), chargés par la leçon. Le navigateur garde un vrai entraînement, sur un modèle réduit (20 422 paramètres, 100 pas, quelques secondes).
- **Format des poids** : les jeux de données du site sont lus comme du texte. Les poids sont donc en float16, encodés en base64 après une ligne d'en-tête JSON (`public/datasets/minigpt-boucle.txt`, 314 Ko), plutôt qu'en `.npz`.
- **Corpus** : le plan prévoyait un corpus qui grandit avec le site. Les poids pré-entraînés dépendent de son vocabulaire et de son découpage ; le fichier `corpus-boucle.txt` est donc un **instantané**, régénéré seulement avec les poids.
- **Résultat** : perplexité de 5,10 par caractère sur les 10 % de test, contre 6,89 pour le meilleur modèle de n-grammes (n = 4) de la leçon llm-01. Avec les mêmes poids, minikeras et TensorFlow génèrent le même texte, caractère pour caractère.
- **Versions** : transformers 5.27.1 impose tokenizers < 1 ; la version épinglée est donc tokenizers 0.23.3, pas la 1.0.0 relevée au §3. La tâche de pipeline `text2text-generation` n'existe plus dans transformers 5 ; le job « Vérifier les API citées » la détecte. Sans PyTorch, transformers ne fournit que des objets factices : le job installe PyTorch 2.16 (CPU).

## 9. Ce que le fragment 3c-1 a établi (22 décembre 2026)

- **Le fragment 3c est livré en quatre parties** : 3c-1 (boucle_llm et llm-18), 3c-2 (politique de crédit fictive et RAG, llm-19 et llm-20), 3c-3 (agents, MCP et sécurité, llm-21 à llm-23), 3c-4 (évaluation, intégration, J3 et entretien, llm-24 à llm-26).
- **boucle_llm** suit l'API du SDK anthropic 2.23.0, vérifiée champ par champ par `tests/api/test_contrat_boucle_llm.py`. Ses règles sont décrites en tête de module et dans chaque leçon qui s'en sert.
- **Sans temperature.** Le SDK 2.x a retiré `temperature`, `top_p` et `top_k` de la signature de `messages.create`. Le faux client ne les accepte donc pas, et son texte libre se règle par un paramètre du client, propre au modèle factice.
- **Module terminé le 22 décembre 2026** (version 0.77.0) : 26 leçons, de llm-01 à llm-26, comme prévu au §6. Les écarts avec le plan sont consignés dans les documents des sprints 19.11 à 19.17 : poids pré-entraînés, corpus figé, politique plus courte que prévu, pas de SFT hors ligne du mini-GPT.

