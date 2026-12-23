/* Vérification des défis et affichage des résultats. */
import { esc, norm } from "./util.js";
import { runPy, runCpp, runC, runCuda, runRust } from "./engines.js";
import { sqlCheckProgram, parseSqlCheck, sqlTip } from "./sql.js";

export const MARK = "<<<BOUCLE-TESTS>>>";

/** Python : sortie exacte, ou code de test ajouté après le code de l'élève (séparé par un marqueur).
    C++ : chaque test fournit une entrée standard et une sortie attendue. */
export async function check(lang, ch, code, onStatus, db = "") {
  if (lang === "sql") {
    const r = await runPy(sqlCheckProgram(ch, ch.db || db, code), "", onStatus);
    const { pre, verdict } = parseSqlCheck(r.out);
    if (r.err || !verdict) return { ok: false, cases: [{ expected: "", got: "" }], err: r.err || "Vérification impossible", pre };
    return { ok: verdict.ok, cases: [{ expected: verdict.expected, got: verdict.got }], note: verdict.note, pre };
  }
  if (lang === "rust") {
    // Le code de l'élève puis celui des tests (avec fn main) forment un seul programme Rust.
    const r = await runRust(code + "\n" + (ch.tests || ""), "", onStatus);
    return { ok: !r.err && norm(r.out) === norm(ch.expected), cases: [{ expected: ch.expected, got: r.out }], err: r.err, pre: r.out, userLines: code.split("\n").length };
  }
  if (lang === "c" || lang === "cuda") {
    // Le code de l'élève (des fonctions) puis celui des tests (avec main) forment un seul programme C (ou CUDA C).
    const r = await (lang === "c" ? runC : runCuda)(code + "\n" + (ch.tests || ""), onStatus);
    return { ok: !r.err && norm(r.out) === norm(ch.expected), cases: [{ expected: ch.expected, got: r.out }], err: r.err, pre: r.out, userLines: code.split("\n").length };
  }
  if (lang === "py") {
    const userLines = code.split("\n").length;
    if (ch.tests) {
      const r = await runPy(code + "\nprint(" + JSON.stringify(MARK) + ")\n" + ch.tests, "", onStatus);
      const parts = r.out.split(MARK + "\n");
      const got = parts.length > 1 ? parts[1] : "";
      return { ok: !r.err && norm(got) === norm(ch.expected), cases: [{ expected: ch.expected, got }], err: r.err, line: r.line, figs: r.figs, pre: parts[0], userLines };
    }
    const r = await runPy(code, "", onStatus);
    return { ok: !r.err && norm(r.out) === norm(ch.expected), cases: [{ expected: ch.expected, got: r.out }], err: r.err, line: r.line, figs: r.figs, pre: r.out, userLines };
  }
  const cases = [];
  let ok = true, err = null;
  for (const t of ch.tests) {
    const r = await runCpp(code, t.input, onStatus);
    const c = { input: t.input, expected: t.expected, got: r.out, ok: !r.err && norm(r.out) === norm(t.expected) };
    cases.push(c);
    if (!c.ok) ok = false;
    if (r.err) { err = r.err; break; }
  }
  return { ok, cases, err, pre: cases.length ? cases[cases.length - 1].got : "" };
}

export function explainErr(lang, err, line, userLines) {
  if (err === "TimeLimit") {
    return { msg: "Arrêt après " + (lang === "py" ? "20" : "6") + " secondes.", tip: "Boucle infinie ? Vérifie que la condition de ta boucle finit par devenir fausse." };
  }
  if (lang === "sql") return { msg: String(err).replace(/^ErreurSQL: /, "Erreur SQL, "), tip: sqlTip(String(err)) };
  if (lang === "c" || lang === "cuda") return cErr(String(err), userLines);
  if (lang === "rust") return rustErr(String(err), userLines);
  if (lang === "py") {
    let where = "";
    if (line && userLines && line > userLines) where = " (pendant les tests : ta fonction a planté)";
    else if (line) where = " (ligne " + line + ")";
    const type = (/^(\w+)/.exec(err) || [])[1] || "";
    const tips = {
      SyntaxError: "Syntaxe : vérifie les deux-points après if/for/def, les parenthèses et les guillemets.",
      IndentationError: "Indentation : chaque bloc doit être décalé de 4 espaces, de façon cohérente.",
      NameError: "Un nom inconnu : faute de frappe, ou variable utilisée avant d'être définie ?",
      TypeError: "Types incompatibles : par exemple additionner un texte et un nombre. str() ou int() peuvent aider.",
      ZeroDivisionError: "Division par zéro.",
      IndexError: "Indice hors de la liste : les indices vont de 0 à len - 1.",
      KeyError: "Clé absente du dictionnaire : .get(cle, defaut) donne une valeur de secours.",
      AttributeError: "Cet objet n'a pas cet attribut ou cette méthode : vérifie le nom et le type de l'objet.",
      ModuleNotFoundError: "Ce module n'est pas disponible dans le navigateur, ou son nom est mal écrit.",
      ValueError: "La valeur n'a pas la bonne forme pour cette opération."
    };
    return { msg: err + where, tip: tips[type] || "" };
  }
  let tip = "";
  if (/cannot find library/.test(err)) tip = "Cette bibliothèque n'est pas disponible dans l'interpréteur du navigateur. Utilise <iostream> (et <cstdio>), ou compile avec g++ sur ta machine.";
  else if (/Parsing Failure/i.test(err)) tip = "Erreur de syntaxe : un point-virgule, une parenthèse ou une accolade manquant près de la position indiquée ?";
  else if (/not defined|undefined/i.test(err)) tip = "Un nom inconnu, ou une fonctionnalité que l'interpréteur pédagogique ne gère pas.";
  return { msg: err, tip };
}

