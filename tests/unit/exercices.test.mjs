/* Exercices courts : correction des trois formats et mélange déterministe. */
import test from "node:test";
import assert from "node:assert/strict";
import { trous, codeComplet, codeOrdre, verifierSortie, verifierTrous, verifierOrdre, melange, diagnostic, indicesExercice, verifierLigne, codeCorrige } from "../../public/assets/js/lib/exercices.js";
import { norm } from "../../public/assets/js/lib/util.js";

test("sortie : espaces de fin et lignes vides finales ignorés", () => {
  const ex = { reponse: "3\n[1, 2]" };
  assert.ok(verifierSortie(ex, "3  \n[1, 2]\n\n"));
  assert.ok(!verifierSortie(ex, "3\n[1,2,]"));
  assert.ok(!verifierSortie(ex, "[1, 2]\n3"));
});

test("trous : réponses multiples, espaces autour des opérateurs", () => {
  const ex = { code: "for i in ⟦range⟧(3):\n    total ⟦+=§= total +⟧ i" };
  assert.deepEqual(trous(ex.code), [["range"], ["+=", "= total +"]]);
  assert.equal(codeComplet(ex.code), "for i in range(3):\n    total += i");
  assert.deepEqual(verifierTrous(ex, ["range", "+="]), [true, true]);
  assert.deepEqual(verifierTrous(ex, [" range ", "=total+"]), [true, true]);
  assert.deepEqual(verifierTrous(ex, ["len", ""]), [false, false]);
  assert.deepEqual(verifierTrous({ code: "x = ⟦len( a )⟧" }, ["len(a)"]), [true]);
  // du vrai code avec des listes de listes ne crée pas de faux trous
  assert.deepEqual(trous("t = [[] for _ in range(3)]\nm = [[1, 2], [3]]\nx = t[⟦0⟧]"), [["0"]]);
});

test("ordre : juste seulement dans l'ordre exact ; lignes identiques interchangeables", () => {
  const ex = { lignes: ["a", "b", "c"] };
  assert.ok(verifierOrdre(ex, [0, 1, 2]));
  assert.ok(!verifierOrdre(ex, [1, 0, 2]));
  assert.ok(verifierOrdre({ lignes: ["x", "}", "}"] }, [0, 2, 1]));
});

test("mélange : permutation stable, jamais l'ordre correct", () => {
  for (let n = 2; n <= 9; n++) {
    for (const g of ["py-01/0", "em-03/1", "al-02/4", "z"]) {
      const o = melange(n, g);
      assert.deepEqual([...o].sort((a, b) => a - b), [...Array(n).keys()]);
      assert.ok(o.some((k, i) => k !== i), n + " " + g);
      assert.deepEqual(melange(n, g), o);
    }
  }
  assert.deepEqual(melange(1, "a"), [0]);
});

test("ordre : le programme complet entoure les lignes du code fixe", () => {
  assert.equal(codeOrdre({ avant: "#include <stdio.h>\n", lignes: ["a", "b"], apres: "\nfin" }), "#include <stdio.h>\na\nb\nfin");
  assert.equal(codeOrdre({ lignes: ["a", "b"] }), "a\nb");
});

test("sortie : guillemets typographiques et espaces insécables acceptés", () => {
  const ex = { reponse: 'Il dit "oui"\nl\'été' };
  assert.ok(verifierSortie(ex, "Il dit “oui”\nl’été"));
  assert.ok(verifierSortie({ reponse: "a b" }, "a b"));
  assert.ok(verifierTrous({ code: 'print(⟦"oui"⟧)' }, ["“oui”"])[0]);
});

