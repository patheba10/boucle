/* Affichage d'un Jenkinsfile simulé : problèmes, graphe des stages (même rendu que GitHub Actions), résultat,
   blocs post exécutés et console. */
import { esc } from "../util.js";
import { analyze, formatErrors } from "./jenkinsfile.js";
import { issuesHTML, planHTML } from "../wfview.js";
import { highlight } from "../highlight.js";

/** Builds à simuler par défaut, déduits des conditions when du Jenkinsfile. */
export function defaultEvents(doc) {
  const w = JSON.stringify(doc ? doc.stages : []);
  const evs = [{ branch: "main" }, { branch: "feature/recherche" }];
  if (w.includes('"type":"changeRequest"')) evs.push({ pr: { id: 7, target: "main", branch: "feature/recherche" } });
  if (w.includes('"type":"buildingTag"') || w.includes('"type":"tag"')) evs.push({ tag: "v1.0.0" });
  return evs;
}

const RES = { SUCCESS: ["success", "Réussi"], FAILURE: ["failure", "Échoué"], ABORTED: ["failure", "Interrompu"], UNSTABLE: ["failure", "Instable"] };

export function runHTML(r) {
  const jobs = r.stages.filter((s) => !s.group).map((s) => ({ id: s.id, name: s.name, stage: s.col, needs: s.needs, status: s.status, why: s.why, steps: s.steps, matrix: 1, environment: null }));
  const [cls, fr] = RES[r.result] || ["failure", r.result];
  return '<p class="jk-res ' + cls + '">Résultat du build : <b>' + fr + "</b> (" + r.result + ")" + (r.post.length ? " · post : " + esc(r.post.join(", ")) : "") + "</p>" +
    planHTML({ triggered: true, jobs }) +
    (r.notes.length ? '<ul class="wf-skip">' + r.notes.map((n) => "<li>" + esc(n) + "</li>").join("") + "</ul>" : "") +
    '<details class="jk-console"><summary>Console du build</summary><pre class="out">' + highlight(r.log, "log") + "</pre></details>";
}

/** Rapport complet ; `sel` = index du build affiché ; `events` absent : déduits du Jenkinsfile. */
export function reportHTML(text, events, sel = 0) {
  const first = analyze(text, []);
  const evs = events && events.length ? events : defaultEvents(first.doc);
  const a = analyze(text, evs);
  let h = issuesHTML(a.issues);
  if (a.issues.some((i) => i.level === "error")) h += '<details class="jk-console" open><summary>Console du build</summary><pre class="out">' + highlight(formatErrors(a.issues) + "Finished: FAILURE", "log") + "</pre></details>";
  if (a.runs.length) {
    const i = Math.min(sel, a.runs.length - 1);
    h += '<div class="wf-sim"><div class="wf-tabs" role="tablist" aria-label="Simuler un build">' +
      a.runs.map((r, k) => '<button type="button" role="tab" data-ev="' + k + '" aria-selected="' + (k === i) + '">' + esc(r.label) + "</button>").join("") + "</div>" + runHTML(a.runs[i]) + "</div>";
  }
  return h;
}
