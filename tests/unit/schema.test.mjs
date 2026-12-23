/* Schémas des leçons (lib/schema.js, content/schemas.js). */
import test from "node:test";
import assert from "node:assert/strict";
import { figureHTML, fleche, txt } from "../../public/assets/js/lib/schema.js";
import { SCHEMAS } from "../../public/content/schemas.js";
import { runScript, snapshot } from "../../public/assets/js/lib/gitsim.js";

test("figure : dessin caché aux lecteurs d'écran, légende et description lisibles, texte échappé", () => {
  const h = figureHTML("x", { x: { legende: "a < b", description: "décrit", svg: '<svg role="img"></svg>' } });
  assert.match(h, /<svg aria-hidden="true">/); assert.match(h, /a &lt; b/); assert.match(h, /class="sr-only"> Description du schéma : décrit/);
  assert.match(figureHTML("absent", {}), /introuvable/);
  assert.match(txt(0, 0, "<&"), /&lt;&amp;/);
});

test("flèche : la pointe suit la direction d'arrivée", () => {
  assert.match(fleche("M0 0 L100 0"), /points="100,0 92\.7,-3\.3 92\.7,3\.3"/);
});

test("aucun schéma ne sort de son cadre (texte et tracés)", () => {
  for (const [id, s] of Object.entries(SCHEMAS)) {
    if (typeof s.svg === "function") continue; // graphes du simulateur, dimensionnés par graphSVG
    const [, l, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(s.svg).map(Number);
    for (const [, x, y, a, c, t] of s.svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" text-anchor="(\w+)" class="([^"]*)">([^<]*)</g)) {
      const w = [...t.replace(/&\w+;/g, "x")].length * (/s-c/.test(c) ? 7.5 : 6.6) * (/s-p1/.test(c) ? 0.9 : 1), g = a === "start" ? +x : a === "end" ? x - w : x - w / 2;
      assert.ok(g >= -2 && g + w <= l + 6 && y > 8 && y <= h, id + " : « " + t + " » dépasse (" + g.toFixed(0) + " à " + (g + w).toFixed(0) + " sur " + l + ")");
    }
  }
});

test("les graphes Git montrent ce que dit leur légende", () => {
  const texte = (id) => figureHTML(id, SCHEMAS);
  assert.match(texte("git-branches"), /feature\/contact/);
  const ids = (id) => [...texte(id).matchAll(/class="g-hash"[^>]*>(\w+)</g)].map((m) => m[1]);
  const [a, m, f, a2, m2, f2] = [0, 2, 1, 3, 4, 5].map((i) => ids("git-rebase")[i]);
  assert.equal(a, a2); assert.equal(m, m2); assert.notEqual(f, f2); // seul le commit rejoué change d'identifiant
  const s = snapshot(runScript(["git init", "echo a > a", "git add .", 'git commit -m "a"'], []).sim);
  assert.equal(s.commits.length, 1);
});
