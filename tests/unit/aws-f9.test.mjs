/* Module AWS (F9) : coûts et budgets, NAT Gateway et adresses IP inutilisées, Lambda (zip, création, invocation,
   journaux) et le sous-ensemble de Python qui exécute les fonctions. */
import test from "node:test";
import assert from "node:assert/strict";
import { createShell, evaluate } from "../../public/assets/js/lib/shell/shell.js";
import { runHandler } from "../../public/assets/js/lib/aws/lambda-py.js";
import { awsSetup } from "../../public/content/courses/aws/fondations.js";

const ok = (sh, checks) => evaluate(sh, checks).every((x) => x.ok);
const APP = 'import json\nimport os\n\ndef handler(event, context):\n    nom = event.get("nom", "monde")\n    print(f"Requête pour {nom}")\n    if not nom.strip():\n        return {"statusCode": 400, "body": json.dumps({"erreur": "nom vide"})}\n    return {\n        "statusCode": 200,\n        "body": json.dumps({"message": f"Bonjour {nom} !", "region": os.environ["AWS_REGION"]}),\n    }\n';
const BUDGET = '{"BudgetName":"plafond-5","BudgetLimit":{"Amount":"5","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}';
const ALERTES = '[{"Notification":{"NotificationType":"ACTUAL","ComparisonOperator":"GREATER_THAN","Threshold":80,"ThresholdType":"PERCENTAGE"},"Subscribers":[{"SubscriptionType":"EMAIL","Address":"eleve@example.com"}]}]';
const CE = "aws ce get-cost-and-usage --time-period Start=2026-12-01,End=2026-12-12 --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE --query 'ResultsByTime[0].Groups[].[Keys[0],Metrics.UnblendedCost.Amount]' --output text";

test("Python de Lambda : expressions, f-strings, erreurs au format de Lambda", () => {
  const r = runHandler({ "app.py": APP }, "app.handler", { nom: "Demba" });
  assert.deepEqual(r.value, { statusCode: 200, body: '{"message": "Bonjour Demba !", "region": "ca-central-1"}' });
  assert.deepEqual(r.prints, ["Requête pour Demba"]);
  assert.equal(runHandler({ "app.py": APP }, "app.handler", { nom: " " }).value.statusCode, 400);
  const e = runHandler({ "app.py": APP }, "app.handler", { nom: 3 }).error;
  assert.equal(e.errorType, "AttributeError"); assert.match(e.stackTrace[0], /line 7, in handler/);
  assert.equal(runHandler({ "app.py": 'def handler(event, context):\n    return event["id"]\n' }, "app.handler", {}).error.errorType, "KeyError");
  assert.equal(runHandler({ "main.py": APP }, "app.handler", {}).error.errorType, "Runtime.ImportModuleError");
  assert.equal(runHandler({ "app.py": APP }, "app.lambda_handler", {}).error.errorType, "Runtime.HandlerNotFound");
  assert.equal(runHandler({ "app.py": "def handler(event, context)\n    return 1\n" }, "app.handler", {}).error.errorType, "Runtime.UserCodeSyntaxError");
  const calc = runHandler({ "app.py": 'def taxe(m):\n    return round(m * 0.14975, 2)\n\ndef handler(event, context):\n    total = 0\n    for l in event["lignes"]:\n        total += l["prix"] * l.get("qte", 1)\n    return {"total": total, "taxes": taxe(total), "articles": len(event["lignes"])}\n' }, "app.handler", { lignes: [{ prix: 10 }, { prix: 5, qte: 3 }] });
  assert.deepEqual(calc.value, { total: 25, taxes: 3.74, articles: 2 });
});

test("coûts : Cost Explorer, NAT Gateway et adresse IP oubliées, nettoyage", () => {
  const sh = createShell(awsSetup({ costs: [["Amazon Simple Storage Service", 0.0213]], forgotten: { nat: true, idleEip: true } }));
  let r = sh.run(CE);
  assert.match(r.out, /EC2 - Other\t13\.52/); assert.match(r.out, /Amazon Virtual Private Cloud\t1\.32/);
  const alloc = sh.run("aws ec2 describe-nat-gateways --query 'NatGateways[0].NatGatewayAddresses[0].AllocationId' --output text").out.trim();
  r = sh.run("aws ec2 release-address --allocation-id " + alloc);
  assert.equal(r.code, 254); assert.match(r.err, /InvalidIPAddress\.InUse/);
  assert.ok(!ok(sh, { awsCosts: { waste: { nat: 0, idleEips: 0 } } }));
  sh.run("aws ec2 delete-nat-gateway --nat-gateway-id $(aws ec2 describe-nat-gateways --query 'NatGateways[0].NatGatewayId' --output text)");
  r = sh.run("aws ec2 describe-nat-gateways --query 'NatGateways[].State' --output text"); assert.equal(r.out, "deleted\n");
  sh.run("for a in $(aws ec2 describe-addresses --query 'Addresses[?AssociationId==null].AllocationId' --output text); do aws ec2 release-address --allocation-id $a; done");
  assert.ok(ok(sh, { awsCosts: { waste: { nat: 0, idleEips: 0 } } }));
  r = sh.run(CE); assert.equal(r.out, "Amazon Simple Storage Service\t0.0213\n");
});