test("diagnostic : sortie, sans jamais donner la réponse", () => {
  const ex = { type: "sortie", reponse: 'Boucle 1\na b c\nIl dit "oui"' };
  assert.match(diagnostic(ex, "", "py"), /Écris/);
  assert.match(diagnostic(ex, "Boucle 1\na b c", "py"), /3 lignes, ta réponse en a 2/);
  assert.match(diagnostic(ex, 'boucle 1\na b c\nIl dit "oui"', "py"), /ligne 1, seules les majuscules/);
  assert.match(diagnostic(ex, 'Boucle 1\nabc\nIl dit "oui"', "py"), /ligne 2, ce sont les espaces\. Une virgule/);
  assert.doesNotMatch(diagnostic(ex, 'Boucle 1\nabc\nIl dit "oui"', "c"), /virgule/);
  assert.match(diagnostic(ex, "Boucle 1\na b c\nIl dit oui", "py"), /ligne 3, ce sont les guillemets/);
  assert.match(diagnostic(ex, "Boucle\nx\nIl dit \"oui\"", "py"), /La ligne 1 n'est pas juste \(2 lignes à revoir\)/);
  for (const s of ["", "Boucle 1", "boucle 1\na b c\nx"]) assert.ok(!diagnostic(ex, s, "py").includes("Il dit"), s);
});

test("diagnostic : trous et ordre", () => {
  const ex = { type: "trous", code: "x = ⟦len⟧(a) ⟦+⟧ ⟦True⟧" };
  assert.equal(diagnostic(ex, ["len", "-", "true"]), "2 trous à revoir, en rouge. Trou 3 : attention aux majuscules et minuscules, le langage les distingue.");
  assert.equal(diagnostic(ex, ["len", "", "True"]), "1 trou à revoir, en rouge.");
  assert.equal(diagnostic(ex, ["len", "", "x"]), "2 trous à revoir, en rouge. Un trou est resté vide.");
  const o = { type: "ordre", lignes: ["a", "b", "c", "d"] };
  assert.match(diagnostic(o, [0, 2, 1, 3]), /^2 lignes sur 4 sont déjà à leur place/);
  assert.match(diagnostic(o, [1, 0, 3, 2]), /^Aucune ligne/);
  assert.match(diagnostic(o, [0, 2, 3, 1]), /^1 ligne sur 4 est déjà à sa place/);
});

test("indices : ceux de l'auteur d'abord, puis calculés", () => {
  const s = { type: "sortie", reponse: "Boucle 1\na b c", indices: ["Lis les commentaires."] };
  assert.deepEqual(indicesExercice(s), ["Lis les commentaires.", "Le programme affiche 2 lignes.", "La première ligne est @@Boucle 1@@."]);
  assert.deepEqual(indicesExercice({ type: "sortie", reponse: "3.4 3 2" }), ["Le programme affiche 1 ligne.", "Elle commence par @@3.4@@."]);
  assert.deepEqual(indicesExercice({ type: "sortie", reponse: "12" }), ["Le programme affiche 1 ligne.", "Elle fait 2 caractères."]);
  assert.deepEqual(indicesExercice({ type: "trous", code: "x = ⟦//⟧ 60 ⟦%⟧" }), ["Trou 1 : 2 caractères ; Trou 2 : 1 caractère.", "Le trou 1 commence par @@/@@."]);
  assert.deepEqual(indicesExercice({ type: "trous", code: "⟦f⟧" }), ["Le trou fait 1 caractère."]);
  assert.deepEqual(indicesExercice({ type: "ordre", lignes: ["a", "  b", "c", "d"] }), ["La première ligne est @@a@@.", "La dernière ligne est @@d@@."]);
  assert.equal(indicesExercice({ type: "ordre", lignes: ["a", "b", "c"] }).length, 1);
});

test("indices : jamais toute la réponse, sur tous les exercices du site", async () => {
  const { EXERCICES } = await import("../../public/content/exercices/index.js");
  let n = 0;
  for (const [id, exs] of Object.entries(EXERCICES)) exs.forEach((ex, i) => {
    const tout = indicesExercice(ex).join("\n"); n++;
    if (ex.type === "sortie") assert.ok(!tout.includes("@@" + norm(ex.reponse) + "@@") || ex.indices, id + "/" + i);
    if (ex.type === "trous") for (const r of trous(ex.code)) if (r[0].length > 1) assert.ok(!tout.includes("@@" + r[0] + "@@"), id + "/" + i);
    if (ex.type === "ordre") assert.ok(ex.lignes.length - (ex.lignes.length > 3 ? 2 : 1) >= 2, id + "/" + i);
  });
  assert.ok(n > 90, n + " exercices");
});

test("ligne fautive : vérification, diagnostic, indices, code corrigé", () => {
  const ex = { type: "ligne", code: "a\nb\nc\nd\ne\nf", ligne: 4, correction: "D" };
  assert.ok(verifierLigne(ex, 4));
  assert.ok(!verifierLigne(ex, 3));
  assert.match(diagnostic(ex, 0), /Clique sur la ligne/);
  assert.equal(diagnostic(ex, 2), "Ce n'est pas la ligne 2 : le problème est plus bas.");
  assert.equal(diagnostic(ex, 6), "Ce n'est pas la ligne 6 : le problème est plus haut.");
  assert.deepEqual(indicesExercice(ex), ["Le problème est entre les lignes 3 et 5."]);
  assert.deepEqual(indicesExercice({ ...ex, ligne: 1 }), ["Le problème est entre les lignes 1 et 3."]);
  assert.deepEqual(indicesExercice({ ...ex, ligne: 6 }), ["Le problème est entre les lignes 4 et 6."]);
  assert.deepEqual(indicesExercice({ type: "ligne", code: "a\nb\nc", ligne: 2, correction: "B" }), []);
  assert.equal(codeCorrige(ex), "a\nb\nc\nD\ne\nf");
});
