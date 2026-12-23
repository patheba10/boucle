/* Mesure d'usage : où elle s'active, et ce qu'elle envoie. */
import test from "node:test";
import assert from "node:assert/strict";
import { demarrerMesure, mesureActive } from "../../public/assets/js/lib/mesure.js";

function faux(hostname, navigator = {}) {
  const scripts = [];
  return { scripts, fenetre: { location: { hostname, origin: "https://" + hostname, href: "https://" + hostname + "/#access_token=SECRET" }, navigator },
    doc: { createElement: () => ({ dataset: {} }), head: { appendChild: (s) => scripts.push(s) } } };
}

test("la mesure ne s'active que sur le site Vercel de production, et respecte Do Not Track et GPC", () => {
  assert.equal(mesureActive("boucle-two.vercel.app", {}), true);
  for (const h of ["patheba10.github.io", "localhost", "127.0.0.1", "boucle-git-essai-demba6.vercel.app"]) assert.equal(mesureActive(h, {}), false, h);
  assert.equal(mesureActive("boucle-two.vercel.app", { doNotTrack: "1" }), false);
  assert.equal(mesureActive("boucle-two.vercel.app", { globalPrivacyControl: true }), false);
  const f = faux("patheba10.github.io");
  demarrerMesure(() => true, f)("py-04");
  assert.equal(f.scripts.length, 0); assert.equal(f.fenetre.va, undefined);
});

test("une page signalée une fois par visite, sans jamais transmettre l'adresse réelle", () => {
  const f = faux("boucle-two.vercel.app");
  const signaler = demarrerMesure((r) => r === "py-04", f);
  assert.equal(f.scripts[0].src, "/_vercel/insights/script.js"); assert.equal(f.scripts[0].dataset.disableAutoTrack, "1");
  const filtre = f.fenetre.vaq.find(([t]) => t === "beforeSend")[1];
  const envois = [];
  for (const r of ["home", "py-04", "py-04", "access_token=SECRET", "home"]) {
    const avant = f.fenetre.vaq.length; signaler(r);
    for (const [, p] of f.fenetre.vaq.slice(avant)) envois.push([p.path, filtre({ type: "pageview", url: f.fenetre.location.href }).url]);
  }
  assert.deepEqual(envois, [["/", "https://boucle-two.vercel.app/"], ["/py-04", "https://boucle-two.vercel.app/py-04"], ["/autre", "https://boucle-two.vercel.app/autre"], ["/", "https://boucle-two.vercel.app/"]]);
  assert.ok(!JSON.stringify([envois, f.fenetre.vaq]).includes("SECRET"));
});
