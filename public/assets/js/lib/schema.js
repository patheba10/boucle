/* Petits schémas SVG des leçons (audit #8) : boîtes, flèches et symboles électriques. Fonctions pures : le dessin est
   une chaîne, les couleurs viennent de la feuille de style (clair et sombre). Largeur de référence : 360 unités, pour
   rester lisible sur un téléphone. Les schémas eux-mêmes sont dans public/content/schemas.js. */

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texte. a : ancrage (start, middle, end) ; c : classes (s-c chasse fixe, s-m discret, s-f fort, s-a accent, s-x erreur). */
export const txt = (x, y, s, { a = "middle", c = "" } = {}) => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${esc(s)}</text>`;
/** Boîte avec un libellé centré. */
export const boite = (x, y, w, h, s = "", { c = "", t = "", r = 5 } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="s-b ${c}"/>` + (s === "" ? "" : txt(x + w / 2, y + h / 2 + 4.5, s, { c: t }));
/** Fil ou trait : suite de points « x,y ». */
export const fil = (points, c = "") => `<polyline points="${points}" class="s-l ${c}"/>`;
/** Flèche le long d'un chemin SVG ; la pointe suit la direction (x, y, angle) de l'arrivée. */
export function fleche(d, c = "") {
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number), [x0, y0, x, y] = n.slice(-4), a = Math.atan2(y - y0, x - x0), p = (o) => `${(x - 8 * Math.cos(a + o)).toFixed(1)},${(y - 8 * Math.sin(a + o)).toFixed(1)}`;
  return `<path d="${d}" class="s-l ${c}"/><polygon points="${x},${y} ${p(0.42)} ${p(-0.42)}" class="s-p ${c}"/>`;
}

/* ---------- Symboles électriques (norme CEI : la résistance est un rectangle) ---------- */
export const point = (x, y) => `<circle cx="${x}" cy="${y}" r="3" class="s-p"/>`;
export const masse = (x, y) => fil(`${x},${y} ${x},${y + 8}`) + fil(`${x - 10},${y + 8} ${x + 10},${y + 8}`) + fil(`${x - 6},${y + 12} ${x + 6},${y + 12}`) + fil(`${x - 2},${y + 16} ${x + 2},${y + 16}`);
/** Résistance verticale, centrée en (x, y) : 44 de haut, fils compris 60 (de y − 30 à y + 30). */
export const resV = (x, y, s, { cote = "d" } = {}) => fil(`${x},${y - 30} ${x},${y - 18}`) + fil(`${x},${y + 18} ${x},${y + 30}`) + `<rect x="${x - 8}" y="${y - 18}" width="16" height="36" class="s-comp"/>` +
  (s ? txt(cote === "d" ? x + 14 : x - 14, y + 4.5, s, { a: cote === "d" ? "start" : "end" }) : "");
/** Résistance horizontale, centrée en (x, y) : fils de x − 30 à x + 30. */
export const resH = (x, y, s, { dessous = false } = {}) => fil(`${x - 30},${y} ${x - 18},${y}`) + fil(`${x + 18},${y} ${x + 30},${y}`) + `<rect x="${x - 18}" y="${y - 8}" width="36" height="16" class="s-comp"/>` +
  (s ? txt(x, dessous ? y + 24 : y - 14, s) : "");
