/* Boucle — routeur et pages. */
import { COURSES, ROADMAPS, INSTALL, INSTALL_DEVOPS, CERTS, PROJETS, GROUPES } from "../../content/index.js";
import { pageCerts, pageCert, bindCert } from "./lib/examview.js";
import { pageProjets, pageProjet, bindProjet, projetsDeRoadmap, projetProgress } from "./lib/projets.js";
import { rater, reussir, aReviser, prochaine, cle as cleRev, decoder } from "./lib/revision.js";
import { indicesDe, indicesHTML, libelleIndice } from "./lib/indices.js";
import { exercicesHTML, bindExercices } from "./lib/exercices.js";
import { defisDe, defiFait, solutionVue, cleCode, xpDefi, marquerFait, marquerSolution, ongletsHTML, NIVEAUX } from "./lib/defis.js";
import { I } from "./lib/icons.js";
import { esc, $, $$, inl, norm, color, today, toast as rawToast } from "./lib/util.js";
import { S, save, resetAll, remplacer, markDay, streak, level, ls, XP_PER_LEVEL, surSauvegarde } from "./lib/state.js";
import { Synchro, memes } from "./lib/synchro.js";
import { exporter, importer, nomFichier } from "./lib/sauvegarde.js";
import { highlight } from "./lib/highlight.js";
import { actif as comptesActifs, obtenirClient, surChangement, pageApresConnexion, lireProfil } from "./lib/compte.js";
import { majEntete, pageConnexion, bindConnexion, pageNouveauMdp, bindNouveauMdp, pageCompte, bindCompte, pageConfidentialite } from "./lib/compteview.js";
import { editorHTML, mountEditor } from "./lib/editor.js";
import { run, isPyReady, preloadPy } from "./lib/engines.js";
import { check, consoleHTML, statusHTML, loadFailHTML } from "./lib/checker.js";
import { gitTermHTML, mountGitTerm, runSnippetHTML } from "./lib/gitterm.js";
import { evaluate as evaluateGit } from "./lib/gitsim.js";
import { demarrerMesure } from "./lib/mesure.js";
import { figureHTML } from "./lib/schema.js";
import { SCHEMAS } from "../../content/schemas.js";
import { evaluate as evaluateWf } from "./lib/workflow.js";
import { reportHTML } from "./lib/wfview.js";
import { evaluate as evaluateJenkins } from "./lib/jenkins/jenkinsfile.js";
import { reportHTML as reportJenkins } from "./lib/jenkins/jkview.js";
import { shTermHTML, mountShTerm, runShSnippet, runScriptTests } from "./lib/shterm.js";
import { evaluate as evaluateShell, createShell } from "./lib/shell/shell.js";
import { dashboardHTML } from "./lib/grafana/view.js";

const toast = (msg) => rawToast(msg, I.bolt);
function gain(n, msg) { S.xp += n; markDay(); save(); updateStats(); toast("+" + n + " XP · " + msg); }
const firstLoad = (lang) => lang === "py" || lang === "sql" || lang === "c" || lang === "cuda" || lang === "rust"
  ? (isPyReady() ? "Exécution…" : "Démarrage de Python (quelques secondes la première fois)…")
  : "Exécution…";

/* ===================== Données dérivées ===================== */
const ALL = [];
COURSES.forEach(c => c.lessons.forEach((l, i) => ALL.push({ c, l, i })));
const byId = id => ALL.find(x => x.l.id === id);
function lessonState(l) {
  const st = S.lessons[l.id]; const nq = (l.quiz || []).length;
  const q = st ? Object.values(st.quiz).filter(Boolean).length : 0;
  const quizDone = q >= nq; const chDone = !l.challenge || (st && st.ch);
  return { quizDone, chDone, done: quizDone && chDone, started: !!st && (q > 0 || st.ch) };
}
function courseProgress(c) { const d = c.lessons.filter(l => lessonState(l).done).length; return { d, n: c.lessons.length, pct: Math.round(100 * d / c.lessons.length) }; }
function nextLesson(c) { return (c || null) ? c.lessons.find(l => !lessonState(l).done) : null; }
/* Une étape de roadmap est acquise si l'élève l'a cochée, ou si toutes ses leçons liées sont terminées. */
function nodeLessons(n) { const xs = (n.lessons || []).map(id => byId(id)).filter(Boolean); return { d: xs.filter(x => lessonState(x.l).done).length, n: xs.length }; }
function nodeAuto(n) { const k = nodeLessons(n); return k.n > 0 && k.d === k.n; }
function nodeOn(n) { return !!S.roadmap[n.id] || nodeAuto(n); }
function rmProgress(r) { const nodes = r.stages.flatMap(s => s.nodes); const d = nodes.filter(nodeOn).length; return { d, n: nodes.length, pct: Math.round(100 * d / nodes.length) }; }

/** Tout le code Python d'une leçon (pour précharger les paquets qu'elle importe). */
function lessonCode(l) {
  const blocks = [...l.theory.matchAll(/~~~py[^\n]*\n([\s\S]*?)\n~~~/g)].map(m => m[1]);
  const ch = l.challenge || {};
  return blocks.concat([ch.starter || "", ch.solution || "", ch.tests || "", ch.runWith || ""]).join("\n");
}

/* ===================== Théorie (texte + extraits exécutables) ===================== */
const LANG_LABEL = { py: "python", cpp: "c++", c: "c", cuda: "cuda", rust: "rust", git: "terminal git", bash: "terminal", ps: "powershell", text: "texte", yaml: "yaml", sh: "terminal linux", log: "journal", groovy: "jenkinsfile", hcl: "terraform", docker: "dockerfile" };
function theoryHTML(src, lang, canRun) {
  const parts = src.split(/~~~(\w+)([^\n]*)\n([\s\S]*?)\n~~~/);
  let h = "";
  for (let i = 0; i < parts.length; i += 4) {
    if (parts[i].trim()) h += inl(parts[i]);
    if (i + 3 < parts.length) {
      const l = parts[i + 1], opts = parts[i + 2], code = parts[i + 3];
      if (l === "schema") { h += figureHTML(code.trim(), SCHEMAS); continue; }
      const runnable = canRun && (l === "py" || l === "cpp" || l === "c" || l === "cuda" || l === "rust" || l === "git" || l === "yaml" || l === "groovy" || l === "sh" || l === "sql") && !/norun|\btf\b/.test(opts);
      const stdin = (/stdin:(.*)$/.exec(opts) || [])[1];
      const tfOnly = /\btf\b/.test(opts); // code TensorFlow : vérifié en CI avec le vrai TensorFlow, à exécuter sur sa machine ou dans Colab
      h += '<div class="snippet" data-lang="' + l + '"' + (stdin ? ' data-stdin="' + esc(stdin.trim()) + '"' : "") + '><div class="snippet-bar"><span class="lbl">' + (LANG_LABEL[l] || l) + (tfOnly ? " · TensorFlow (sur ta machine ou dans Colab)" : "") + (stdin ? " · entrée : " + esc(stdin.trim()) : "") + "</span>" +
        (runnable ? '<button class="run" type="button">' + I.play + (l === "yaml" || l === "groovy" ? "Analyser" : "Exécuter") + "</button>" : "") + "</div><pre>" + highlight(code, l) + '</pre><textarea hidden>' + esc(code) + "</textarea></div>";
    }
  }
  return h;
}
let snipDb = ""; // base SQL des extraits de la leçon affichée
let snipSetup = {}; // mise en place des extraits Linux de la leçon affichée (Docker installé, fichiers…)
function bindSnippets(root) {
  $$(".snippet", root).forEach(sn => {
    const b = $(".run", sn); if (!b) return;
    b.addEventListener("click", async () => {
      const lang = sn.dataset.lang, code = $("textarea", sn).value;
      let res = $(".res", sn); if (!res) { res = document.createElement(lang === "yaml" || lang === "groovy" ? "div" : "pre"); res.className = "res" + (lang === "yaml" || lang === "groovy" ? " wf-res" : ""); sn.appendChild(res); }
      if (lang === "git") { res.innerHTML = runSnippetHTML(code); return; }
      if (lang === "sh") { res.innerHTML = runShSnippet(code, snipSetup); return; }
      if (lang === "yaml") { mountReport(res, () => code, null); return; }
      if (lang === "groovy") { mountReport(res, () => code, null, reportJenkins); return; }
      b.disabled = true; res.innerHTML = statusHTML(firstLoad(lang));
      try { const r = await run(lang, code, lang === "sql" ? snipDb : sn.dataset.stdin || "", t => { res.innerHTML = statusHTML(t); }); res.innerHTML = consoleHTML(r, lang); }
      catch (e) { res.innerHTML = loadFailHTML(lang, e); }
      b.disabled = false;
    });
  });
}

