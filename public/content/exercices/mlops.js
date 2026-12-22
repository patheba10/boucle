/* Exercices courts du cours MLOps. « mlflow » est miniflow dans le navigateur ; scripts/verifier_mlflow.mjs rejoue avec
   le vrai MLflow les exercices qui l'utilisent. */
const R = String.raw;

export default {
  "mlops-01": [
    { type: "ligne", consigne: "Ce découpage doit être le même à chaque exécution. Quelle ligne corriger ?", code: R`import numpy as np
from sklearn.model_selection import train_test_split

X, y = np.arange(20).reshape(10, 2), np.array([0, 1] * 5)
def decoupe():
    return train_test_split(X, y, test_size=0.3)[1]
print((decoupe() == decoupe()).all())`, ligne: 6, correction: R`    return train_test_split(X, y, test_size=0.3, random_state=0)[1]`, attendu: "True",
      explain: R`Sans random_state, chaque appel tire un autre découpage ; avec la même graine, le résultat est identique d'une exécution à l'autre.` },
    { type: "sortie", consigne: "Les deux empreintes sont-elles égales ?", code: R`import hashlib
a = hashlib.md5("age;revenu\n35;2900\n".encode()).hexdigest()
b = hashlib.md5("age;revenu\n35;2900 \n".encode()).hexdigest()
print(a == b, len(a))`, reponse: "False 32",
      explain: R`Une seule espace en plus change toute l'empreinte (32 caractères hexadécimaux pour MD5) : c'est ce qui permet à DVC de savoir qu'un fichier a changé.` }
  ],
  "mlops-02": [
    { type: "ligne", consigne: "Chaque essai doit être un run séparé, fermé avant le suivant. Quelle ligne corriger ?", code: R`import mlflow

mlflow.set_experiment("exo")
for C in (0.1, 1.0):
    mlflow.start_run(run_name=f"C={C}")
    mlflow.log_param("C", C)
    print("essai C =", C, "noté")
print(len(mlflow.search_runs()), mlflow.active_run() is None)`, ligne: 7, correction: R`    mlflow.end_run(); print("essai C =", C, "noté")`, attendu: "essai C = 0.1 noté\nessai C = 1.0 noté\n2 True",
      explain: R`Sans end_run (ou un bloc with), le deuxième start_run échoue, car un run est déjà actif ; le bloc with mlflow.start_run() le ferme tout seul, même en cas d'erreur.` },
    { type: "sortie", consigne: "Combien de runs ce filtre trouve-t-il ?", code: R`import mlflow

mlflow.set_experiment("exo-filtre")
for C, cout in ((0.1, 0.6), (1.0, 0.5), (10.0, 0.7)):
    with mlflow.start_run():
        mlflow.log_param("C", C)
        mlflow.log_metric("cout", cout)
print(len(mlflow.search_runs(filter_string="metrics.cout < 0.65 and params.C != '10.0'")))`, reponse: "2",
      explain: R`Les métriques se comparent comme des nombres, les paramètres comme des chaînes ('10.0') : les runs C = 0,1 et C = 1 passent le filtre.` }
  ],
  "mlops-03": [
    { type: "ligne", consigne: "Le retour arrière doit remettre la version 1 en production. Quelle ligne corriger ?", code: R`import mlflow
import numpy as np
from mlflow import MlflowClient
from sklearn.linear_model import LogisticRegression

X, y = np.array([[0.0], [1.0], [2.0], [3.0]]), np.array([0, 0, 1, 1])
client = MlflowClient()
for C in (1.0, 2.0):
    with mlflow.start_run():
        info = mlflow.sklearn.log_model(LogisticRegression(C=C).fit(X, y), name="modele")
    v = mlflow.register_model(info.model_uri, "exo").version
    client.set_registered_model_alias("exo", "champion", v)
client.set_registered_model_alias("exo", "champion", 2)
print(client.get_model_version_by_alias("exo", "champion").version)`, ligne: 13, correction: R`client.set_registered_model_alias("exo", "champion", 1)`, attendu: "1",
      explain: R`Revenir en arrière, c'est reposer l'alias champion sur la version précédente : le service la charge à nouveau, sans redéploiement.` },
    { type: "sortie", consigne: "Quelles versions porte le registre, et où est l'alias ?", code: R`import mlflow
import numpy as np
from mlflow import MlflowClient
from sklearn.linear_model import LogisticRegression

X, y = np.array([[0.0], [1.0], [2.0], [3.0]]), np.array([0, 0, 1, 1])
client = MlflowClient()
for _ in range(3):
    with mlflow.start_run():
        info = mlflow.sklearn.log_model(LogisticRegression().fit(X, y), name="modele")
    version = mlflow.register_model(info.model_uri, "exo-versions").version
client.set_registered_model_alias("exo-versions", "champion", 2)
print(sorted(v.version for v in client.search_model_versions("name='exo-versions'")), client.get_model_version("exo-versions", 2).aliases)`, reponse: "[1, 2, 3] ['champion']",
      explain: R`Chaque enregistrement sous le même nom crée une nouvelle version, numérotée par un entier ; l'alias désigne l'une d'elles.` }
  ]
};