/** Condensateur vertical, fils de y − 30 à y + 30. */
export const condV = (x, y, s) => fil(`${x},${y - 30} ${x},${y - 4}`) + fil(`${x},${y + 4} ${x},${y + 30}`) + `<path d="M${x - 14} ${y - 4} H${x + 14} M${x - 14} ${y + 4} H${x + 14}" class="s-l s-g"/>` + (s ? txt(x + 20, y + 4.5, s, { a: "start" }) : "");
/** Source de tension : cercle, + en haut ; fils de y − 34 à y + 34. */
export const source = (x, y, s) => fil(`${x},${y - 34} ${x},${y - 18}`) + fil(`${x},${y + 18} ${x},${y + 34}`) + `<circle cx="${x}" cy="${y}" r="18" class="s-comp"/>` + txt(x, y - 3, "+") + txt(x, y + 13, "−") + (s ? txt(x - 24, y + 4.5, s, { a: "end" }) : "");
/** Diode verticale, fils de y − 30 à y + 30. sens « bas » : anode en haut, courant vers le bas. */
export const diodeV = (x, y, { sens = "bas", led = false } = {}) => {
  const k = sens === "bas" ? 1 : -1;
  return fil(`${x},${y - 30} ${x},${y - 9}`) + fil(`${x},${y + 9} ${x},${y + 30}`) + `<polygon points="${x - 10},${y - 9 * k} ${x + 10},${y - 9 * k} ${x},${y + 8 * k}" class="s-comp"/>` + `<path d="M${x - 10} ${y + 9 * k} H${x + 10}" class="s-l s-g"/>` +
    (led ? fleche(`M${x + 14} ${y - 4} L${x + 26} ${y - 14}`, "s-a") + fleche(`M${x + 16} ${y + 6} L${x + 28} ${y - 4}`, "s-a") : "");
};
/** Transistor NPN, base à gauche en (x − 34, y), collecteur en (x + 14, y − 34), émetteur en (x + 14, y + 34). */
export const npn = (x, y) => `<circle cx="${x + 3}" cy="${y}" r="21" class="s-comp"/>` + fil(`${x - 34},${y} ${x - 6},${y}`) + `<path d="M${x - 6} ${y - 12} V${y + 12}" class="s-l s-g"/>` + fil(`${x - 6},${y - 5} ${x + 14},${y - 17} ${x + 14},${y - 34}`) +
  fleche(`M${x - 6} ${y + 5} L${x + 14} ${y + 17}`) + fil(`${x + 14},${y + 17} ${x + 14},${y + 34}`);
/** MOSFET canal N, grille à gauche en (x − 34, y), drain en (x + 14, y − 34), source en (x + 14, y + 34). */
export const nmos = (x, y) => `<circle cx="${x + 3}" cy="${y}" r="21" class="s-comp"/>` + fil(`${x - 34},${y} ${x - 9},${y}`) + `<path d="M${x - 9} ${y - 11} V${y + 11} M${x - 3} ${y - 14} V${y - 6} M${x - 3} ${y - 4} V${y + 4} M${x - 3} ${y + 6} V${y + 14}" class="s-l s-g"/>` +
  fil(`${x - 3},${y - 10} ${x + 14},${y - 10} ${x + 14},${y - 34}`) + fil(`${x - 3},${y + 10} ${x + 14},${y + 10} ${x + 14},${y + 34}`) + fleche(`M${x + 14} ${y} L${x - 2} ${y}`) + fil(`${x + 14},${y} ${x + 14},${y + 10}`);

/** SVG complet : hauteur h, largeur 360 par défaut. */
export const dessin = (h, contenu, { l = 360 } = {}) => `<svg class="sch-svg" viewBox="0 0 ${l} ${h}" role="img">${contenu}</svg>`;

/** Figure insérée dans la théorie : dessin, légende, et description complète pour qui ne voit pas l'image. */
export function figureHTML(id, schemas) {
  const s = schemas[id];
  if (!s) return `<p class="muted">Schéma introuvable : ${esc(id)}</p>`;
  const dessinHTML = (typeof s.svg === "function" ? s.svg() : s.svg).replace(/role="img"/g, 'aria-hidden="true"');
  return `<figure class="sch" role="group" aria-label="Schéma"><div class="sch-dessin${s.sombre ? " sombre" : ""}">${dessinHTML}</div><figcaption>${esc(s.legende)}<span class="sr-only"> Description du schéma : ${esc(s.description)}</span></figcaption></figure>`;
}
