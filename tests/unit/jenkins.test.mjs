/* Jenkinsfile simulé : analyse, erreurs au format de Jenkins, simulation de builds, critères de défi, rendu. */
import test from "node:test";
import assert from "node:assert/strict";
import { parse, simulate, evaluate, formatErrors, evalExpression, globMatch, envOf } from "../../public/assets/js/lib/jenkins/jenkinsfile.js";
import { reportHTML, defaultEvents } from "../../public/assets/js/lib/jenkins/jkview.js";
import { highlight } from "../../public/assets/js/lib/highlight.js";

const CI = `pipeline {
  agent { docker { image 'python:3.12-slim' } }
  environment {
    APP = 'api'
    TAG = "\${APP}-\${BUILD_NUMBER}"
  }
  options {
    timeout(time: 15, unit: 'MINUTES')
    disableConcurrentBuilds()
  }
  stages {
    stage('Installer') {
      steps { sh 'pip install -r requirements.txt' }
    }
    stage('Qualité') {
      parallel {
        stage('Lint') { steps { sh 'ruff check .' } }
        stage('Tests') {
          steps { sh 'pytest -q --junitxml=reports/tests.xml' }
          post { always { junit 'reports/*.xml' } }
        }
      }
    }
    stage('Image') {
      when { branch 'main' }
      steps {
        sh "docker build -t ghcr.io/demo/\${TAG} ."
        withCredentials([usernamePassword(credentialsId: 'ghcr', usernameVariable: 'GH_USER', passwordVariable: 'GH_TOKEN')]) {
          sh 'echo $GH_TOKEN | docker login ghcr.io -u $GH_USER --password-stdin'
        }
      }
    }
  }
  post {
    failure { echo 'Build cassé' }
    always { cleanWs() }
  }
}`;

const errs = (t) => parse(t).issues.filter((i) => i.level === "error").map((i) => i.msg);
const warns = (t) => parse(t).issues.filter((i) => i.level === "warn").map((i) => i.msg);

test("analyse : un pipeline complet est valide et son modèle est lisible", () => {
  const { doc, issues } = parse(CI);
  assert.deepEqual(issues, []);
  assert.equal(doc.agent.type, "docker");
  assert.equal(doc.agent.image, "python:3.12-slim");
  assert.deepEqual(doc.stages.map((s) => s.name), ["Installer", "Qualité", "Image"]);
  assert.deepEqual(doc.stages[1].parallel.map((s) => s.name), ["Lint", "Tests"]);
  assert.deepEqual(doc.options.map((o) => o.name), ["timeout", "disableConcurrentBuilds"]);
  assert.equal(doc.options[0].args.time, 15);
  assert.equal(doc.stages[2].when.conds[0].pattern, "main");
  assert.deepEqual(doc.stages[2].steps[1].creds, [{ kind: "usernamePassword", id: "ghcr", vars: ["GH_USER", "GH_TOKEN"] }]);
});

