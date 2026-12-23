# Service de décision de crédit

Le service des leçons mlops-04 à mlops-06 du cours MLOps de Boucle : un modèle de crédit (German Credit) servi par une
API FastAPI, testé, conteneurisé. Le job CI « Construire et tester le service de crédit » refait tout à chaque
modification.

```sh
pip install -r requirements-test.txt
DONNEES=../../public/datasets/german_credit.csv python entrainer.py   # modele.joblib, modele.json, metriques.json
python porte_qualite.py                                               # compare à reference.json
DONNEES=../../public/datasets/german_credit.csv python -m pytest -q tests
uvicorn app:app --port 8000                                           # http://localhost:8000/docs
docker build -t service-credit . && docker run -p 8000:8000 service-credit
curl -X POST localhost:8000/predire -H "Content-Type: application/json" -d @exemple_dossier.json
```

Les leçons recopient ces fichiers : `tests/unit/mlops_service.test.mjs` vérifie qu'ils restent identiques.