/* ===================== Rendu des pages ===================== */
const app = () => $("#app");
/** Chiffres de l'espace personnel (#compte). */
function tableauDeBord() {
  const cours = COURSES.map(c => ({ c, p: courseProgress(c) })).filter(x => x.p.d > 0)
    .map(({ c, p }) => ({ id: c.id, route: c.route, nom: c.name, couleur: color(c.id), ...p }));
  const projets = PROJETS.map(p => ({ id: p.id, titre: p.titre, ...projetProgress(S, p) })).filter(x => x.d > 0 && x.d < x.n);
  return {
    xp: S.xp, niveau: level(), serie: streak(),
    lecons: { d: ALL.filter(x => lessonState(x.l).done).length, n: ALL.length },
    revisions: aReviser(S.revision || {}, today()).length, prochaine: prochaine(S.revision || {}, today()),
    cours, projets, roadmaps: ROADMAPS.map(r => ({ id: r.id, ...rmProgress(r) }))
  };
}
function setNav(route) {
  const lesson = byId(route);
  $$(".nav a").forEach(a => {
    const t = a.getAttribute("href").slice(1);
    const on = t === route || (t === "cours" && (COURSES.some(c => c.route === route) || !!lesson)) || (t === "roadmaps" && route !== "robotique" && ROADMAPS.some(r => r.id === route)) || (t === "projets" && PROJETS.some(p => p.id === route)) || (t === "certifs" && route.startsWith("cert-"));
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}
function updateStats() {
  $("#xp").textContent = S.xp + " XP"; $("#streak").textContent = streak() + " j";
  $("#streak-pill").title = "Série : " + streak() + " jour(s) consécutif(s) avec au moins un exercice réussi";
}

function dailyPick() {
  const pool = ALL.filter(x => x.l.challenge); const d = today(); let h = 0;
  for (const ch of d) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

function courseCard(c) {
  const p = courseProgress(c);
  return '<a class="card course-card" href="#' + c.route + '" style="--c:' + color(c.id) + '"><div class="course-head"><span class="badge-lang">' + esc(c.badge) + "</span><div><h3>" + c.name + '</h3><span class="mono">' + esc(c.tag) + " " + c.lessons.length + " leçons</span></div></div><p>" + esc(c.blurb) + '</p><div class="bar"><i style="width:' + p.pct + '%"></i></div><div class="meta-row"><span>' + p.d + " / " + p.n + " terminées</span><span>" + p.pct + " %</span></div></a>";
}
function groupesHTML() {
  return GROUPES.map(g => '<div class="groupe"><h3 class="groupe-h">' + esc(g.titre) + '<span>' + esc(g.desc) + '</span></h3><div class="grid-courses">' + g.cours.map(id => COURSES.find(c => c.id === id)).filter(Boolean).map(courseCard).join("") + "</div></div>").join("");
}
function pageCours() {
  const fait = ALL.filter(x => lessonState(x.l).done).length;
  return '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>Cours</span></div>' +
    '<section style="display:flex;flex-direction:column;gap:10px"><h1 style="font-size:clamp(30px,4vw,42px);font-weight:800">Cours</h1><p class="lead">' + COURSES.length + " cours, " + ALL.length + " leçons, regroupés par domaine. " + fait + " leçons terminées.</p></section>" + groupesHTML();
}
/* ----- Indices progressifs (audit #7) : un clic révèle l'indice suivant ----- */
function bindIndices(ch) {
  const b = $('[data-act="hint"]'); const liste = indicesDe(ch); let k = 0;
  const etiquette = () => { b.lastChild.textContent = libelleIndice(liste, k); };
  if (b.lastChild && b.lastChild.nodeType === 3) etiquette();
  b.addEventListener("click", () => { if (k < liste.length) k++; $('[data-slot="hint"]').innerHTML = indicesHTML(liste, k, inl, esc); if (b.lastChild && b.lastChild.nodeType === 3) etiquette(); });
}
/* ----- Révision espacée (audit #3) ----- */
function revisionCarte() {
  const rev = S.revision || {}; const n = aReviser(rev, today()).length; const p = prochaine(rev, today());
  if (!n && !p) return "";
  return '<section class="card daily" data-revision-carte><div class="daily-ic">' + I.reset + '</div><div class="daily-txt"><b>Révisions</b><p>' +
    (n ? n + " question" + (n > 1 ? "s" : "") + " de quiz à revoir aujourd'hui." : "Rien à revoir aujourd'hui. Prochaine révision le " + p.split("-").reverse().join("/") + ".") +
    "</p></div>" + (n ? '<a class="btn primary" href="#revision">Réviser</a>' : "") + "</section>";
}
function pageRevision() {
  const rev = S.revision; const dues = aReviser(rev, today()).filter(k => byId(decoder(k).lessonId));
  const tete = '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>Révisions</span></div><section style="display:flex;flex-direction:column;gap:10px"><h1 style="font-size:clamp(30px,4vw,42px);font-weight:800">Révisions</h1><p class="lead">Les questions de quiz que tu as ratées reviennent après 1, 3 puis 7 jours. Trois bonnes réponses de suite, et elles sortent de la liste ; une erreur, et elles recommencent.</p></section>';
  if (!dues.length) { const p = prochaine(rev, today()); return tete + '<section class="card block"><p data-revision-fin>' + (p ? "C'est tout pour aujourd'hui. Prochaine révision le " + p.split("-").reverse().join("/") + "." : "Aucune question à réviser. Les questions ratées dans les quiz apparaîtront ici.") + '</p><div class="row"><a class="btn" href="#home">Retour à l\'accueil</a></div></section>'; }
  const k = dues[0]; const { lessonId, qi } = decoder(k); const x = byId(lessonId); const q = x.l.quiz[qi];
  return tete + '<section class="card block"><div class="block-h"><span class="n">' + dues.length + '</span><h2>' + esc(x.c.name) + " · " + esc(x.l.title) + '</h2></div><div class="quiz" data-rev="' + esc(k) + '"><p class="quiz-q">' + inl(q.q) + '</p><div class="opts">' +
    q.options.map((o, oi) => '<button type="button" class="opt" data-oi="' + oi + '"><span class="l">' + "ABCD"[oi] + "</span><span>" + esc(o) + "</span></button>").join("") + '</div><div data-slot="suite"></div></div><p><a class="int" href="#' + lessonId + '">Revoir la leçon</a></p></section>';
}
function bindRevision() {
  const qd = $("[data-rev]"); if (!qd) return;
  const k = qd.dataset.rev; const { lessonId, qi } = decoder(k); const q = byId(lessonId).l.quiz[qi];
  $$(".opt", qd).forEach(b => b.addEventListener("click", () => {
    const ok = +b.dataset.oi === q.answer;
    $$(".opt", qd).forEach(o => { o.disabled = true; if (+o.dataset.oi === q.answer) o.classList.add("right"); });
    if (!ok) b.classList.add("wrong");
    const e = ok ? reussir(S.revision, k, today()) : rater(S.revision, k, today());
    markDay(); save(); updateStats();
    $("[data-slot=suite]", qd).innerHTML = '<p class="explain' + (ok ? "" : " no") + '"><b>' + (ok ? "Exact." : "Non.") + "</b> " + esc(q.explain) + " " + (ok ? (e ? "Prochaine révision le " + e.due.split("-").reverse().join("/") + "." : "Question maîtrisée : elle quitte tes révisions.") : "Elle revient demain.") + '</p><div class="row"><button class="btn primary" type="button" data-rev-suivante>Question suivante</button></div>';
    $("[data-rev-suivante]").addEventListener("click", () => { render(); window.scrollTo(0, 0); });
  }));
}
function pageHome() {
  const lv = level(), inLv = S.xp % XP_PER_LEVEL;
  const doneL = ALL.filter(x => lessonState(x.l).done).length;
  const lastC = S.last && byId(S.last) ? byId(S.last).c : COURSES[0];
  let nx = nextLesson(lastC); let nxC = lastC;
  if (!nx) { for (const c of COURSES) { const n = nextLesson(c); if (n) { nx = n; nxC = c; break; } } }
  const dp = dailyPick(); const dDone = lessonState(dp.l).chDone;
  const name = dp.c.name;
  return '<section class="hero">' +
    '<div class="card hero-main"><svg class="hero-loop" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 20.5a7 7 0 1 1 7-7v5a7 7 0 1 0 7-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' +
      '<span class="eyebrow">Python · C++ · DevOps · Cloud · ML</span>' +
      "<h1>Une petite boucle de code <em>chaque jour</em>.</h1>" +
      '<p class="lead">Lis la théorie, réponds au quiz, réussis le défi. Tout s\'exécute dans ton navigateur, et les roadmaps te montrent où mène chaque compétence.</p>' +
      (nx ? '<a class="continue" href="#' + nx.id + '"><div><b>' + (S.xp ? "Reprendre" : "Commencer") + " : " + esc(nx.title) + "</b><span>" + nxC.name + " · leçon " + (nxC.lessons.indexOf(nx) + 1) + " sur " + nxC.lessons.length + '</span></div><span class="go">' + I.arrow + "</span></a>"
          : '<div class="continue"><div><b>Tous les cours sont terminés.</b><span>Passe aux mini-projets des roadmaps.</span></div></div>') +
    "</div>" +
    '<div class="card level"><div class="level-top"><span class="eyebrow">Niveau</span><span class="chip acc">' + inLv + " / 150 XP</span></div>" +
      '<div class="level-num">' + lv + '</div><div class="bar"><i style="width:' + Math.round(100 * inLv / 150) + '%"></i></div>' +
      '<div class="kv"><div><b>' + S.xp + "</b><span>XP au total</span></div><div><b>" + streak() + "</b><span>jours de série</span></div><div><b>" + doneL + "/" + ALL.length + "</b><span>leçons finies</span></div></div>" +
    "</div></section>" +
    revisionCarte() +
    '<section class="card daily"><div class="daily-ic">' + I.target + '</div><div class="daily-txt"><b>Défi du jour</b><p>' + name + " · " + esc(dp.l.title) + (dDone ? " · déjà réussi, bravo." : " · un défi tiré au sort chaque jour.") + '</p></div><a class="btn ' + (dDone ? "" : "primary") + '" href="#' + dp.l.id + '">' + (dDone ? "Revoir" : "Relever le défi") + "</a></section>" +
    '<section style="display:flex;flex-direction:column;gap:14px"><div class="sec-h"><h2>Cours</h2><span class="sec-liens"><a href="#installer">Installer ton environnement</a><a href="#installer-devops">Outils DevOps</a></span></div>' + groupesHTML() + "</section>" +
    '<section style="display:flex;flex-direction:column;gap:14px"><div class="sec-h"><h2>Roadmaps métier</h2><a href="#roadmaps">Tout voir</a></div><div class="grid3">' +
      ROADMAPS.map(r => { const p = rmProgress(r); return '<a class="card rm-card" href="#' + r.id + '" style="--c:' + color(r.id) + '"><span class="k">' + esc(r.kicker) + "</span><h3>" + r.name + "</h3><p>" + esc(r.intro) + '</p><div class="bar"><i style="width:' + p.pct + '%"></i></div><div class="meta-row"><span>' + p.d + " / " + p.n + " étapes acquises</span><span>" + p.pct + " %</span></div></a>"; }).join("") +
    "</div></section>";
}

function pageCourse(c) {
  const p = courseProgress(c); const nx = nextLesson(c);
  return '<div style="--c:' + color(c.id) + ';display:flex;flex-direction:column;gap:24px">' +
    '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>' + c.name + "</span></div>" +
    '<section class="course-hero"><span class="badge-lang">' + esc(c.badge) + '</span><div class="txt"><h1>' + c.name + '</h1><p class="lead">' + esc(c.blurb) + "</p></div>" +
      '<div class="course-prog"><span class="eyebrow">Progression</span><b>' + p.d + " / " + p.n + '</b><div class="bar"><i style="width:' + p.pct + '%"></i></div></div></section>' +
    (c.note ? '<div class="note">' + I.info + "<span>" + esc(c.note) + "</span></div>" : "") +
    '<ol class="path">' + c.lessons.map((l, i) => {
      const sec = l.section && (i === 0 || c.lessons[i - 1].section !== l.section) ? '<li class="sec"><h2>' + esc(l.section) + "</h2></li>" : "";
      const st = lessonState(l); const cls = st.done ? "done" : (nx && nx.id === l.id ? "next" : (st.started ? "part" : ""));
      const chips = (l.theoryOnly ? '<span class="chip">Théorie + quiz</span>' : "") +
        '<span class="chip' + (st.quizDone ? " ok" : "") + '">' + (st.quizDone ? I.check : "") + "Quiz</span>" +
        (l.challenge ? '<span class="chip' + (st.chDone ? " ok" : "") + '">' + (st.chDone ? I.check : "") + "Défi</span>" : "") +
        '<span class="chip acc">' + l.xp + " XP</span>";
      return sec + '<li class="' + cls + '"><span class="node">' + (st.done ? I.check : i + 1) + '</span><a class="card lesson-row" href="#' + l.id + '"><div class="t"><b>' + esc(l.title) + "</b><span>" + (cls === "next" ? "Prochaine leçon" : st.done ? "Terminée" : st.started ? "Commencée" : "À faire") + '</span></div><div class="chips">' + chips + "</div></a></li>";
    }).join("") + "</ol></div>";
}

function quizHTML(l) {
  const st = S.lessons[l.id];
  return (l.quiz || []).map((q, qi) => {
    const solved = st && st.quiz[qi];
    return '<div class="quiz" data-qi="' + qi + '"><p class="quiz-q">' + inl(q.q) + '</p><div class="opts">' +
      q.options.map((o, oi) => '<button type="button" class="opt' + (solved && oi === q.answer ? " right" : "") + '" data-oi="' + oi + '"' + (solved ? " disabled" : "") + '><span class="l">' + "ABCD"[oi] + "</span><span>" + esc(o) + "</span></button>").join("") +
      "</div>" + (solved ? '<p class="explain"><b>Exact.</b> ' + esc(q.explain) + "</p>" : "") + "</div>";
  }).join("");
}

/* Défi à éditeur (Python, SQL, C, C++) : le défi principal, ou l'un des défis gradués (onglets). */
function defiCorpsHTML(x, k) {
  const { c, l } = x; const lang = l.lang || c.lang; const L = ls(l.id);
  const defis = defisDe(l); const ch = defis[k]; const fait = defiFait(L, ch);
  const cle = cleCode(l, ch); const code = S.code[cle] != null ? S.code[cle] : ch.starter || "";
  const file = lang === "py" ? "main.py" : lang === "sql" ? "requete.sql" : lang === "c" ? "main.c" : lang === "cuda" ? "main.cu" : lang === "rust" ? "main.rs" : "main.cpp";
  return '<div class="block-h"><span class="n">3</span><h2>Défi' + (k ? " · " + NIVEAUX[ch.niveau].nom : "") + '</h2><span class="chip' + (fait ? " ok" : " acc") + '">' + (fait ? I.check + "Réussi" : "+" + xpDefi(l, ch, false) + " XP") + "</span></div>" +
    ongletsHTML(defis, L, k, I.check) +
    '<div class="prose">' + inl(ch.prompt) + "</div>" +
    '<div class="ide" style="--c:' + color(c.id) + '"><div class="ide-bar"><span class="file"><i></i>' + file + "</span>" +
      '<button class="tb" type="button" data-act="hint">' + I.bulb + "Indice</button>" +
      '<button class="tb" type="button" data-act="sol">' + I.eye + "Solution</button>" +
      '<button class="tb" type="button" data-act="reset">' + I.reset + "Réinitialiser</button></div>" +
      editorHTML("ed-" + l.id, lang, code) +
      '<div class="ide-actions"><button class="btn sm" type="button" data-act="run">' + I.play + 'Exécuter</button><button class="btn sm primary" type="button" data-act="check">' + I.check + 'Vérifier</button><span class="kbd">Ctrl + Entrée pour exécuter</span></div>' +
      '<div class="console" aria-live="polite"><span class="lbl">Console</span><span class="dim">Exécute ton code pour voir la sortie ici.' + (lang === "cpp" ? " Pour « Exécuter », l'entrée du premier test est utilisée." : "") + "</span></div>" +
    "</div><div data-slot=\"hint\"></div><div data-slot=\"verdict\"></div>";
}

function pageLesson(x) {
  const { c, l, i } = x; const lang = l.lang || c.lang; const st = lessonState(l); const L = ls(l.id);
  S.last = l.id; save();
  const prev = c.lessons[i - 1], next = c.lessons[i + 1];
  const ch = l.challenge;
  const term = ch && (lang === "git" || (lang === "sh" && ch.kind !== "script"));
  const code = (S.code[l.id] != null && !term ? S.code[l.id] : (ch ? ch.starter || "" : ""));
  const nQuiz = (l.quiz || []).length;
  let right = "";
  if (term) {
    right = '<section class="card block" id="defi"><div class="block-h"><span class="n">3</span><h2>Défi</h2><span class="chip' + (st.chDone ? " ok" : " acc") + '">' + (st.chDone ? I.check + "Réussi" : "+" + Math.round(l.xp * 0.6) + " XP") + "</span></div>" +
      '<div class="prose">' + inl(ch.prompt) + "</div>" +
      '<div class="ide gide" style="--c:' + color(c.id) + '"><div class="ide-bar"><span class="file"><i></i>terminal</span>' +
        '<button class="tb" type="button" data-act="hint">' + I.bulb + "Indice</button>" +
        '<button class="tb" type="button" data-act="sol">' + I.eye + "Solution</button>" +
        '<button class="tb" type="button" data-act="reset">' + I.reset + "Recommencer</button></div>" +
        (lang === "git" ? gitTermHTML("gt-" + l.id) : shTermHTML("st-" + l.id)) +
        '<div class="ide-actions"><button class="btn sm primary" type="button" data-act="check">' + I.check + 'Vérifier</button><span class="kbd">↑ ↓ : commandes précédentes</span></div>' +
      "</div><div data-slot=\"hint\"></div><div data-slot=\"verdict\"></div></section>";
  } else if (ch && (lang === "yaml" || lang === "groovy" || lang === "sh")) {
    right = '<section class="card block" id="defi"><div class="block-h"><span class="n">3</span><h2>Défi</h2><span class="chip' + (st.chDone ? " ok" : " acc") + '">' + (st.chDone ? I.check + "Réussi" : "+" + Math.round(l.xp * 0.6) + " XP") + "</span></div>" +
      '<div class="prose">' + inl(ch.prompt) + "</div>" +
      '<div class="ide" style="--c:' + color(c.id) + '"><div class="ide-bar"><span class="file"><i></i>' + esc(lang === "sh" ? (ch.file || "script.sh").split("/").pop() : ch.file || (lang === "groovy" ? "Jenkinsfile" : ".github/workflows/ci.yml")) + "</span>" +
        '<button class="tb" type="button" data-act="hint">' + I.bulb + "Indice</button>" +
        '<button class="tb" type="button" data-act="sol">' + I.eye + "Solution</button>" +
        '<button class="tb" type="button" data-act="reset">' + I.reset + "Réinitialiser</button></div>" +
        editorHTML("ed-" + l.id, ch.editorLang || lang, code) +
        '<div class="ide-actions"><button class="btn sm primary" type="button" data-act="check">' + I.check + esc(ch.checkLabel || (lang === "sh" ? "Tester le script" : "Vérifier")) + '</button><span class="kbd">' + esc(ch.checkNote || (lang === "sh" ? "Le script est lancé avec plusieurs jeux d'arguments" : "Le pipeline se redessine pendant que tu écris")) + "</span></div>" +
        (lang === "yaml" || lang === "groovy" ? '<div class="wf-live" aria-live="polite"></div>' : "") +
        (lang === "sh" && ch.preview === "grafana" ? '<div class="wf-live gf-live" aria-live="polite"></div>' : "") +
      "</div><div data-slot=\"hint\"></div><div data-slot=\"verdict\"></div></section>";
  } else if (ch) {
    right = '<section class="card block" id="defi">' + defiCorpsHTML(x, 0) + "</section>";
  } else if (l.practice) {
    right = '<section class="card block"><div class="block-h"><span class="n">3</span><h2>' + esc(l.practice.title || "Pratique") + '</h2></div><div class="prose">' + theoryHTML(l.practice.body, "bash", false) + "</div></section>";
  } else if (lang === "cpp") {
    right = '<section class="card block"><div class="block-h"><span class="n">3</span><h2>Pratique sur ta machine</h2></div><div class="prose"><p>Cette leçon utilise des parties du C++ que l\'interpréteur du navigateur ne gère pas. Copie les exemples dans un fichier @@main.cpp@@ et compile-les :</p></div>'.replace(/@@([^@]+)@@/g, "<code>$1</code>") +
      '<pre class="out">g++ -std=c++17 -Wall main.cpp -o main\n./main</pre><div class="prose"><p>Sur Windows, MSYS2 ou WSL fournissent g++. Les compilateurs en ligne comme Compiler Explorer fonctionnent aussi.</p></div><p><a class="btn sm" href="https://godbolt.org/" target="_blank" rel="noopener">Ouvrir Compiler Explorer</a></p></section>';
  }
  return '<div style="--c:' + color(c.id) + ';display:flex;flex-direction:column;gap:22px">' +
    '<div class="lesson-head"><div class="crumbs"><a href="#home">Accueil</a><span>/</span><a href="#' + c.route + '">' + c.name + "</a><span>/</span><span>Leçon " + (i + 1) + "</span></div>" +
      "<h1>" + esc(l.title) + '</h1><div class="steps"><a href="#theorie" data-jump="theorie">' + I.book + 'Théorie</a><a href="#quiz" data-jump="quiz" class="' + (st.quizDone ? "ok" : "") + '">' + (st.quizDone ? I.check : "") + "Quiz</a>" +
      ((l.exercices || []).length ? '<a href="#exercices" data-jump="exercices">Exercices</a>' : "") +
      (ch ? '<a href="#defi" data-jump="defi" class="' + (st.chDone ? "ok" : "") + '">' + (st.chDone ? I.check : "") + "Défi</a>" : "") + "</div></div>" +
    '<div class="lesson-grid"><div class="lesson-col">' +
      '<section class="card block" id="theorie"><div class="block-h"><span class="n">1</span><h2>Théorie</h2></div><div class="prose">' + theoryHTML(l.theory, lang, true) + "</div></section>" +
      (l.setup ? '<details class="card block setup"><summary><span class="block-h"><span class="n">' + I.info + '</span><h2>Sur ta machine</h2></span></summary><div class="prose">' + theoryHTML(l.setup, "bash", false) + "</div></details>" : "") +
      '<section class="card block" id="quiz"><div class="block-h"><span class="n">2</span><h2>Quiz</h2><span class="chip' + (st.quizDone ? " ok" : " acc") + '">' + (st.quizDone ? I.check + "Réussi" : "+" + (ch ? Math.round(l.xp * 0.4) : l.xp) + " XP") + "</span></div>" + quizHTML(l) + "</section>" +
      exercicesHTML(l, L, highlight, lang, I) +
    '</div><div class="lesson-col sticky">' + right + "</div></div>" +
    '<nav class="lesson-nav">' + (prev ? '<a class="btn" href="#' + prev.id + '">' + I.back + esc(prev.title) + "</a>" : '<a class="btn" href="#' + c.route + '">' + I.back + "Sommaire</a>") +
      (next ? '<a class="btn primary" href="#' + next.id + '">' + esc(next.title) + I.arrow + "</a>" : '<a class="btn primary" href="#roadmaps">Voir les roadmaps' + I.arrow + "</a>") + "</nav></div>";
}

function bindLesson(x) {
  const { c, l } = x; const lang = l.lang || c.lang; const L = ls(l.id); const ch = l.challenge;
  snipSetup = l.snippetSetup || c.snippetSetup || {};
  snipDb = l.db || c.db || "";
  bindSnippets(app());
  if (lang === "py") preloadPy(lessonCode(l));
  if (lang === "sql") preloadPy("import sqlite3");
  if (lang === "c" || lang === "cuda") preloadPy("import pycparser");
  $$("[data-jump]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const t = document.getElementById(a.dataset.jump); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  const qXP = ch ? Math.round(l.xp * 0.4) : l.xp, nQ = (l.quiz || []).length;
  $$(".quiz").forEach(qd => {
    const qi = +qd.dataset.qi, q = l.quiz[qi];
    $$(".opt", qd).forEach(b => b.addEventListener("click", () => {
      const oi = +b.dataset.oi; const old = $(".explain", qd); if (old) old.remove();
      const p = document.createElement("p");
      if (oi === q.answer) {
        $$(".opt", qd).forEach(o => { o.disabled = true; o.classList.remove("wrong"); });
        b.classList.add("right"); p.className = "explain"; p.innerHTML = "<b>Exact.</b> " + esc(q.explain);
        if (!L.quiz[qi]) {
          L.quiz[qi] = true; const allDone = Object.values(L.quiz).filter(Boolean).length >= nQ;
          if (allDone) gain(qXP, "quiz réussi"); else { markDay(); save(); }
          if (allDone) refreshSteps(x);
        }
      } else {
        b.classList.add("wrong"); b.disabled = true; p.className = "explain no"; p.innerHTML = "<b>Pas tout à fait.</b> Réessaie : relis la théorie juste au-dessus. Cette question reviendra demain dans tes révisions.";
        rater(S.revision, cleRev(l.id, qi), today()); save();
      }
      qd.appendChild(p);
    }));
  });
  bindExercices(l, L, { gain, save, highlight, lang, I });
  if (!ch) return;
  if (lang === "git" || (lang === "sh" && ch.kind !== "script")) { bindTermChallenge(x, L, lang); return; }
  if (lang === "sh") { bindScriptChallenge(x, L); return; }
  if (lang === "yaml" || lang === "groovy") { bindYamlChallenge(x, L); return; }
  bindEditeur(x, L, 0);
}

function bindEditeur(x, L, k) {
  const { c, l } = x; const lang = l.lang || c.lang; const ch = defisDe(l)[k]; const cle = cleCode(l, ch);
  $$("[data-defi]").forEach(b => b.addEventListener("click", () => {
    const k2 = +b.dataset.defi; if (k2 === k) return;
    $("#defi").innerHTML = defiCorpsHTML(x, k2); bindEditeur(x, L, k2);
    const o = $('[data-defi="' + k2 + '"]'); if (o) o.focus();
  }));
  const root = $('[data-ed="ed-' + l.id + '"]'); const cons = $(".console");
  let tSave;
  const ed = mountEditor(root, v => { clearTimeout(tSave); tSave = setTimeout(() => { S.code[cle] = v; save(); }, 300); }, () => doRun());
  const btnRun = $('[data-act="run"]'), btnCheck = $('[data-act="check"]');
  const busy = on => { btnRun.disabled = on; btnCheck.disabled = on; };
  async function doRun() {
    busy(true); const lbl = '<span class="lbl">Console</span>'; cons.innerHTML = lbl + statusHTML(firstLoad(lang));
    try {
      const stdin = lang === "cpp" ? ch.tests[0].input : lang === "sql" ? ch.db || l.db || c.db || "" : "";
      // En C, le code de l'élève n'a pas de main : « Exécuter » le lance avec le main des tests.
      const r = await run(lang, ed.get() + (lang === "c" || lang === "cuda" || lang === "rust" ? "\n" + (ch.tests || "") : ch.runWith ? "\n" + ch.runWith : ""), stdin, t => { cons.innerHTML = lbl + statusHTML(t); });
      cons.innerHTML = '<span class="lbl">Console' + (stdin && lang === "cpp" ? " · entrée : " + esc(stdin.replace(/\n/g, " ⏎ ")) : "") + "</span>" + consoleHTML(r, lang);
    } catch (e) { cons.innerHTML = '<span class="lbl">Console</span>' + loadFailHTML(lang, e); }
    busy(false);
  }
  async function doCheck() {
    busy(true); const lbl = '<span class="lbl">Console</span>'; cons.innerHTML = lbl + statusHTML(firstLoad(lang));
    const slot = $('[data-slot="verdict"]');
    try {
      const r = await check(lang, ch, ed.get(), t => { cons.innerHTML = lbl + statusHTML(t); }, l.db || c.db || "");
      cons.innerHTML = lbl + consoleHTML({ out: r.pre || "", err: r.err, line: r.line, figs: r.figs }, lang, r.userLines);
      slot.innerHTML = verdictHTML(r, lang);
      if (r.ok) {
        const vue = solutionVue(L, ch);
        if (marquerFait(L, ch)) {
          gain(xpDefi(l, ch, vue), (k ? "défi " + NIVEAUX[ch.niveau].nom.toLowerCase() + " réussi" : "défi réussi") + (vue ? " (solution vue)" : ""));
          if (k) { const o = $('[data-defi="' + k + '"]'); if (o) { o.classList.add("fait"); o.innerHTML = I.check + NIVEAUX[ch.niveau].nom; } const ch2 = $("#defi .block-h .chip"); if (ch2) { ch2.className = "chip ok"; ch2.innerHTML = I.check + "Réussi"; } }
          else { const o = $('[data-defi="0"]'); if (o) { o.classList.add("fait"); o.innerHTML = I.check + "Défi"; } refreshSteps(x); }
        }
      } else { L.fails = (L.fails || 0) + 1; save(); }
    } catch (e) { cons.innerHTML = '<span class="lbl">Console</span>' + loadFailHTML(lang, e); }
    busy(false);
  }
  btnRun.addEventListener("click", doRun);
  btnCheck.addEventListener("click", doCheck);
  $('[data-act="reset"]').addEventListener("click", () => { ed.set(ch.starter); delete S.code[cle]; save(); $('[data-slot="verdict"]').innerHTML = ""; });
  bindIndices(ch);
  const solBtn = $('[data-act="sol"]'); let armed = false;
  solBtn.addEventListener("click", () => {
    const fait = defiFait(L, ch), vue = solutionVue(L, ch);
    if (fait || vue || armed) {
      if (!fait && !vue) { marquerSolution(L, ch); save(); }
      ed.set(ch.solution); armed = false; solBtn.innerHTML = I.eye + "Solution";
      $('[data-slot="hint"]').innerHTML = '<div class="hint-box"><b>Solution chargée.</b> Lis-la ligne par ligne, puis clique sur Vérifier.' + (fait ? "" : " Le défi rapportera la moitié des XP.") + "</div>";
    } else {
      armed = true; solBtn.innerHTML = I.eye + "Confirmer (½ XP)";
      setTimeout(() => { if (armed) { armed = false; solBtn.innerHTML = I.eye + "Solution"; } }, 4000);
    }
  });
}

/* Défi Git : on vérifie l'état du dépôt simulé, pas les commandes tapées. */
function bindTermChallenge(x, L, lang) {
  const { l } = x; const ch = l.challenge;
  let saved = [];
  try { saved = S.code[l.id] ? JSON.parse(S.code[l.id]) : []; } catch (e) { saved = []; }
  if (!Array.isArray(saved)) saved = [];
  const opts = { setup: ch.setup || (lang === "git" ? [] : {}), history: saved, onCommand: (cmds) => { S.code[l.id] = JSON.stringify(cmds); save(); } };
  const term = lang === "git" ? mountGitTerm($('[data-gterm="gt-' + l.id + '"]'), opts) : mountShTerm($('[data-shterm="st-' + l.id + '"]'), opts);
  const slot = $('[data-slot="verdict"]');
  $('[data-act="check"]').addEventListener("click", () => {
    const res = lang === "git" ? evaluateGit(term.sim, ch.checks) : evaluateShell(term.sh, ch.checks);
    const ok = res.every(r => r.ok);
    slot.innerHTML = critHTML(res, lang === "git" ? "Bravo, le dépôt est exactement dans l'état attendu." : "Bravo, la machine est exactement dans l'état attendu.");
    if (ok && !L.ch) { L.ch = true; gain(Math.round(Math.round(l.xp * 0.6) * (L.sol ? 0.5 : 1)), L.sol ? "défi réussi (solution vue)" : "défi réussi"); refreshSteps(x); }
  });
  $('[data-act="reset"]').addEventListener("click", () => { term.reset(); slot.innerHTML = ""; });
  bindIndices(ch);
  const solBtn = $('[data-act="sol"]'); let armed = false;
  solBtn.addEventListener("click", () => {
    if (L.ch || L.sol || armed) {
      if (!L.ch && !L.sol) { L.sol = true; save(); }
      armed = false; solBtn.innerHTML = I.eye + "Solution";
      $('[data-slot="hint"]').innerHTML = '<div class="hint-box"><b>Une solution possible</b> (d\'autres chemins mènent au même état) :<pre class="out">' + esc(ch.solution.join("\n")) + "</pre>Tape-la toi-même dans le terminal pour l'ancrer." + (L.ch ? "" : " Le défi rapportera la moitié des XP.") + "</div>";
    } else {
      armed = true; solBtn.innerHTML = I.eye + "Confirmer (½ XP)";
      setTimeout(() => { if (armed) { armed = false; solBtn.innerHTML = I.eye + "Solution"; } }, 4000);
    }
  });
}

/* Défi de script Bash : écrit dans l'éditeur, lancé avec plusieurs jeux d'arguments. */
function bindScriptChallenge(x, L) {
  const { l } = x; const ch = l.challenge; let tSave, tPaint;
  // Aperçu Grafana : le tableau de bord de l'éditeur, calculé sur le Prometheus du défi.
  const live = $(".gf-live"); let world = null;
  const paint = () => { if (!live) return; try { world = world || createShell(ch.setup || {}); live.innerHTML = dashboardHTML(ed.get(), world.prom.P); } catch (e) { live.innerHTML = '<div class="gf"><div class="gf-err">' + esc(e.message) + "</div></div>"; } };
  const ed = mountEditor($('[data-ed="ed-' + l.id + '"]'), v => { clearTimeout(tSave); tSave = setTimeout(() => { S.code[l.id] = v; save(); }, 300); clearTimeout(tPaint); tPaint = setTimeout(paint, 400); }, () => doCheck());
  paint();
  const slot = $('[data-slot="verdict"]');
  function doCheck() {
    const res = runScriptTests(ch, ed.get()); const ok = res.every(r => r.ok);
    slot.innerHTML = critHTML(res.map(r => ({ ok: r.ok, label: r.label })), ch.okMsg || "Bravo, ton script passe tous les tests.") +
      res.filter(r => !r.ok).slice(0, 1).map(r => '<div class="hint-box"><b>Premier test qui échoue :</b> <code>' + esc(r.cmd) + "</code>" + (r.detail ? " (" + esc(r.detail) + ")" : "") + '<pre class="out">' + esc((r.got.out + r.got.err).trim() || "(rien affiché)") + "</pre>" + (r.expected !== undefined ? "Attendu :<pre class=\"out\">" + esc(r.expected.trim()) + "</pre>" : "") + "</div>").join("");
    if (ok && !L.ch) { L.ch = true; gain(Math.round(Math.round(l.xp * 0.6) * (L.sol ? 0.5 : 1)), L.sol ? "défi réussi (solution vue)" : "défi réussi"); refreshSteps(x); }
    else if (!ok) { L.fails = (L.fails || 0) + 1; save(); }
  }
  $('[data-act="check"]').addEventListener("click", doCheck);
  $('[data-act="reset"]').addEventListener("click", () => { ed.set(ch.starter); delete S.code[l.id]; save(); slot.innerHTML = ""; paint(); });
  bindIndices(ch);
  const solBtn = $('[data-act="sol"]'); let armed = false;
  solBtn.addEventListener("click", () => {
    if (L.ch || L.sol || armed) { if (!L.ch && !L.sol) { L.sol = true; save(); } ed.set(ch.solution); paint(); armed = false; solBtn.innerHTML = I.eye + "Solution"; $('[data-slot="hint"]').innerHTML = '<div class="hint-box"><b>Solution chargée.</b> Lis-la ligne par ligne, puis clique sur Tester.' + (L.ch ? "" : " Le défi rapportera la moitié des XP.") + "</div>"; }
    else { armed = true; solBtn.innerHTML = I.eye + "Confirmer (½ XP)"; setTimeout(() => { if (armed) { armed = false; solBtn.innerHTML = I.eye + "Solution"; } }, 4000); }
  });
}

function critHTML(res, okMsg) {
  const ok = res.every(r => r.ok);
  return '<div class="verdict ' + (ok ? "ok" : "no") + '"><div class="verdict-h">' + (ok ? I.check + okMsg : I.x + "Pas encore : " + res.filter(r => !r.ok).length + " critère(s) sur " + res.length + " à remplir.") + '</div><ul class="crit">' +
    res.map(r => '<li class="' + (r.ok ? "ok" : "no") + '">' + (r.ok ? I.check : I.x) + "<span>" + esc(r.label) + "</span></li>").join("") + "</ul></div>";
}

/* Rapport d'un workflow (problèmes + simulation), redessiné à la demande. */
function mountReport(root, getText, events, render = reportHTML) {
  let sel = 0;
  const paint = () => {
    root.innerHTML = render(getText(), events, sel);
    $$("[data-ev]", root).forEach(b => b.addEventListener("click", () => { sel = +b.dataset.ev; paint(); }));
  };
  paint();
  return paint;
}

/* Défi YAML (GitHub Actions) ou Jenkinsfile : on analyse le fichier et on simule des événements, sans runner. */
function bindYamlChallenge(x, L) {
  const { c, l } = x; const ch = l.challenge;
  const jenkins = (l.lang || c.lang) === "groovy";
  const evaluateWorkflow = jenkins ? evaluateJenkins : evaluateWf;
  // Événements à simuler : ceux du défi, sinon ceux des scénarios vérifiés (échecs simulés compris).
  const events = ch.events || (ch.checks.scenarios || []).map(s => (!jenkins && s.fail ? Object.assign({}, s.event, { fail: s.fail }) : s.event)).filter((e, i, a) => a.findIndex(o => JSON.stringify(o) === JSON.stringify(e)) === i);
  let tSave, tPaint, paint;
  const ed = mountEditor($('[data-ed="ed-' + l.id + '"]'), v => {
    clearTimeout(tSave); tSave = setTimeout(() => { S.code[l.id] = v; save(); }, 300);
    clearTimeout(tPaint); tPaint = setTimeout(() => paint(), 350);
  }, () => doCheck());
  paint = mountReport($(".wf-live"), () => ed.get(), events.length ? events : null, jenkins ? reportJenkins : reportHTML);
  const slot = $('[data-slot="verdict"]');
  function doCheck() {
    const res = evaluateWorkflow(ed.get(), ch.checks); const ok = res.every(r => r.ok);
    slot.innerHTML = critHTML(res, jenkins ? "Bravo, ton pipeline Jenkins fait exactement ce qui est demandé." : "Bravo, ton workflow fait exactement ce qui est demandé.");
    if (ok && !L.ch) { L.ch = true; gain(Math.round(Math.round(l.xp * 0.6) * (L.sol ? 0.5 : 1)), L.sol ? "défi réussi (solution vue)" : "défi réussi"); refreshSteps(x); }
    else if (!ok) { L.fails = (L.fails || 0) + 1; save(); }
  }
  $('[data-act="check"]').addEventListener("click", doCheck);
  $('[data-act="reset"]').addEventListener("click", () => { ed.set(ch.starter); delete S.code[l.id]; save(); slot.innerHTML = ""; paint(); });
  bindIndices(ch);
  const solBtn = $('[data-act="sol"]'); let armed = false;
  solBtn.addEventListener("click", () => {
    if (L.ch || L.sol || armed) {
      if (!L.ch && !L.sol) { L.sol = true; save(); }
      ed.set(ch.solution); paint(); armed = false; solBtn.innerHTML = I.eye + "Solution";
      $('[data-slot="hint"]').innerHTML = '<div class="hint-box"><b>Solution chargée.</b> Lis-la bloc par bloc, puis clique sur Vérifier.' + (L.ch ? "" : " Le défi rapportera la moitié des XP.") + "</div>";
    } else {
      armed = true; solBtn.innerHTML = I.eye + "Confirmer (½ XP)";
      setTimeout(() => { if (armed) { armed = false; solBtn.innerHTML = I.eye + "Solution"; } }, 4000);
    }
  });
}

function verdictHTML(r, lang) {
  const head = r.ok ? '<div class="verdict-h">' + I.check + (lang === "cpp" && r.cases.length > 1 ? "Tous les tests passent (" + r.cases.length + "/" + r.cases.length + ")." : "Bravo, c'est exactement ça.") + "</div>"
    : '<div class="verdict-h">' + I.x + (r.err ? (lang === "sql" ? "SQLite a refusé une instruction." : "Ton programme s'est arrêté sur une erreur.") : lang === "sql" ? "Le résultat ne correspond pas encore." : "La sortie ne correspond pas encore.") + "</div>";
  if (r.ok) return '<div class="verdict ok">' + head + "</div>";
  let cases = "";
  if (lang === "cpp") {
    cases = r.cases.filter(c => !c.ok).slice(0, 2).map(c => '<div class="case"><div class="inp"><span class="h">Entrée</span><pre>' + esc(c.input || "(vide)") + '</pre></div><div><span class="h">Attendu</span><pre>' + esc(c.expected) + '</pre></div><div><span class="h">Obtenu</span><pre>' + esc(norm(c.got) || "(rien)") + "</pre></div></div>").join("");
    const passed = r.cases.filter(c => c.ok).length;
    if (!r.err) cases = '<span style="font-size:13.5px">' + passed + " test(s) sur " + r.cases.length + " réussi(s).</span>" + cases;
  } else if (!r.err || r.cases[0].got) {
    const c = r.cases[0];
    cases = '<div class="case"><div><span class="h">Attendu</span><pre>' + esc(c.expected) + '</pre></div><div><span class="h">Obtenu</span><pre>' + esc(norm(c.got) || "(rien)") + "</pre></div></div>";
  }
  if (r.note) cases = '<p class="verdict-note">' + esc(r.note) + "</p>" + cases;
  return '<div class="verdict no">' + head + '<div class="cases">' + cases + "</div></div>";
}

function refreshSteps(x) {
  const st = lessonState(x.l); const s = $(".steps"); if (!s) return;
  const q = $('[data-jump="quiz"]', s), d = $('[data-jump="defi"]', s);
  if (st.quizDone) { q.className = "ok"; q.innerHTML = I.check + "Quiz"; const c = $("#quiz .block-h .chip"); if (c) { c.className = "chip ok"; c.innerHTML = I.check + "Réussi"; } }
  if (d && st.chDone) { d.className = "ok"; d.innerHTML = I.check + "Défi"; const c = $("#defi .block-h .chip"); if (c) { c.className = "chip ok"; c.innerHTML = I.check + "Réussi"; } }
  if (st.done) toast("Leçon terminée · " + x.l.title);
}

function pageRoadmaps() {
  return '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>Roadmaps</span></div>' +
    '<section style="display:flex;flex-direction:column;gap:10px"><h1 style="font-size:clamp(30px,4vw,42px);font-weight:800">Roadmaps métier</h1><p class="lead">Quatre parcours pour viser un poste : chaque étape liste les compétences, un mini-projet pour ton portfolio et des ressources officielles. Coche ce que tu maîtrises : une étape se coche aussi d\'elle-même quand toutes ses leçons sont terminées.</p></section>' +
    '<div class="grid3">' + ROADMAPS.map(r => { const p = rmProgress(r); const nodes = r.stages.reduce((a, s) => a + s.nodes.length, 0); return '<a class="card rm-card" href="#' + r.id + '" style="--c:' + color(r.id) + '"><span class="k">' + esc(r.kicker) + "</span><h3>" + r.name + "</h3><p>" + esc(r.intro) + '</p><div class="skills"><span class="chip">' + r.stages.length + " paliers</span><span class=\"chip\">" + nodes + " étapes</span><span class=\"chip\">" + r.certs.length + ' certifications</span></div><div class="bar"><i style="width:' + p.pct + '%"></i></div><div class="meta-row"><span>' + p.d + " / " + p.n + " acquises</span><span>" + p.pct + " %</span></div></a>"; }).join("") + "</div>";
}

/* Blocs propres à une roadmap qui suit un programme (roadmap Robotique) : rythme, budget, matériel, sécurité,
   prompt de binôme, technologies ajoutées, conseils d'embauche. Tous les champs sont facultatifs. */
function guideHTML(g) {
  const bloc = (n, titre, corps) => '<section class="card block rm-guide"><div class="block-h"><span class="n">' + n + "</span><h2>" + titre + '</h2></div><div class="prose">' + corps + "</div></section>";
  const liste = (xs) => "<ul>" + xs.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
  let n = 0; let h = "";
  if (g.rythme || g.source) h += bloc(++n, "Le programme", (g.rythme ? "<p>" + esc(g.rythme) + "</p>" : "") + (g.source ? '<p class="rm-source">D\'après <a href="' + esc(g.source[1]) + '" target="_blank" rel="noopener">' + esc(g.source[0]) + "</a>, reformulé et complété ; les ajouts sont signalés « Ajout Boucle ».</p>" : ""));
  if (g.budget) h += bloc(++n, "Trois budgets", '<div class="rm-budget">' + g.budget.map((b) => '<div><b>' + esc(b.nom) + '</b><span class="mono">' + esc(b.prix) + "</span><p>" + esc(b.detail) + "</p></div>").join("") + "</div>" + (g.budgetNote ? '<p class="rm-note">' + esc(g.budgetNote) + "</p>" : ""));
  if (g.materiel) h += bloc(++n, "Le matériel, mois par mois", '<div class="rm-table"><table><thead><tr><th>Quand</th><th>Quoi</th><th>Prix indicatif</th></tr></thead><tbody>' + g.materiel.map(([q, m, p]) => "<tr><td>" + esc(q) + "</td><td>" + esc(m) + "</td><td>" + esc(p) + "</td></tr>").join("") + "</tbody></table></div>");
  if (g.securite) h += bloc(++n, "Règles de sécurité", liste(g.securite));
  if (g.prompt) h += bloc(++n, "Ton binôme de laboratoire", "<p>Colle ces instructions dans un projet Claude (ou un autre assistant) : il te fera prédire avant d'expliquer et rappellera la sécurité à chaque circuit.</p>" + '<div class="rm-prompt"><pre><code>' + esc(g.prompt) + '</code></pre><button class="btn" type="button" data-copier>Copier</button></div>');
  if (g.ajouts) h += bloc(++n, "Ajouts Boucle", "<p>Technologies absentes de l'article mais courantes dans les équipes robotiques ; elles sont intégrées aux étapes ci-dessous.</p><ul>" + g.ajouts.map(([t, why, u]) => '<li><a href="' + esc(u) + '" target="_blank" rel="noopener"><b>' + esc(t) + "</b></a> : " + esc(why) + "</li>").join("") + "</ul>");
  if (g.embauche) h += bloc(++n, "Portfolio et embauche", liste(g.embauche));
  return h;
}
function pageRoadmap(r) {
  const p = rmProgress(r);
  return '<div style="--c:' + color(r.id) + ';display:flex;flex-direction:column;gap:26px">' +
    '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><a href="#roadmaps">Roadmaps</a><span>/</span><span>' + r.name + "</span></div>" +
    '<section class="card rm-hero"><span class="k">' + esc(r.kicker) + "</span><h1>Roadmap " + r.name + '</h1><p class="lead">' + esc(r.intro) + '</p><div class="prog"><div class="bar"><i id="rm-bar" style="width:' + p.pct + '%"></i></div><b id="rm-count">' + p.d + " / " + p.n + "</b></div></section>" +
    (r.guide ? guideHTML(r.guide) : "") +
    r.stages.map((s, si) => '<section class="stage"><div class="stage-h"><span class="no">' + String(si + 1).padStart(2, "0") + "</span><h2>" + esc(s.title) + "</h2><span>" + s.nodes.length + ' étapes</span></div><div class="nodes">' +
      s.nodes.map(n => {
        const on = nodeOn(n), auto = nodeAuto(n), k = nodeLessons(n);
        const lessons = (n.lessons || []).map(id => { const x = byId(id); return x ? '<a class="int" href="#' + id + '">' + (lessonState(x.l).done ? "✓ " : "") + "Leçon : " + esc(x.l.title) + "</a>" : ""; }).join("");
        return '<article class="card rnode' + (on ? " done" : "") + '" data-node="' + n.id + '"><div class="rnode-h"><h3>' + esc(n.title) + '</h3><label class="check"' + (auto ? ' title="Acquis : toutes les leçons liées sont terminées"' : "") + '><input type="checkbox" id="chk-' + n.id + '"' + (on ? " checked" : "") + (auto ? " disabled" : "") + '><span class="bx">' + I.check + "</span>Acquis</label></div>" +
          (k.n ? '<span class="mono" data-lecons>' + k.d + " / " + k.n + " leçon" + (k.n > 1 ? "s" : "") + " terminée" + (k.d > 1 ? "s" : "") + "</span>" : "") +
          "<p>" + esc(n.desc) + '</p><div class="skills">' + n.skills.map(k => '<span class="chip">' + esc(k) + "</span>").join("") + "</div>" +
          '<div class="project"><b>Mini-projet</b>' + esc(n.project) + "</div>" +
          '<div class="links">' + lessons + n.links.map(([t, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t) + "</a>").join("") + "</div></article>";
      }).join("") + "</div></section>").join("") +
    '<section class="rm-foot"><div class="card"><h3>Certifications utiles</h3><ul>' + r.certs.map(c => "<li>" + esc(c) + "</li>").join("") + '</ul><p style="font-size:13.5px">Les intitulés et codes d\'examen évoluent : vérifie la version en cours sur le site de l\'éditeur.</p></div>' +
      '<div class="card"><h3>Projet portfolio</h3><p>' + esc(r.portfolio) + "</p></div></section>" + projetsDeRoadmap(S, PROJETS, r.id, color) + "</div>";
}
function bindRoadmap(r) {
  $$("[data-copier]").forEach(b => b.addEventListener("click", () => {
    const code = b.parentElement.querySelector("code"); const fin = () => { b.textContent = "Copié"; setTimeout(() => { b.textContent = "Copier"; }, 1500); };
    try { navigator.clipboard.writeText(code.textContent).then(fin, () => { getSelection().selectAllChildren(code); }); } catch { getSelection().selectAllChildren(code); }
  }));
  $$("[data-node] input:not([disabled])").forEach(inp => inp.addEventListener("change", () => {
    const art = inp.closest("[data-node]"); const id = art.dataset.node;
    if (inp.checked) { S.roadmap[id] = true; art.classList.add("done"); markDay(); toast("Étape acquise"); } else { delete S.roadmap[id]; art.classList.remove("done"); }
    save(); const p = rmProgress(r); $("#rm-bar").style.width = p.pct + "%"; $("#rm-count").textContent = p.d + " / " + p.n; updateStats();
  }));
}

function pageInstaller(G, autre) {
  return '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>' + esc(G.title) + "</span></div>" +
    '<section style="display:flex;flex-direction:column;gap:10px"><h1 style="font-size:clamp(30px,4vw,42px);font-weight:800">' + esc(G.title) + '</h1><p class="lead">' + inl(G.intro) + '</p><p><a href="#' + autre[0] + '">' + esc(autre[1]) + " →</a></p></section>" +
    G.sections.map((sec, i) => '<section class="card block" id="' + sec.id + '"><div class="block-h"><span class="n">' + (i + 1) + "</span><h2>" + esc(sec.title) + '</h2></div><div class="prose">' + theoryHTML(sec.body, "bash", false) + "</div></section>").join("");
}

const STARTERS = {
  py: '# Bac à sable Python : écris, exécute, expérimente.\nnoms = ["Ada", "Linus", "Grace"]\nfor i, nom in enumerate(noms, start=1):\n    print(f"{i}. {nom} ({len(nom)} lettres)")\n',
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    for (int i = 1; i <= n; i++) {\n        cout << i << " au carre = " << i * i << endl;\n    }\n    return 0;\n}\n'
};
function pageAtelier() {
  const A = S.atelier; const lang = A.lang; const code = A[lang] || STARTERS[lang];
  return '<div class="crumbs"><a href="#home">Accueil</a><span>/</span><span>Atelier</span></div>' +
    '<section class="sec-h" style="align-items:center"><div style="display:flex;flex-direction:column;gap:6px"><h1 style="font-size:clamp(28px,3.6vw,40px);font-weight:800">Atelier</h1><p class="lead">Un éditeur libre pour tester une idée ou t\'entraîner sur un exercice LeetCode. Ton code reste dans ce navigateur.</p></div>' +
    '<div class="seg" role="group" aria-label="Langage"><button type="button" data-lang="py" aria-pressed="' + (lang === "py") + '">Python</button><button type="button" data-lang="cpp" aria-pressed="' + (lang === "cpp") + '">C++</button></div></section>' +
    '<div class="ide" style="--c:' + color(lang) + '"><div class="ide-bar"><span class="file"><i></i>' + (lang === "py" ? "atelier.py" : "atelier.cpp") + '</span><button class="tb" type="button" data-act="reset">' + I.reset + "Exemple</button></div>" +
      editorHTML("ed-atelier", lang, code) +
      '<div class="stdin"><label for="atelier-stdin">Entrée (stdin)' + (lang === "py" ? " · lue par input()" : " · lue par cin") + '</label><textarea id="atelier-stdin" rows="2" spellcheck="false">' + esc(A.stdin || (lang === "cpp" ? "5" : "")) + "</textarea></div>" +
      '<div class="ide-actions"><button class="btn sm primary" type="button" data-act="run">' + I.play + 'Exécuter</button><span class="kbd">Ctrl + Entrée</span></div>' +
      '<div class="console" aria-live="polite"><span class="lbl">Console</span><span class="dim">La sortie s\'affiche ici.</span></div></div>' +
    (lang === "cpp" ? '<div class="note" style="--c:var(--cpp)">' + I.info + "<span>Interpréteur pédagogique : iostream, cstdio, types de base, boucles, fonctions, tableaux, pointeurs, récursion. Pour string, vector ou les classes, compile avec g++.</span></div>" : "");
}
function bindAtelier() {
  const A = S.atelier; const lang = A.lang; let tSave;
  if (lang === "py") preloadPy("");
  const ed = mountEditor($('[data-ed="ed-atelier"]'), v => { clearTimeout(tSave); tSave = setTimeout(() => { A[lang] = v; save(); }, 300); }, () => go());
  const sIn = $("#atelier-stdin"); sIn.addEventListener("input", () => { A.stdin = sIn.value; save(); });
  const btn = $('[data-act="run"]'), cons = $(".console");
  async function go() {
    const lbl = '<span class="lbl">Console</span>';
    btn.disabled = true; cons.innerHTML = lbl + statusHTML(firstLoad(lang));
    try { const r = await run(lang, ed.get(), sIn.value, t => { cons.innerHTML = lbl + statusHTML(t); }); cons.innerHTML = lbl + consoleHTML(r, lang); }
    catch (e) { cons.innerHTML = lbl + loadFailHTML(lang, e); }
    btn.disabled = false;
  }
  btn.addEventListener("click", go);
  $('[data-act="reset"]').addEventListener("click", () => { ed.set(STARTERS[lang]); });
  $$(".seg button").forEach(b => b.addEventListener("click", () => { if (b.dataset.lang !== A.lang) { A[A.lang] = ed.get(); A.lang = b.dataset.lang; save(); render(); } }));
}

/* ===================== Routeur ===================== */
// Anciennes adresses : un cours scindé ou renommé garde ses liens.
const ALIAS = { exploitation: "observabilite" };
/* Mesure d'usage anonyme, sur le site Vercel seulement (lib/mesure.js). Une adresse inconnue est comptée « /autre » : au
   retour d'une connexion, le fragment contient un jeton qui ne doit partir nulle part. */
const PAGES = new Set(["installer", "installer-devops", "roadmaps", "cours", "revision", "certifs", "projets", "atelier", "connexion", "inscription", "mot-de-passe-oublie", "nouveau-mot-de-passe", "compte", "confidentialite",
  ...COURSES.map(c => c.route), ...ROADMAPS.map(r => r.id), ...PROJETS.map(p => p.id), ...CERTS.map(c => "cert-" + c.id)]);
const signalerPage = demarrerMesure(route => PAGES.has(route) || !!byId(route));
function render() {
  const brute = (location.hash || "#home").slice(1) || "home";
  if (ALIAS[brute]) { history.replaceState(null, "", "#" + ALIAS[brute]); }
  const route = ALIAS[brute] || brute;
  const el = app(); let bind = null;
  const course = COURSES.find(c => c.route === route);
  if (course) { el.innerHTML = pageCourse(course); }
  else if (route === "installer" || route === "installer-devops") { el.innerHTML = route === "installer" ? pageInstaller(INSTALL, ["installer-devops", "Installer les outils DevOps (Docker, Kubernetes, Jenkins, AWS…)"]) : pageInstaller(INSTALL_DEVOPS, ["installer", "Installer ton environnement (Python, VS Code, Git, WSL)"]); bind = () => { snipSetup = {}; bindSnippets(app()); }; }
  else if (route === "roadmaps") el.innerHTML = pageRoadmaps();
  else if (route === "cours") el.innerHTML = pageCours();
  else if (route === "revision") { el.innerHTML = pageRevision(); bind = bindRevision; }
  else if (route === "certifs") el.innerHTML = pageCerts(S, CERTS, color);
  else if (route === "projets") el.innerHTML = pageProjets(S, PROJETS, ROADMAPS, color);
  else if (PROJETS.some(p => p.id === route)) { const p = PROJETS.find(p => p.id === route); el.innerHTML = pageProjet(S, p, ROADMAPS, byId, color, I); bind = () => bindProjet(S, p, { save, toast, markDay, updateStats }); }
  else if (CERTS.some(c => "cert-" + c.id === route)) { const c = CERTS.find(c => "cert-" + c.id === route); el.innerHTML = pageCert(S, c); bind = () => bindCert(S, c, { save, gain, today, rerender: () => { render(); window.scrollTo(0, 0); } }); }
  else if (route === "atelier") { el.innerHTML = pageAtelier(); bind = bindAtelier; }
  else if (["connexion", "inscription", "mot-de-passe-oublie"].includes(route)) { el.innerHTML = pageConnexion(route === "mot-de-passe-oublie" ? "oubli" : route); bind = () => bindConnexion({ apres: "#compte" }); }
  else if (route === "nouveau-mot-de-passe") { el.innerHTML = pageNouveauMdp(); bind = () => bindNouveauMdp({ fini: () => { toast("Mot de passe modifié", I.check); location.hash = "#compte"; } }); }
  else if (route === "compte") {
    el.innerHTML = pageCompte(tableauDeBord(), ROADMAPS, profilCourant);
    bind = () => bindCompte({
      deconnecte: () => { toast("Tu es déconnecté", I.check); location.hash = "#home"; },
      profilMaj: (p) => { profilCourant = p; majEntete(p); },
      supprime: () => {
        if (synchro) { synchro.arreter(); synchro = null; }
        profilCourant = null; resetAll(); majEntete(null); updateStats();
        toast("Compte et données supprimés", I.check); location.hash = "#home";
      }
    });
  }
  else if (route === "confidentialite") el.innerHTML = pageConfidentialite();
  else if (ROADMAPS.some(r => r.id === route)) { const r = ROADMAPS.find(r => r.id === route); el.innerHTML = pageRoadmap(r); bind = () => bindRoadmap(r); }
  else if (byId(route)) { const x = byId(route); el.innerHTML = pageLesson(x); bind = () => bindLesson(x); }
  else el.innerHTML = pageHome();
  el.insertAdjacentHTML("beforeend", '<p class="foot"><span id="synchro">' + texteSynchro() + '</span> <button type="button" id="export">Exporter</button> · <button type="button" id="import">Importer</button><input type="file" id="import-fichier" accept="application/json,.json" hidden> · <button type="button" id="wipe">Réinitialiser la progression</button></p>');
  setNav(route); updateStats(); if (bind) bind();
  signalerPage(route);
  /* Sauvegarde (audit #16) : un fichier JSON à recharger sur un autre navigateur. */
  $("#export").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([exporter(S)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = nomFichier(today()); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); rawToast("Progression exportée", I.check);
  });
  const fichier = $("#import-fichier");
  $("#import").addEventListener("click", () => fichier.click());
  fichier.addEventListener("change", async () => {
    const f = fichier.files[0]; if (!f) return;
    const r = importer(await f.text());
    if (!r.ok) { rawToast(r.erreur, I.x); return; }
    remplacer(r.etat); render(); rawToast("Progression importée : " + S.xp + " XP", I.check);
  });
  const w = $("#wipe"); let armed = false;
  w.addEventListener("click", () => {
    if (!armed) { armed = true; w.textContent = "Confirmer : tout effacer ?"; setTimeout(() => { armed = false; w.textContent = "Réinitialiser la progression"; }, 4000); return; }
    resetAll(); render(); toast("Progression remise à zéro", I.bolt);
  });
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
render();


/* Hors ligne (AUDIT #19) : le service worker garde une copie du site ; voir public/sw.js. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
window.addEventListener("offline", () => toast("Hors ligne : Boucle continue avec sa copie locale", I.bolt));
window.addEventListener("online", () => toast("De retour en ligne", I.check));

/* Comptes (Supabase) : désactivés si config.js est vide. Le lien de l'en-tête suit la session ; connecté, la
   progression se synchronise avec le compte (lib/synchro.js). */
const PAGES_COMPTE = ["connexion", "inscription", "mot-de-passe-oublie", "nouveau-mot-de-passe", "compte"];
// var : render() lit ces variables dès le premier affichage, avant que cette partie du module soit exécutée.
var profilCourant = null, synchro = null, statutSynchro = "";
function texteSynchro() {
  if (!synchro) return "Ta progression est enregistrée dans ce navigateur.";
  return { synchro: "Synchronisation…", erreur: "Hors ligne : ta progression sera envoyée au retour du réseau." }[statutSynchro] || "Ta progression est synchronisée avec ton compte.";
}
function majSynchro(statut) { statutSynchro = statut; const el = $("#synchro"); if (el) el.textContent = texteSynchro(); }
surSauvegarde(() => { if (synchro) synchro.planifier(); });
window.addEventListener("online", () => { if (synchro) synchro.planifier(); });
document.addEventListener("visibilitychange", () => {
  // Retour sur l'onglet : un autre appareil a peut-être avancé.
  if (synchro && document.visibilityState === "visible") synchro.demarrer().catch(() => {});
});
async function lancerSynchro(session) {
  if (synchro && synchro.utilisateur === session.user.id) return;
  if (synchro) synchro.arreter();
  synchro = new Synchro({
    client: await obtenirClient(), utilisateur: session.user.id, etat: () => S, onStatut: majSynchro,
    remplacer: (etat) => { const avant = S; remplacer(etat, true); if (!memes(avant, S)) { updateStats(); render(); } }
  });
  synchro.demarrer().catch(() => majSynchro("erreur"));
}
majEntete(null);
if (comptesActifs()) {
  surChangement((evenement, session) => {
    const route = (location.hash || "#home").slice(1);
    if (evenement === "PASSWORD_RECOVERY") { location.hash = "#nouveau-mot-de-passe"; render(); return; }
    if (!session) { profilCourant = null; if (synchro) { synchro.arreter(); synchro = null; majSynchro(""); } }
    else lancerSynchro(session);
    majEntete(profilCourant);
    if (session && (evenement === "SIGNED_IN" || evenement === "INITIAL_SESSION")) {
      lireProfil().then((p) => { profilCourant = p; majEntete(p); if ((location.hash || "").slice(1) === "compte") render(); }).catch(() => {});
      const apres = pageApresConnexion();
      if (apres) { location.hash = apres; return; }
      if (evenement === "SIGNED_IN" && ["connexion", "inscription"].includes(route)) { location.hash = "#compte"; return; }
    }
    if (PAGES_COMPTE.includes(route)) render();
  });
  obtenirClient().catch(() => toast("Module de connexion indisponible", I.bolt));
}