test("erreurs de compilation, avec les messages de Jenkins", () => {
  assert.deepEqual(errs("pipeline {\n  stages { stage('A') { steps { sh 'x' } } }\n}"), ['Missing required section "agent"']);
  assert.deepEqual(errs("pipeline {\n  agent any\n}"), ['Missing required section "stages"']);
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { sh 'make' } }\n}").some((m) => m.startsWith('Unknown stage section "sh". Starting with version 0.5')));
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { steps { sh 'a' } }\n stage('A') { steps { sh 'b' } } }\n}").includes('Duplicate stage name: "A"'));
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { steps { bidule 'x' } } }\n}")[0].startsWith("No such DSL method 'bidule'"));
  assert.deepEqual(errs("pipeline {\n  agent any\n  foo { }\n  stages { stage('A') { steps { sh 'a' } } }\n}"), ['Undefined section "foo"']);
  assert.ok(errs("pipeline {\n  agent docker\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].startsWith('Invalid agent type "docker"'));
  assert.ok(errs("pipeline {\n  agent { machine 'x' }\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].startsWith('Invalid agent type "machine"'));
  assert.deepEqual(errs("pipeline {\n  agent any\n  stages { }\n}"), ["No stages specified"]);
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { when { branche 'main' } steps { sh 'a' } } }\n}")[0].startsWith("Unknown conditional branche"));
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { steps { sh 'a' } } }\n  post { toujours { echo 'x' } }\n}")[0].includes("not allowed in post"));
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { steps { sh 'a' } parallel { stage('B') { steps { sh 'b' } } } } }\n}")[0].startsWith("Only one of"));
  assert.ok(errs("pipeline {\n  agent any\n  options { timeoutt(time: 5) }\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].startsWith('Invalid option type "timeoutt"'));
  assert.ok(errs("pipeline {\n  agent any\n  stages { stage('A') { steps { sh 'a' }\n}")[0].includes("jamais fermée"));
  assert.ok(errs("node {\n  sh 'make'\n}")[0].includes("pipeline scripté"));
  assert.ok(errs("pipeline {\n  agent any\n  environment { 1X = 'a' }\n  stages { stage('A') { steps { sh 'a' } } }\n}").length);
});

test("formatErrors : sortie de la console Jenkins", () => {
  const out = formatErrors(parse("pipeline {\n  stages { stage('A') { sh 'x' } }\n}").issues);
  assert.match(out, /^org\.codehaus\.groovy\.control\.MultipleCompilationErrorsException: startup failed:\n/);
  assert.match(out, /WorkflowScript: 1: Missing required section "agent" @ line 1, column 1\./);
  assert.match(out, /\n3 errors\n$/);
  assert.equal(formatErrors([]), "");
});

