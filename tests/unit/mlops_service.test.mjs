// Le code montré dans les leçons mlops-04 à mlops-06 doit être celui du service du dépôt (exemples/service-credit),
// que le job CI « Construire et tester le service de crédit » entraîne, teste, conteneurise et interroge.
// En cas d'échec après une modification du service : python3 scripts/copier_service_mlops.py
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as servir from "../../public/content/courses/mlops/servir.js";
import mlops from "../../public/content/courses/mlops.js";

const lire = (f) => readFileSync(new URL("../../" + f, import.meta.url), "utf8").replace(/\n+$/, "");
const D = "exemples/service-credit/";
const sansMain = (s) => s.split('\n\n\nif __name__ == "__main__":')[0];

test("les constantes des leçons sont les fichiers du service", () => {
  assert.equal(servir.APP, lire(D + "app.py"));
  assert.equal(servir.ENTRAINER, sansMain(lire(D + "entrainer.py")));
  assert.equal(servir.PORTE, sansMain(lire(D + "porte_qualite.py")));
  assert.equal(servir.DOCKERFILE, lire(D + "Dockerfile"));
  assert.equal(servir.DOCKERIGNORE, lire(D + ".dockerignore"));
  assert.equal(servir.REQUIREMENTS, lire(D + "requirements.txt"));
  assert.equal(servir.CARTE, sansMain(lire(D + "fiche_modele.py")));
  assert.equal(servir.TESTS, lire(D + "tests/test_service.py").split("# --- début du corps des tests (repris tel quel dans la leçon mlops-05) ---\n")[1]);
});

test("le job montré dans mlops-06 est celui de la CI", () => {
  const ci = lire(".github/workflows/ci.yml");
  const reindente = servir.JOB.split("\n").map((l) => (l ? "  " + l : l)).join("\n");
  assert.ok(ci.includes(reindente), "le job service-credit de ci.yml a changé : lancer python3 scripts/copier_service_mlops.py");
});

test("les leçons utilisent les constantes", () => {
  const theorie = mlops.lessons.map((l) => l.theory).join("\n");
  for (const nom of ["APP", "ENTRAINER", "PORTE", "DOCKERFILE", "DOCKERIGNORE", "REQUIREMENTS", "TESTS", "JOB", "CARTE"])
    assert.ok(theorie.includes(servir[nom]), nom);
});