/* Erreurs du C (minic) : « ErreurC: ligne 12 : … » ; au-delà du code de l'élève, la ligne est dans les tests. */
function cErr(err, userLines) {
  if (!/^ErreurC: /.test(err)) return { msg: err, tip: "" };
  let msg = err.replace(/^ErreurC: /, "Erreur : ");
  const m = /ligne (\d+)/.exec(msg);
  if (m && userLines && +m[1] > userLines) msg = msg.replace(/ligne \d+ : /, "") + " (pendant les tests : ta fonction a planté)";
  const tips = [
    [/syntaxe/, "Vérifie les points-virgules en fin d'instruction, et que chaque { a son }."],
    [/n'est pas déclaré|non déclarée/, "Un nom inconnu : faute de frappe, variable déclarée dans un autre bloc, ou fonction définie plus bas sans prototype ?"],
    [/NULL|hors limites/, "Un pointeur invalide : non initialisé, NULL, ou un indice qui dépasse la taille du tableau."],
    [/trop d'étapes/, "Boucle infinie ? Vérifie que la condition finit par devenir fausse (attention aux entiers non signés qui ne deviennent jamais négatifs)."],
    [/division par zéro/, "Vérifie le diviseur avant de diviser."],
    [/décalage/, "On ne peut décaler un entier de n bits que si n est entre 0 et sa taille en bits moins 1."],
    [/printf/, "Chaque % du format doit correspondre à un argument du bon type."]
  ];
  const t = tips.find(([rx]) => rx.test(msg));
  return { msg, tip: t ? t[1] : "" };
}

/* Erreurs de Rust (minirust) : le texte de rustc (« error[E0382]: … ») ou la panique du programme, avec une piste en français. */
const RUST_TIPS = {
  E0382: "La valeur a été déplacée (move) : son ancien propriétaire ne peut plus s'en servir. Emprunte-la (&x) au lieu de la donner, ou clone-la (x.clone()).",
  E0505: "On ne peut pas déplacer une valeur tant qu'une référence vers elle sert encore. Utilise la référence avant, ou clone la valeur.",
  E0507: "On ne peut pas sortir une valeur de derrière une référence : emprunte-la (&), clone-la, ou prends-la avec std::mem::take.",
  E0499: "Une seule référence mutable (&mut) à la fois : finis d'utiliser la première avant d'en créer une autre.",
  E0502: "Soit plusieurs références partagées (&), soit une seule mutable (&mut), jamais les deux en même temps. Termine d'utiliser la référence partagée avant de modifier.",
  E0506: "La valeur est empruntée : on ne peut pas la modifier tant que la référence sert encore.",
  E0503: "La valeur est empruntée en mutable : attends la fin de cet emprunt pour la lire.",
  E0384: "Les variables sont immuables par défaut : écris let mut pour pouvoir les réaffecter.",
  E0596: "Pour modifier, il faut une variable mut (let mut x) ou une référence mutable (&mut).",
  E0594: "Pour modifier, il faut une variable mut (let mut x) ou une référence mutable (&mut).",
  E0381: "Une variable doit recevoir une valeur avant d'être lue, sur tous les chemins du programme.",
  E0597: "La valeur disparaît à la fin de son bloc alors qu'une référence vers elle sert encore : déclare-la dans un bloc plus large.",
  E0515: "On ne peut pas renvoyer une référence vers une variable locale : elle disparaît à la fin de la fonction. Renvoie la valeur elle-même (String, Vec…).",
  E0106: "Une fonction qui renvoie une référence doit dire de quel paramètre elle vient : ajoute une durée de vie (fn f<'a>(x: &'a str) -> &'a str).",
  E0308: "Types incompatibles : regarde le type attendu et le type trouvé. Une fonction finit par une expression sans point-virgule.",
  E0277: "Un trait manque pour ce type (affichage, opération, conversion) : convertis avec as, ou dérive le trait (#[derive(Debug)]).",
  E0369: "Cette opération n'existe pas pour ce type : il faut implémenter le trait (Add, PartialEq…) ou le dériver.",
  E0425: "Un nom inconnu : faute de frappe, variable d'un autre bloc, ou fonction non définie ?",
  E0599: "Cette méthode n'existe pas pour ce type : vérifie le nom et le type de la valeur.",
  E0004: "Un match doit couvrir tous les cas : ajoute les variantes manquantes ou un bras _ => …",
  E0061: "Le nombre d'arguments ne correspond pas à la définition de la fonction.",
  E0433: "Un chemin inconnu : il manque peut-être une ligne use (use std::collections::HashMap;)."
};
function rustErr(err, userLines) {
  const comp = /^CompilationEchouee: /.test(err), pan = /^ProgrammePanique: /.test(err);
  if (!comp && !pan && !/^SortieNonNulle: /.test(err)) return { msg: err, tip: "" };
  const msg = err.replace(/^\w+: /, "");
  if (comp) {
    const code = (/^error\[(E\d+)\]/.exec(msg) || [])[1];
    const m = / --> src\/main\.rs:(\d+):/.exec(msg);
    const dansTests = m && userLines && +m[1] > userLines;
    return { msg: "Le compilateur refuse le programme :\n" + msg, tip: (dansTests ? "L'erreur est dans le code des tests : ta fonction n'a sans doute pas la signature demandée. " : "") + (RUST_TIPS[code] || "") };
  }
  const tips = [
    [/index out of bounds/, "Indice hors du tableau : les indices vont de 0 à len() - 1. .get(i) renvoie une Option au lieu de paniquer."],
    [/overflow/, "Dépassement d'entier : la valeur ne tient pas dans le type. Prends un type plus grand, ou checked_add / wrapping_add."],
    [/on a `None` value|on an `Err` value/, "unwrap ou expect sur None ou Err : traite le cas avec match, if let, unwrap_or ou ?."],
    [/divide by zero|remainder with a divisor of zero/, "Division par zéro : vérifie le diviseur avant."],
    [/stack/, "Récursion sans fin : vérifie le cas de base."],
    [/byte index/, "Une tranche de chaîne doit couper entre deux caractères : les accents prennent plusieurs octets. Utilise .chars()."]
  ];
  const t = tips.find(([rx]) => rx.test(msg));
  return { msg, tip: t ? t[1] : "" };
}

export function consoleHTML(r, lang, userLines) {
  let h = "";
  if (r.out) h += esc(r.out);
  if (r.err) {
    const e = explainErr(lang, r.err, r.line, userLines);
    h += (h && !h.endsWith("\n") ? "\n" : "") + '<span class="err">' + esc(e.msg) + "</span>" + (e.tip ? '\n<span class="dim">→ ' + esc(e.tip) + "</span>" : "");
  }
  // Une figure est une image PNG en base64 produite par le worker : tout autre texte est ignoré (le programme de
  // l'élève tourne dans le même interpréteur et pourrait glisser autre chose dans la liste).
  for (const f of (r.figs || []).filter((x) => typeof x === "string" && /^[A-Za-z0-9+/]+=*$/.test(x))) h += '<img class="fig" alt="Figure produite par le programme" src="data:image/png;base64,' + f + '">';
  if (!r.out && !r.err && !(r.figs && r.figs.length)) h += '<span class="dim">(aucune sortie)</span>';
  return h;
}

export const statusHTML = (text) => '<span class="dim">' + esc(text) + "</span>";
export const loadFailHTML = (lang, e) =>
  '<span class="err">Impossible de charger l\'interpréteur ' + (lang === "py" ? "Python" : lang === "sql" ? "SQL (SQLite dans Python)" : lang === "c" ? "C (minic dans Python)" : lang === "cuda" ? "CUDA (minicuda dans Python)" : lang === "rust" ? "Rust (minirust dans Python)" : "C++") + ".</span>\n" +
  '<span class="dim">→ Vérifie ta connexion puis réessaie.' + (e && e.message ? " (" + esc(e.message) + ")" : "") + "</span>";