test("avertissements : image sans version, secret interpolé par Groovy, agent none sans agent de stage", () => {
  assert.ok(warns("pipeline {\n  agent { docker { image 'python' } }\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].includes("sans version"));
  assert.ok(warns("pipeline {\n  agent { docker { image 'node:latest' } }\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].includes("sans version"));
  const secret = `pipeline {
  agent any
  environment { REG = credentials('registre') }
  stages { stage('Push') { steps { sh "docker login -u \${REG_USR} -p \${REG_PSW}" } } }
}`;
  assert.ok(warns(secret)[0].includes("REG_USR, REG_PSW"));
  assert.deepEqual(warns(secret.replace('"docker login -u ${REG_USR} -p ${REG_PSW}"', "'docker login -u $REG_USR -p $REG_PSW'")), []);
  assert.ok(warns("pipeline {\n  agent none\n  stages { stage('A') { steps { sh 'a' } } }\n}")[0].includes("agent none"));
  assert.deepEqual(warns(CI), []);
});

test("simulation : branche, pull request, tag, et condition when", () => {
  const { doc } = parse(CI);
  const st = (ev) => Object.fromEntries(simulate(doc, ev).stages.map((s) => [s.name, s.status]));
  assert.deepEqual(st({ branch: "main" }), { Installer: "success", "Qualité": "success", Lint: "success", Tests: "success", Image: "success" });
  assert.equal(st({ branch: "feature/x" }).Image, "skipped");
  assert.equal(st({ pr: { id: 3, target: "main" } }).Image, "skipped");
  const r = simulate(doc, { branch: "feature/x" });
  assert.match(r.stages.find((s) => s.name === "Image").why, /when non remplie \(branche main\)/);
  assert.equal(envOf({ pr: { id: 9, target: "main" } }).BRANCH_NAME, "PR-9");
  assert.equal(envOf({ tag: "v2.0.0" }).TAG_NAME, "v2.0.0");
});

test("simulation : un échec saute la suite, les branches parallèles vont au bout, post s'exécute", () => {
  const { doc } = parse(CI);
  const r = simulate(doc, { branch: "main", fail: ["Lint"] });
  const st = Object.fromEntries(r.stages.map((s) => [s.name, s.status]));
  assert.equal(r.result, "FAILURE");
  assert.equal(st.Lint, "failure");
  assert.equal(st.Tests, "success", "la branche parallèle va au bout");
  assert.equal(st["Qualité"], "failure");
  assert.equal(st.Image, "skipped");
  assert.deepEqual(r.post, ["always", "failure"]);
  assert.match(r.log, /Stage "Image" skipped due to earlier failure\(s\)/);
  assert.match(r.log, /Finished: FAILURE$/);
  const tests = r.stages.find((s) => s.name === "Tests");
  assert.deepEqual(tests.post, ["always"]);
});

test("simulation : failFast, retry, input, post changed / fixed / regression", () => {
  const ff = parse("pipeline {\n  agent any\n  stages { stage('Q') { failFast true\n parallel { stage('A') { steps { sh 'a' } } stage('B') { steps { sh 'b' } } } } }\n}").doc;
  const r1 = simulate(ff, { fail: ["A"] });
  assert.equal(r1.stages.find((s) => s.name === "B").status, "skipped");
  const rt = parse("pipeline {\n  agent any\n  stages { stage('Deploy') { steps { retry(3) { sh './deploy.sh' } } } }\n}").doc;
  const r2 = simulate(rt, { fail: ["Deploy"] });
  assert.equal(r2.result, "FAILURE");
  assert.equal((r2.log.match(/\+ \.\/deploy\.sh/g) || []).length, 3);
  assert.equal(simulate(rt, {}).result, "SUCCESS");
  const ip = parse("pipeline {\n  agent any\n  stages { stage('Prod') { input { message 'Déployer ?' } steps { sh './deploy.sh' } } }\n  post { aborted { echo 'refusé' } }\n}").doc;
  const r3 = simulate(ip, { abortInput: true });
  assert.equal(r3.result, "ABORTED");
  assert.deepEqual(r3.post, ["aborted"]);
  assert.equal(simulate(ip, {}).result, "SUCCESS");
  const pc = parse("pipeline {\n  agent any\n  stages { stage('A') { steps { sh 'a' } } }\n  post { changed { echo 'c' } fixed { echo 'f' } regression { echo 'r' } }\n}").doc;
  assert.deepEqual(simulate(pc, { previous: "FAILURE" }).post, ["changed", "fixed"]);
  assert.deepEqual(simulate(pc, { previous: "SUCCESS", fail: ["A"] }).post, ["changed", "regression"]);
  assert.deepEqual(simulate(pc, { previous: "SUCCESS" }).post, []);
});

test("simulation : paramètres, expression, tag, changeRequest, secrets masqués dans la console", () => {
  const t = `pipeline {
  agent any
  parameters { booleanParam(name: 'DEPLOY', defaultValue: false, description: 'Déployer ?') }
  environment { REG = credentials('registre') }
  stages {
    stage('Release') { when { buildingTag() } steps { sh 'make release' } }
    stage('Revue') { when { changeRequest target: 'main' } steps { sh 'make preview' } }
    stage('Deploy') { when { expression { return params.DEPLOY && env.BRANCH_NAME == 'main' } } steps { sh 'curl -u $REG_USR:$REG_PSW https://x' } }
  }
}`;
  const { doc } = parse(t);
  const st = (ev) => Object.fromEntries(simulate(doc, ev).stages.map((s) => [s.name, s.status]));
  assert.deepEqual(st({ branch: "main" }), { Release: "skipped", Revue: "skipped", Deploy: "skipped" });
  assert.equal(st({ branch: "main", params: { DEPLOY: true } }).Deploy, "success");
  assert.equal(st({ branch: "dev", params: { DEPLOY: true } }).Deploy, "skipped");
  assert.equal(st({ tag: "v1.2.0" }).Release, "success");
  assert.equal(st({ pr: { id: 4, target: "main" } }).Revue, "success");
  assert.equal(st({ pr: { id: 4, target: "dev" } }).Revue, "skipped");
  const log = simulate(doc, { branch: "main", params: { DEPLOY: true } }).log;
  assert.match(log, /\+ curl -u \*\*\*\*:\*\*\*\* https:\/\/x/);
  assert.doesNotMatch(log, /REG_PSW/);
});

test("evalExpression et globMatch", () => {
  const ctx = { env: { BRANCH_NAME: "release/1.2", BUILD_NUMBER: "42" }, params: { DEPLOY: true, ENV: "prod" } };
  assert.equal(evalExpression("return env.BRANCH_NAME.startsWith('release/')", ctx), true);
  assert.equal(evalExpression("params.ENV == 'prod' && !params.DEPLOY", ctx), false);
  assert.equal(evalExpression("params.ENV != 'prod' || BRANCH_NAME == 'release/1.2'", ctx), true);
  assert.throws(() => evalExpression("currentBuild.result == null", ctx));
  assert.ok(globMatch("release/*", "release/1.2"));
  assert.ok(!globMatch("release/*", "release/1.2/hotfix"));
  assert.ok(globMatch("feature/**", "feature/a/b"));
  assert.ok(globMatch("v*", "v1.0.0"));
});

test("evaluate : critères d'un défi, scénarios compris", () => {
  const res = evaluate(CI, {
    stages: ["Installer", "Qualité", "Image"], agent: { pipeline: "docker:python:3.12-slim" },
    parallel: { "Qualité": ["Lint", "Tests"] }, steps: { Image: ["docker build", "docker login"] }, order: { Image: ["docker build", "docker login"] },
    env: { APP: "api" }, credentials: { GH_TOKEN: "ghcr" }, options: ["disableConcurrentBuilds"], timeout: 20,
    post: { pipeline: ["always", "failure"], Tests: ["always"] }, postSteps: { "Tests.always": ["junit"] }, when: { Image: "main" }, noWarnings: true,
    scenarios: [
      { event: { branch: "feature/x" }, run: ["Lint", "Tests"], skip: ["Image"], result: "SUCCESS" },
      { event: { branch: "main", fail: ["Tests"] }, fail: ["Tests"], skip: ["Image"], post: ["failure"], result: "FAILURE" }
    ]
  });
  assert.deepEqual(res.filter((r) => !r.ok), []);
  assert.equal(res[0].label, "Le Jenkinsfile est valide");
  const faux = evaluate(CI, { timeout: 10, stages: ["Installer", "Image"], scenarios: [{ event: { branch: "feature/x" }, run: ["Image"] }] });
  assert.deepEqual(faux.map((r) => r.ok), [true, false, false, false]);
  const casse = evaluate("pipeline {\n  stages { }\n}", { stages: [] });
  assert.equal(casse[0].ok, false);
  assert.match(casse[0].label, /2 erreurs/);
  assert.throws(() => evaluate(CI, { inconnu: 1 }), /critère de vérification inconnu/);
});

test("rendu : rapport, builds par défaut, coloration", () => {
  const html = reportHTML(CI, null, 0);
  assert.match(html, /Aucune erreur de structure/);
  assert.match(html, /branche main/);
  assert.match(html, /Résultat du build : <b>Réussi<\/b>/);
  assert.match(html, /Console du build/);
  assert.match(reportHTML("pipeline {\n  stages { }\n}", null), /MultipleCompilationErrorsException/);
  assert.equal(defaultEvents(parse("pipeline {\n  agent any\n  stages { stage('R') { when { buildingTag() } steps { sh 'a' } } }\n}").doc).length, 3);
  assert.match(highlight("stage('Build') { steps { sh \"make ${X}\" } }", "groovy"), /<span class="tk-pre">\$\{X\}<\/span>/);
});
