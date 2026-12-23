/* Aucun marqueur de conflit Git ne doit rester dans un fichier suivi (vu au sprint 19.22). */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("aucun marqueur de conflit dans les fichiers suivis", () => {
  const r = spawnSync("git", ["grep", "-nIE", "^(<{7}|>{7}) "], { cwd: fileURLToPath(new URL("../..", import.meta.url)), encoding: "utf8" });
  assert.notEqual(r.status, 0, r.stdout); // git grep renvoie 1 quand il ne trouve rien
  assert.equal(r.stdout, "");
});
