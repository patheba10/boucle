/* Helm simulé : gabarits Go (sous-ensemble), valeurs, commandes branchées sur le cluster kind simulé. */
import test from "node:test";
import assert from "node:assert/strict";
import { renderAll, truthy, show } from "../../public/assets/js/lib/helm/template.js";
import { mergeValues, parseSet } from "../../public/assets/js/lib/helm/helm.js";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";
import { k8sSetup } from "../../public/content/courses/kubernetes/commun.js";

const CTX = { Values: { replicaCount: 2, image: { repository: "ghcr.io/x/api", tag: "" }, resources: { limits: { memory: "256Mi" } }, env: { B: "2", A: 1 }, debug: false, liste: ["a", "b"] }, Release: { Name: "prod", Namespace: "default" }, Chart: { Name: "api", AppVersion: "1.4.0" } };
const R = (tpl, ctx = CTX) => renderAll({ "api/templates/x.yaml": tpl }, ctx)["api/templates/x.yaml"];
const E = (tpl, ctx = CTX) => { try { R(tpl, ctx); return ""; } catch (e) { return e.message; } };

test("gabarits : valeurs, pipelines, default, quote, contrôle des espaces", () => {
  assert.equal(R("{{ .Values.replicaCount }}"), "2");
  assert.equal(R('{{ .Values.image.tag | default .Chart.AppVersion }}'), "1.4.0");
  assert.equal(R("{{ .Values.image.repository | quote }}"), '"ghcr.io/x/api"');
  assert.equal(R("a\n  {{- .Release.Name -}}\n  b"), "aprodb");
  assert.equal(R("{{ .Values.absent }}|"), "|", "une valeur absente s'affiche vide, comme Helm 3");
  assert.equal(R('{{ printf "%s-%s" .Release.Name .Chart.Name | upper }}'), "PROD-API");
  assert.equal(R("{{/* commentaire */}}x"), "x");
  assert.equal(R('{{ $n := .Release.Name }}{{ $n }}-{{ $.Chart.Name }}'), "prod-api");
});

test("gabarits : if / else if / else, with, range sur listes et dictionnaires", () => {
  assert.equal(R("{{ if .Values.debug }}d{{ else if eq .Release.Name \"prod\" }}p{{ else }}x{{ end }}"), "p");
  assert.equal(R("{{ with .Values.image }}{{ .repository }}{{ end }}"), "ghcr.io/x/api");
  assert.equal(R("{{ with .Values.absent }}x{{ else }}vide{{ end }}"), "vide");
  assert.equal(R("{{ range .Values.liste }}[{{ . }}]{{ end }}"), "[a][b]");
  assert.equal(R("{{ range $k, $v := .Values.env }}{{ $k }}={{ $v }};{{ end }}"), "A=1;B=2;", "clés triées, comme Go");
  assert.equal(R("{{ range $i, $v := .Values.liste }}{{ $i }}{{ $v }}{{ end }}"), "0a1b");
  assert.equal(R("{{ range .Values.absent }}x{{ else }}rien{{ end }}"), "rien");
  assert.ok(truthy([1]) && !truthy([]) && !truthy({}) && !truthy("") && !truthy(0) && truthy("0"));
  assert.equal(show({ b: 1, a: [1, 2] }), "map[a:[1 2] b:1]");
});

test("gabarits : define, include, nindent, toYaml", () => {
  const files = {
    "api/templates/_helpers.tpl": '{{- define "api.labels" -}}\napp: {{ .Chart.Name }}\nrelease: {{ .Release.Name }}\n{{- end }}',
    "api/templates/d.yaml": "metadata:\n  labels:\n    {{- include \"api.labels\" . | nindent 4 }}\nresources:\n  {{- toYaml .Values.resources | nindent 2 }}\n"
  };
  const out = renderAll(files, CTX);
  assert.deepEqual(Object.keys(out), ["api/templates/d.yaml"], "les fichiers _*.tpl ne produisent rien");
  assert.equal(out["api/templates/d.yaml"], "metadata:\n  labels:\n    app: api\n    release: prod\nresources:\n  limits:\n    memory: 256Mi\n");
});

test("gabarits : erreurs au format de Helm", () => {
  assert.equal(E("{{ .Values.image.nope.x }}"), 'template: api/templates/x.yaml:1:1: executing "api/templates/x.yaml" at <.Values.image.nope.x>: nil pointer evaluating interface {}.x');
  assert.equal(E("a\n{{ nindnet 4 . }}"), 'parse error at (api/templates/x.yaml:2): function "nindnet" not defined');
  assert.equal(E('{{ required "image.tag est obligatoire" .Values.image.tag }}'), "execution error at (api/templates/x.yaml:1:1): image.tag est obligatoire");
  assert.match(E("{{ if .Values.debug }}x"), /unexpected EOF/);
  assert.match(E('{{ include "inconnu" . }}'), /no template "inconnu"/);
  assert.match(E("{{ $x }}"), /undefined variable "\$x"/);
});