test("budgets : création, validation, alertes, compte d'un autre", () => {
  const sh = createShell(awsSetup({}, { files: { "budget.json": BUDGET, "alertes.json": ALERTES, "faux.json": ALERTES.replace("eleve@example.com", "eleve") } }));
  let r = sh.run("aws budgets create-budget --account-id 999999999999 --budget file://budget.json"); assert.match(r.err, /AccessDeniedException/);
  r = sh.run("aws budgets create-budget --account-id 123456789012 --budget file://budget.json --notifications-with-subscribers file://faux.json"); assert.match(r.err, /Invalid email address/);
  r = sh.run("aws budgets create-budget --account-id 123456789012 --budget file://budget.json --notifications-with-subscribers file://alertes.json"); assert.equal(r.code, 0, r.err);
  r = sh.run("aws budgets create-budget --account-id 123456789012 --budget file://budget.json"); assert.match(r.err, /DuplicateRecordException/);
  r = sh.run("aws budgets describe-budgets --account-id 123456789012 --query 'Budgets[].[BudgetName,BudgetLimit.Amount]' --output text"); assert.equal(r.out, "plafond-5\t5\n");
  assert.ok(ok(sh, { awsCosts: { budgets: { "plafond-5": { limit: 5, monthly: true, emails: ["eleve@example.com"], actual: 80 } } } }));
});

test("Lambda : zip, rôle d'exécution, invocation, piège du base64, journaux", () => {
  const sh = createShell(awsSetup({ lambdaRole: "lambda-bonjour" }, { files: { "fn/app.py": APP, "confiance.json": '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' } }));
  let r = sh.run("cd fn && zip function.zip app.py"); assert.match(r.out, /adding: app\.py/);
  r = sh.run("unzip -l function.zip"); assert.match(r.out, /app\.py\n/);
  sh.run("aws iam create-role --role-name role-ec2 --assume-role-policy-document file://../confiance.json");
  r = sh.run("aws lambda create-function --function-name bonjour --runtime python3.12 --role arn:aws:iam::123456789012:role/role-ec2 --handler app.handler --zip-file fileb://function.zip");
  assert.match(r.err, /cannot be assumed by Lambda/);
  r = sh.run("aws lambda create-function --function-name bonjour --runtime python3.8 --role arn:aws:iam::123456789012:role/lambda-bonjour --handler app.handler --zip-file fileb://function.zip"); assert.match(r.err, /no longer supported/);
  r = sh.run("aws lambda create-function --function-name bonjour --runtime python3.12 --role arn:aws:iam::123456789012:role/lambda-bonjour --handler app.handler --zip-file file://function.zip"); assert.match(r.err, /fileb:\/\//);
  r = sh.run("aws lambda create-function --function-name bonjour --runtime python3.12 --role arn:aws:iam::123456789012:role/lambda-bonjour --handler app.handler --zip-file fileb://function.zip --query FunctionArn --output text");
  assert.equal(r.out, "arn:aws:lambda:ca-central-1:123456789012:function:bonjour\n");
  r = sh.run("aws lambda invoke --function-name bonjour --payload '{\"nom\": \"Demba\"}' out.json"); assert.match(r.err, /Invalid base64/);
  r = sh.run("aws lambda invoke --function-name bonjour --cli-binary-format raw-in-base64-out --payload '{\"nom\": \"Demba\"}' out.json"); assert.match(r.out, /"StatusCode": 200/);
  assert.match(sh.fs.read("/home/eleve/fn/out.json", "eleve"), /Bonjour Demba/);
  r = sh.run("aws logs tail /aws/lambda/bonjour"); assert.match(r.out, /Requête pour Demba/); assert.match(r.out, /REPORT RequestId/);
  assert.ok(ok(sh, { lambda: { bonjour: { runtime: "python3.12", handler: "app.handler", ok: "Bonjour Demba", logs: true } } }));
});