test("valeurs : fusion profonde et --set typé", () => {
  assert.deepEqual(mergeValues({ a: { b: 1, c: 2 }, l: [1] }, { a: { c: 3 }, l: [2] }), { a: { b: 1, c: 3 }, l: [2] });
  assert.deepEqual(parseSet("image.tag=1.1,replicaCount=3,debug=true,x=null"), { image: { tag: "1.1" }, replicaCount: 3, debug: true, x: null });
  assert.deepEqual(parseSet("n=007", {}, true), { n: "007" });
});

const monde = () => createShell(k8sSetup({}));
const run = (sh, c) => sh.run(c);

test("helm : create, lint, template, install, upgrade, history, rollback, uninstall", () => {
  const sh = monde();
  assert.match(run(sh, "helm create api").out, /Creating api/);
  assert.match(run(sh, "helm lint ./api").out, /1 chart\(s\) linted, 0 chart\(s\) failed/);
  assert.match(run(sh, "helm template b ./api").out, /# Source: api\/templates\/deployment.yaml\n[\s\S]*name: b-api/);
  const i = run(sh, "helm install b ./api --set image.repository=ghcr.io/eleve/boutique-api --set image.tag=1.0");
  assert.equal(i.code, 0, i.err);
  assert.match(i.out, /STATUS: deployed\nREVISION: 1/);
  assert.match(run(sh, "kubectl get secrets").out, /sh\.helm\.release\.v1\.b\.v1 +helm\.sh\/release\.v1/);
  assert.match(run(sh, "helm upgrade b ./api --reuse-values --set image.tag=1.1").out, /has been upgraded[\s\S]*REVISION: 2/);
  assert.match(run(sh, "kubectl get deploy b-api -o wide").out, /boutique-api:1\.1/);
  assert.match(run(sh, "helm rollback b").out, /Rollback was a success/);
  assert.match(run(sh, "helm history b").out, /3 .*deployed .*Rollback to 1/);
  assert.match(run(sh, "kubectl get deploy b-api -o wide").out, /boutique-api:1\.0/);
  assert.match(run(sh, "helm get values b").out, /USER-SUPPLIED VALUES:\nimage:\n  repository: ghcr.io\/eleve\/boutique-api\n  tag: '1.0'/);
  const ok = []; evaluate(sh, { helm: { b: { revision: 3, rolledBackTo: 1, values: { "image.tag": "1.0" }, chart: "api-0.1.0" } } }).forEach((r) => ok.push(r.ok));
  assert.ok(ok.every(Boolean), JSON.stringify(ok));
  assert.match(run(sh, "helm uninstall b").out, /release "b" uninstalled/);
  assert.doesNotMatch(run(sh, "kubectl get deploy,secrets").out, /b-api|sh\.helm/);
});

test("helm : erreurs de Helm (nom pris, pas de release, objet étranger, namespace, dépôt distant)", () => {
  const sh = monde(); run(sh, "helm create api");
  run(sh, "helm install b ./api");
  assert.match(run(sh, "helm install b ./api").err, /^Error: INSTALLATION FAILED: cannot re-use a name that is still in use/);
  assert.match(run(sh, "helm upgrade x ./api").err, /UPGRADE FAILED: "x" has no deployed releases/);
  assert.match(run(sh, "helm upgrade --install x ./api").out, /Release "x" does not exist\. Installing it now\./);
  run(sh, "kubectl create deployment c-api --image=nginx:1.27-alpine");
  assert.match(run(sh, "helm install c ./api").err, /cannot be imported into the current release: invalid ownership metadata/);
  assert.match(run(sh, "helm install d ./api -n prod").err, /namespaces "prod" not found/);
  assert.equal(run(sh, "helm install d ./api -n prod --create-namespace").code, 0);
  assert.match(run(sh, "helm install e bitnami/nginx").err, /ne télécharge pas de charts/);
  assert.match(run(sh, "helm install Mauvais ./api").err, /invalid release name/);
  assert.match(run(sh, "helm template ./absent").err, /not found/);
});

test("helm upgrade supprime les objets retirés du chart", () => {
  const sh = monde(); run(sh, "helm create api");
  sh.fs.write("/home/eleve/k8s/api/templates/cm.yaml", "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: {{ .Release.Name }}-conf\ndata:\n  A: \"1\"\n", "eleve");
  run(sh, "helm install b ./api");
  assert.match(run(sh, "kubectl get cm").out, /b-conf/);
  run(sh, "rm api/templates/cm.yaml"); run(sh, "helm upgrade b ./api");
  assert.doesNotMatch(run(sh, "kubectl get cm").out, /b-conf/);
});
