/* Services ajoutés à la CLI aws simulée (module F9) : coûts et budgets (budgets, ce), ressources qui coûtent sans
   servir (NAT Gateway, adresses IP Elastic : ec2 describe/delete/release), Lambda (zip, create-function,
   invoke, update-function-code) et CloudWatch Logs (logs tail). Chaque appel passe par l'évaluation IAM de
   cli.js. Les fonctions Python sont exécutées par lambda-py.js. Testé dans tests/unit/aws-f9.test.mjs. */
import { COMMANDS, EXTRA_CHECKS, SETUP_HOOKS } from "../shell/commands.js";
import { ACTIONS, MORE, CliErr, policiesOf } from "./cli.js";
import { evaluate as iamEval } from "./iam.js";
import { ACCOUNT_ID, REGION } from "./account.js";
import { runHandler, unzipText, pyJson } from "./lambda-py.js";

const err = (code, op, msg) => new CliErr("\nAn error occurred (" + code + ") when calling the " + op + " operation: " + msg);
const T0 = Date.UTC(2026, 11, 12, 14, 0, 0);
const iso = (n) => new Date(T0 + n * 60000).toISOString().replace(/\.\d+Z$/, "+00:00");
/** Tarifs horaires (USD, ca-central-1) des ressources qui coûtent même sans trafic. */
export const RATES = { nat: 0.05, ipv4: 0.005, eks: 0.10 };
const HOURS = 11 * 24; // depuis le début du mois de l'exercice
const FREE_TYPES = ["t3.micro", "t3.small", "t4g.micro", "t4g.small", "c7i-flex.large", "m7i-flex.large"];
const INSTANCE_RATE = { "t3.medium": 0.0464, "t3.large": 0.0928, "m5.large": 0.107, "c5.large": 0.094, "t2.micro": 0.0128 };

const LAMBDA_SERVICE = "lambda.amazonaws.com";
function x(acct) { if (!acct.extra) acct.extra = { budgets: {}, costs: [], code: {}, invocations: {}, logs: {}, seq: 0 }; return acct.extra; }
const live = (acct, type) => acct.list(type).filter((r) => !r.meta.deleted);
const natOfEip = (acct, alloc) => live(acct, "aws_nat_gateway").find((n) => n.attrs.allocation_id === alloc);
const tagsOut = (t) => (t && Object.keys(t).length ? { Tags: Object.entries(t).map(([Key, Value]) => ({ Key, Value })) } : {});

/* ------------------------------------------------------------------ coûts */
/** Coûts du mois par service : ceux de la mise en place, plus ce que les ressources présentes coûtent. */
export function monthCosts(acct) {
  const base = new Map(x(acct).costs.map(([k, v]) => [k, v]));
  const add = (k, v) => { if (v) base.set(k, (base.get(k) || 0) + v); };
  for (const n of live(acct, "aws_nat_gateway")) add("EC2 - Other", RATES.nat * HOURS + 6.4 * RATES.nat);
  for (const e of live(acct, "aws_eip")) if (!e.attrs.instance && !natOfEip(acct, e.id)) add("Amazon Virtual Private Cloud", RATES.ipv4 * HOURS);
  for (const i of acct.list("aws_instance")) if (i.attrs.instance_state === "running" && INSTANCE_RATE[i.attrs.instance_type]) add("Amazon Elastic Compute Cloud - Compute", INSTANCE_RATE[i.attrs.instance_type] * HOURS);
  return [...base.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
const usd = (v) => (Math.round(v * 1e10) / 1e10).toString();

/* ------------------------------------------------------------------ opérations */
const add = (key, action, fn) => { ACTIONS[key] = action; MORE[key] = fn; };

add("budgets create-budget", "budgets:ModifyBudget", (c) => {
  c.need("account-id", "budget"); c.authorize("budgets:ModifyBudget");
  if (c.o["account-id"] !== ACCOUNT_ID) throw err("AccessDeniedException", "CreateBudget", "User: " + c.prof.arn + " is not authorized to perform: budgets:ModifyBudget on resource: arn:aws:budgets::" + c.o["account-id"] + ":budget/*");
  let b, notes = [];
  try { b = JSON.parse(c.readArg("budget")); } catch { throw new CliErr("\nError parsing parameter '--budget': Invalid JSON: Expecting property name enclosed in double quotes\nJSON received: " + c.readArg("budget"), 252); }
  if (c.o["notifications-with-subscribers"] !== undefined) { try { notes = [].concat(JSON.parse(c.readArg("notifications-with-subscribers"))); } catch { throw new CliErr("\nError parsing parameter '--notifications-with-subscribers': Invalid JSON\nJSON received: " + c.readArg("notifications-with-subscribers"), 252); } }
  for (const k of ["BudgetName", "TimeUnit", "BudgetType"]) if (!b[k]) throw new CliErr("\nParameter validation failed:\nMissing required parameter in Budget: \"" + k + "\"", 252);
  const B = x(c.acct).budgets;
  if (B[b.BudgetName]) throw err("DuplicateRecordException", "CreateBudget", "Error creating budget: " + b.BudgetName + " - the budget already exists.");
  if (b.BudgetType === "COST" && !(b.BudgetLimit && b.BudgetLimit.Amount !== undefined)) throw err("InvalidParameterException", "CreateBudget", "Request was not valid: BudgetLimit must be specified for budgets of type COST");
  if (!["DAILY", "MONTHLY", "QUARTERLY", "ANNUALLY"].includes(b.TimeUnit)) throw err("InvalidParameterException", "CreateBudget", "Request was not valid: TimeUnit " + b.TimeUnit + " is not valid");
  for (const n of notes) {
    const N = n.Notification || {};
    if (!["ACTUAL", "FORECASTED"].includes(N.NotificationType)) throw new CliErr("\nParameter validation failed:\nValue \"" + N.NotificationType + "\" for parameter NotificationType is invalid. Valid values: ACTUAL, FORECASTED", 252);
    if (!["GREATER_THAN", "LESS_THAN", "EQUAL_TO"].includes(N.ComparisonOperator) || typeof N.Threshold !== "number") throw new CliErr("\nParameter validation failed:\nNotification requires ComparisonOperator (GREATER_THAN, LESS_THAN, EQUAL_TO) and a numeric Threshold", 252);
    for (const s of n.Subscribers || []) if (s.SubscriptionType === "EMAIL" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.Address || "")) throw err("InvalidParameterException", "CreateBudget", "Request was not valid: Invalid email address " + s.Address);
    if (!(n.Subscribers || []).length) throw err("InvalidParameterException", "CreateBudget", "Request was not valid: a notification needs at least one subscriber");
  }
  B[b.BudgetName] = { ...b, notifications: notes };
  return 0;
});
add("budgets describe-budgets", "budgets:ViewBudget", (c) => {
  c.need("account-id"); c.authorize("budgets:ViewBudget");
  const spend = monthCosts(c.acct).reduce((s, [, v]) => s + v, 0);
  return c.out({ Budgets: Object.values(x(c.acct).budgets).map((b) => { const { notifications, ...rest } = b; return { ...rest, CalculatedSpend: { ActualSpend: { Amount: spend.toFixed(2), Unit: "USD" }, ForecastedSpend: { Amount: (spend * 31 / 11).toFixed(2), Unit: "USD" } } }; }) });
});
add("budgets describe-notifications-for-budget", "budgets:ViewBudget", (c) => {
  c.need("account-id", "budget-name"); c.authorize("budgets:ViewBudget");
  const b = x(c.acct).budgets[c.o["budget-name"]];
  if (!b) throw err("NotFoundException", "DescribeNotificationsForBudget", "Unable to get budget: " + c.o["budget-name"] + " - the budget doesn't exist.");
  return c.out({ Notifications: b.notifications.map((n) => n.Notification) });
});
add("budgets delete-budget", "budgets:ModifyBudget", (c) => {
  c.need("account-id", "budget-name"); c.authorize("budgets:ModifyBudget");
  if (!x(c.acct).budgets[c.o["budget-name"]]) throw err("NotFoundException", "DeleteBudget", "Unable to delete budget: " + c.o["budget-name"] + " - the budget doesn't exist.");
  delete x(c.acct).budgets[c.o["budget-name"]]; return 0;
});
add("ce get-cost-and-usage", "ce:GetCostAndUsage", (c) => {
  c.need("time-period", "granularity", "metrics"); c.authorize("ce:GetCostAndUsage");
  const tp = Object.fromEntries(String(c.o["time-period"]).split(",").map((kv) => kv.split("=")));
  if (!tp.Start || !tp.End) throw new CliErr("\nError parsing parameter '--time-period': Expected: '=', received: ',' for input:\n" + c.o["time-period"], 252);
  if (tp.Start >= tp.End) throw err("ValidationException", "GetCostAndUsage", "Start date (" + tp.Start + ") is after or equal to end date (" + tp.End + ")");
  const metric = [].concat(c.o.metrics)[0];
  const g = c.o["group-by"] ? Object.fromEntries(String([].concat(c.o["group-by"])[0]).split(",").map((kv) => kv.split("="))) : null;
  const costs = monthCosts(c.acct);
  return c.out({ ...(g ? { GroupDefinitions: [{ Type: g.Type, Key: g.Key }] } : {}), ResultsByTime: [{ TimePeriod: { Start: tp.Start, End: tp.End }, Total: g ? {} : { [metric]: { Amount: usd(costs.reduce((s, [, v]) => s + v, 0)), Unit: "USD" } }, Groups: g ? costs.map(([k, v]) => ({ Keys: [k], Metrics: { [metric]: { Amount: usd(v), Unit: "USD" } } })) : [], Estimated: true }], DimensionValueAttributes: [] });
});

/* ----- NAT Gateway et adresses IP Elastic ----- */
add("ec2 describe-nat-gateways", "ec2:DescribeNatGateways", (c) => {
  c.authorize("ec2:DescribeNatGateways");
  const ids = c.o["nat-gateway-ids"] ? [].concat(c.o["nat-gateway-ids"]).flatMap((s) => String(s).split(/\s+/)) : null;
  return c.out({ NatGateways: c.acct.list("aws_nat_gateway").filter((n) => !ids || ids.includes(n.id)).map((n) => {
    const e = c.acct.byId(n.attrs.allocation_id);
    return { CreateTime: n.meta.created || "2026-12-01T19:42:11+00:00", NatGatewayAddresses: [{ AllocationId: n.attrs.allocation_id, PublicIp: e ? e.attrs.public_ip : n.attrs.public_ip, PrivateIp: n.attrs.private_ip, IsPrimary: true, Status: n.meta.deleted ? "disassociating" : "succeeded" }], NatGatewayId: n.id, State: n.meta.deleted ? "deleted" : "available", SubnetId: n.attrs.subnet_id, VpcId: (c.acct.byId(n.attrs.subnet_id) || { attrs: {} }).attrs.vpc_id, ConnectivityType: n.attrs.connectivity_type, ...tagsOut(n.attrs.tags) };
  }) });
});
add("ec2 delete-nat-gateway", "ec2:DeleteNatGateway", (c) => {
  c.need("nat-gateway-id"); c.authorize("ec2:DeleteNatGateway");
  const n = c.acct.get("aws_nat_gateway", c.o["nat-gateway-id"]);
  if (!n || n.meta.deleted) throw err("NatGatewayNotFound", "DeleteNatGateway", "The Nat Gateway " + c.o["nat-gateway-id"] + " was not found");
  n.meta.deleted = true; return c.out({ NatGatewayId: n.id });
});
add("ec2 describe-addresses", "ec2:DescribeAddresses", (c) => {
  c.authorize("ec2:DescribeAddresses");
  return c.out({ Addresses: live(c.acct, "aws_eip").map((e) => { const nat = natOfEip(c.acct, e.id); return { AllocationId: e.id, PublicIp: e.attrs.public_ip, Domain: "vpc", PublicIpv4Pool: "amazon", NetworkBorderGroup: REGION, ...(e.attrs.instance ? { InstanceId: e.attrs.instance, AssociationId: "eipassoc-0" + e.id.slice(-16) } : {}), ...(nat ? { AssociationId: "eipassoc-0" + e.id.slice(-16), NetworkInterfaceId: "eni-0" + nat.id.slice(-16) } : {}), ...tagsOut(e.attrs.tags) }; }) });
});
add("ec2 allocate-address", "ec2:AllocateAddress", (c) => {
  c.authorize("ec2:AllocateAddress");
  const e = c.acct.put("aws_eip", { domain: "vpc", tags: {} });
  return c.out({ AllocationId: e.id, PublicIpv4Pool: "amazon", NetworkBorderGroup: REGION, Domain: "vpc", PublicIp: e.attrs.public_ip });
});
add("ec2 release-address", "ec2:ReleaseAddress", (c) => {
  c.need("allocation-id"); c.authorize("ec2:ReleaseAddress");
  const e = c.acct.get("aws_eip", c.o["allocation-id"]);
  if (!e || e.meta.deleted) throw err("InvalidAllocationID.NotFound", "ReleaseAddress", "The allocation ID '" + c.o["allocation-id"] + "' does not exist");
  if (e.attrs.instance || natOfEip(c.acct, e.id)) throw err("InvalidIPAddress.InUse", "ReleaseAddress", "Address " + e.attrs.public_ip + " is in use.");
  e.meta.deleted = true; return 0;
});

/* ----- Lambda et CloudWatch Logs ----- */
const fnArn = (n) => "arn:aws:lambda:" + REGION + ":" + ACCOUNT_ID + ":function:" + n;
function fnConf(acct, f) {
  return { FunctionName: f.id, FunctionArn: fnArn(f.id), Runtime: f.attrs.runtime, Role: f.attrs.role, Handler: f.attrs.handler, CodeSize: (x(acct).code[f.id] || "").length, Description: "", Timeout: f.attrs.timeout, MemorySize: f.attrs.memory_size, LastModified: f.meta.modified, CodeSha256: "q1Mg0J1u9nF4cHk3cmRhUkF6dGQ2Vm9YbUk5YzF3PT0=", Version: "$LATEST", ...(f.attrs.environment && f.attrs.environment[0] ? { Environment: { Variables: f.attrs.environment[0].variables } } : {}), TracingConfig: { Mode: "PassThrough" }, State: "Active", LastUpdateStatus: "Successful", PackageType: "Zip", Architectures: ["x86_64"], EphemeralStorage: { Size: 512 }, LoggingConfig: { LogFormat: "Text", LogGroup: "/aws/lambda/" + f.id } };
}
const zipOf = (c, op) => {
  const v = c.o["zip-file"];
  if (!/^fileb:\/\//.test(v || "")) throw new CliErr(/^file:\/\//.test(v || "") ? "\nError parsing parameter '--zip-file': Unable to load paramfile " + v + ": the file is binary, use fileb:// instead" : "\nError parsing parameter '--zip-file': expected fileb://chemin/vers/archive.zip", 252);
  let z; try { z = c.sh.fs.read(c.sh.abs(v.slice(8)), c.sh.user); } catch { throw new CliErr("\nError parsing parameter '--zip-file': Unable to load paramfile " + v + ": [Errno 2] No such file or directory: '" + v.slice(8) + "'", 252); }
  if (!/^PK\u0003\u0004/.test(z)) throw err("InvalidParameterValueException", op, "Could not unzip uploaded file. Please check your file, then try to upload again.");
  return z;
};
const fnOf = (c, op) => { const n = String(c.o["function-name"] || "").split(":").pop(); const f = c.acct.get("aws_lambda_function", n); if (!f) throw err("ResourceNotFoundException", op, "Function not found: " + fnArn(n)); return f; };
add("lambda create-function", "lambda:CreateFunction", (c) => {
  c.need("function-name", "role", "zip-file"); c.authorize("lambda:CreateFunction", fnArn(c.o["function-name"]));
  const name = c.o["function-name"];
  if (c.acct.get("aws_lambda_function", name)) throw err("ResourceConflictException", "CreateFunction", "Function already exist: " + name);
  const runtime = c.o.runtime; const handler = c.o.handler;
  if (!runtime || !handler) throw err("InvalidParameterValueException", "CreateFunction", "Runtime and Handler are mandatory parameters for functions created with deployment packages.");
  if (/^python3\.[0-8]$/.test(runtime) || /^python2/.test(runtime)) throw err("InvalidParameterValueException", "CreateFunction", "The runtime parameter of " + runtime + " is no longer supported for creating or updating AWS Lambda functions. We recommend you use a supported runtime while creating or updating functions.");
  if (!/^python3\.(9|1[0-3])$/.test(runtime)) throw err("InvalidParameterValueException", "CreateFunction", "Boucle : seuls les environnements python3.9 à python3.13 sont simulés (" + runtime + ").");
  const isLambdaService = (p) => p === LAMBDA_SERVICE;
  const rn = (/^arn:aws:iam::(\d{12}):role\/(.+)$/.exec(c.o.role) || []);
  const role = rn[2] && rn[1] === ACCOUNT_ID ? c.acct.get("aws_iam_role", rn[2]) : null;
  let trusts = false; try { trusts = role && [].concat(JSON.parse(role.attrs.assume_role_policy).Statement || []).some((s) => s.Effect === "Allow" && [].concat((s.Principal || {}).Service || []).some(isLambdaService)); } catch { trusts = false; }
  if (!trusts) throw err("InvalidParameterValueException", "CreateFunction", "The role defined for the function cannot be assumed by Lambda.");
  const zip = zipOf(c, "CreateFunction");
  let env = null;
  if (c.o.environment) { const m = /^Variables=\{(.*)\}$/.exec(c.o.environment); env = m ? Object.fromEntries(m[1].split(",").filter(Boolean).map((kv) => kv.split("="))) : (() => { try { return JSON.parse(c.readArg("environment")).Variables; } catch { return null; } })(); }
  const f = c.acct.put("aws_lambda_function", { function_name: name, role: c.o.role, handler, runtime, memory_size: +(c.o["memory-size"] || 128), timeout: +(c.o.timeout || 3), ...(env ? { environment: [{ variables: env }] } : {}), tags: {} });
  f.meta.modified = iso(++x(c.acct).seq).replace("+00:00", ".000+0000");
  x(c.acct).code[name] = zip;
  return c.out({ ...fnConf(c.acct, f), State: "Pending", StateReason: "The function is being created.", StateReasonCode: "Creating", LastUpdateStatus: undefined });
});
add("lambda update-function-code", "lambda:UpdateFunctionCode", (c) => {
  c.need("function-name", "zip-file"); const f = fnOf(c, "UpdateFunctionCode"); c.authorize("lambda:UpdateFunctionCode", fnArn(f.id));
  x(c.acct).code[f.id] = zipOf(c, "UpdateFunctionCode"); f.meta.modified = iso(++x(c.acct).seq).replace("+00:00", ".000+0000");
  return c.out({ ...fnConf(c.acct, f), LastUpdateStatus: "InProgress" });
});
add("lambda get-function", "lambda:GetFunction", (c) => { c.need("function-name"); const f = fnOf(c, "GetFunction"); c.authorize("lambda:GetFunction", fnArn(f.id)); return c.out({ Configuration: fnConf(c.acct, f), Code: { RepositoryType: "S3", Location: "https://awslambda-" + REGION + "-tasks.s3." + REGION + ".amazonaws.com/snapshots/" + ACCOUNT_ID + "/" + f.id } }); });
add("lambda list-functions", "lambda:ListFunctions", (c) => { c.authorize("lambda:ListFunctions"); return c.out({ Functions: c.acct.list("aws_lambda_function").map((f) => fnConf(c.acct, f)) }); });
add("lambda delete-function", "lambda:DeleteFunction", (c) => { c.need("function-name"); const f = fnOf(c, "DeleteFunction"); c.authorize("lambda:DeleteFunction", fnArn(f.id)); c.acct.remove("aws_lambda_function", f.id); delete x(c.acct).code[f.id]; return 0; });
add("lambda invoke", "lambda:InvokeFunction", (c) => {
  // Le fichier de sortie est positionnel : la lecture des options l'a rangé avec la valeur de l'option précédente.
  let outFile = c.o._[0];
  if (!outFile) for (const k of ["payload", "cli-binary-format", "function-name", "log-type", "invocation-type", "qualifier"]) if (Array.isArray(c.o[k])) { outFile = c.o[k].pop(); if (c.o[k].length === 1) c.o[k] = c.o[k][0]; break; }
  c.need("function-name"); const f = fnOf(c, "Invoke"); c.authorize("lambda:InvokeFunction", fnArn(f.id));
  if (!outFile) throw new CliErr("\nusage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n\naws: error: the following arguments are required: outfile", 252);
  let event = {};
  if (c.o.payload !== undefined) {
    let raw = String(c.readArg("payload"));
    if (c.o["cli-binary-format"] !== "raw-in-base64-out") {
      // AWS CLI v2 attend du base64 par défaut : un JSON brut échoue, c'est le piège classique.
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.replace(/\s/g, ""))) throw new CliErr("\nInvalid base64: \"" + raw + "\"", 255);
      try { raw = atob(raw.replace(/\s/g, "")); } catch { throw new CliErr("\nInvalid base64: \"" + raw + "\"", 255); }
    }
    try { event = JSON.parse(raw || "{}"); } catch { throw err("InvalidRequestContentException", "Invoke", "Could not parse request body into json: Could not parse payload into json: Unexpected character ('" + (raw.trim()[0] || "?") + "' (code " + (raw.trim().charCodeAt(0) || 0) + ")): expected a valid value (JSON String, Number, Array, Object or token 'null', 'true' or 'false')"); }
  }
  const X = x(c.acct); X.seq++;
  const env = { AWS_LAMBDA_FUNCTION_NAME: f.id, AWS_REGION: REGION, ...((f.attrs.environment && f.attrs.environment[0] && f.attrs.environment[0].variables) || {}) };
  const files = unzipText(X.code[f.id]);
  const r = runHandler(files, f.attrs.handler, event, env);
  const id = ["c6af9ac6", "7b61", "11e6", "9a41", "93e8" + String(X.seq).padStart(8, "0")].join("-");
  (X.invocations[f.id] = X.invocations[f.id] || []).push({ id, event, result: r });
  // Journaux : seulement si le rôle d'exécution a le droit d'écrire dans CloudWatch Logs.
  const role = c.acct.get("aws_iam_role", f.attrs.role.split("/").pop());
  const canLog = role && iamEval(policiesOf(c.acct, { name: role.id, isRole: true, arn: role.attrs.arn, policies: [] }), "logs:PutLogEvents", "arn:aws:logs:" + REGION + ":" + ACCOUNT_ID + ":log-group:/aws/lambda/" + f.id + ":*", {}).decision === "allowed";
  if (canLog) {
    const g = "/aws/lambda/" + f.id; const L = X.logs[g] = X.logs[g] || [];
    if (!L.length) L.push("INIT_START Runtime Version: " + f.attrs.runtime + ".v38\tRuntime Version ARN: arn:aws:lambda:" + REGION + "::runtime:8f2c1e0b6a");
    L.push("START RequestId: " + id + " Version: $LATEST", ...r.prints, ...(r.error ? ["[ERROR] " + r.error.errorType + ": " + r.error.errorMessage, "Traceback (most recent call last):", ...(r.error.stackTrace || []).map((s) => s.replace(/\n$/, ""))] : []), "END RequestId: " + id, "REPORT RequestId: " + id + "\tDuration: 2.41 ms\tBilled Duration: 3 ms\tMemory Size: " + f.attrs.memory_size + " MB\tMax Memory Used: 38 MB");
  }
  c.sh.fs.write(c.sh.abs(outFile), r.error ? pyJson(r.error) : pyJson(r.value), c.sh.user);
  return c.out({ StatusCode: 200, ...(r.error ? { FunctionError: "Unhandled" } : {}), ExecutedVersion: "$LATEST" });
});
add("logs describe-log-groups", "logs:DescribeLogGroups", (c) => { c.authorize("logs:DescribeLogGroups"); return c.out({ logGroups: Object.keys(x(c.acct).logs).map((n) => ({ logGroupName: n, creationTime: T0, metricFilterCount: 0, arn: "arn:aws:logs:" + REGION + ":" + ACCOUNT_ID + ":log-group:" + n + ":*", storedBytes: 0, logGroupClass: "STANDARD" })) }); });
add("logs tail", "logs:FilterLogEvents", (c) => {
  c.authorize("logs:FilterLogEvents");
  const g = c.o._[0];
  if (!g) throw new CliErr("\naws: error: the following arguments are required: group_name", 252);
  const L = x(c.acct).logs[g];
  if (!L) throw err("ResourceNotFoundException", "FilterLogEvents", "The specified log group does not exist.");
  c.io.out(L.map((l, i) => new Date(T0 + i * 1000).toISOString().replace("Z", "000+00:00") + " 2026/12/12/[$LATEST]5c1f2b7d3e4a4f0e9b8c7d6e5f4a3b2c " + l).join("\n") + "\n"); return 0;
});

/* ------------------------------------------------------------------ zip / unzip */
COMMANDS.zip = (sh, args, io) => {
  const rec = args.includes("-r"); const quiet = args.some((a) => /^-[a-z]*q/.test(a)); const pos = args.filter((a) => !a.startsWith("-"));
  const [out, ...ins] = pos;
  if (!out || !ins.length) { io.err("zip error: Nothing to do! (" + (out || "") + ")\n"); return 12; }
  const target = sh.abs(out.endsWith(".zip") ? out : out + ".zip"); const files = {};
  let prev = {}; try { prev = unzipText(sh.fs.read(target, sh.user)); } catch { prev = {}; }
  for (const i of ins) {
    const p = sh.abs(i); let s; try { s = sh.fs.stat(p, sh.user); } catch { io.err("\tzip warning: name not matched: " + i + "\n"); continue; }
    const rel = i.replace(/^\.\//, "").replace(/\/$/, "");
    if (s.t === "d") {
      if (!rec) { files[rel + "/"] = ""; continue; }
      const walk = (d, r) => { for (const ch of Object.keys(sh.fs.stat(d, sh.user).children || {}).sort()) { const pp = d + "/" + ch; if (sh.fs.stat(pp, sh.user).t === "d") walk(pp, r + ch + "/"); else files[r + ch] = sh.fs.read(pp, sh.user); } };
      walk(p, rel === "." ? "" : rel + "/");
    } else files[rel] = sh.fs.read(p, sh.user);
  }
  if (!Object.keys(files).length) { io.err("\nzip error: Nothing to do! (" + out + ")\n"); return 12; }
  sh.fs.write(target, "PK\u0003\u0004" + JSON.stringify({ ...prev, ...files }), sh.user);
  if (!quiet) for (const f of Object.keys(files)) io.out("  " + (f in prev ? "updating" : "adding") + ": " + f + " (deflated 41%)\n");
  return 0;
};
COMMANDS.unzip = (sh, args, io) => {
  const z = args.filter((a) => !a.startsWith("-"))[0];
  if (!z) { io.err("UnZip 6.00 of 20 April 2009.\nUsage: unzip [-l] file[.zip]\n"); return 10; }
  let files; try { files = unzipText(sh.fs.read(sh.abs(z), sh.user)); } catch { io.err("unzip:  cannot find or open " + z + ", " + z + ".zip or " + z + ".ZIP.\n"); return 9; }
  if (args.includes("-l")) { const tot = Object.values(files).reduce((s, t) => s + t.length, 0); io.out("Archive:  " + z + "\n  Length      Date    Time    Name\n---------  ---------- -----   ----\n" + Object.entries(files).map(([n, t]) => String(t.length).padStart(9) + "  2026-12-12 14:00   " + n).join("\n") + "\n---------                     -------\n" + String(tot).padStart(9) + "                     " + Object.keys(files).length + " file" + (Object.keys(files).length > 1 ? "s" : "") + "\n"); return 0; }
  io.out("Archive:  " + z + "\n");
  for (const [n, t] of Object.entries(files)) { const p = sh.abs(n); if (n.endsWith("/")) { sh.fs.mkdir(p, sh.user, { parents: true }); continue; } const d = p.slice(0, p.lastIndexOf("/")); if (!sh.fs.exists(d)) sh.fs.mkdir(d, sh.user, { parents: true }); sh.fs.write(p, t, sh.user); io.out("  inflating: " + n + "\n"); }
  return 0;
};

/* ------------------------------------------------------------------ mise en place
   setup.aws.costs : [[service, montant]] du mois ; setup.aws.forgotten : { nat, idleEip } (restes d'un tutoriel) ;
   setup.aws.lambdaRole : nom d'un rôle d'exécution Lambda déjà créé (avec AWSLambdaBasicExecutionRole). */
SETUP_HOOKS.push((sh, setup) => {
  const s = setup.aws; if (!s || !sh.aws) return;
  const acct = sh.aws; const X = x(acct);
  if (s.costs) X.costs = s.costs.map((c) => [...c]);
  const f = s.forgotten || {};
  if (f.nat) {
    const sub = acct.list("aws_subnet").find((r) => r.meta.isDefault);
    const e = acct.put("aws_eip", { domain: "vpc", tags: { Name: "tuto-vpc-nat-ip" } }, { console: true });
    const n = acct.put("aws_nat_gateway", { subnet_id: sub.id, allocation_id: e.id, connectivity_type: "public", tags: { Name: "tuto-vpc-nat" } }, { console: true });
    n.meta.created = "2026-12-01T19:42:11+00:00";
  }
  if (f.idleEip) acct.put("aws_eip", { domain: "vpc", tags: { Name: "ancien-bastion" } }, { console: true });
  if (s.lambdaRole) {
    const doc = JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" }] });
    acct.put("aws_iam_role", { name: s.lambdaRole, assume_role_policy: doc, tags: {} }, { console: true });
    acct.put("aws_iam_role_policy_attachment", { role: s.lambdaRole, policy_arn: "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole" }, { console: true });
  }
});

/* ------------------------------------------------------------------ critères
   { budgets: { nom: { limit, monthly, emails, actual, forecast } }, waste: { nat: 0, idleEips: 0 }, lambda: { nom: {
   runtime, handler, ok: "texte attendu dans la réponse", logs } } } */
EXTRA_CHECKS.awsCosts = (sh, v, push) => {
  const acct = sh.aws; const X = x(acct);
  for (const [n, spec] of Object.entries(v.budgets || {})) {
    const b = X.budgets[n]; push(!!b, "Le budget « " + n + " » existe"); if (!b) continue;
    if (spec.limit !== undefined) push(+((b.BudgetLimit || {}).Amount) === spec.limit && (b.BudgetLimit || {}).Unit === "USD", "Sa limite est de " + spec.limit + " USD");
    if (spec.monthly) push(b.TimeUnit === "MONTHLY" && b.BudgetType === "COST", "C'est un budget de coûts mensuel");
    for (const e of spec.emails || []) push(b.notifications.some((x2) => (x2.Subscribers || []).some((s) => s.SubscriptionType === "EMAIL" && s.Address === e)), "Les alertes partent par e-mail à " + e);
    for (const t of [].concat(spec.actual || [])) push(b.notifications.some((x2) => (x2.Notification || {}).NotificationType === "ACTUAL" && x2.Notification.ComparisonOperator === "GREATER_THAN" && x2.Notification.Threshold === t), "Une alerte quand la dépense réelle dépasse " + t + " %");
    if (spec.forecast !== undefined) push(b.notifications.some((x2) => (x2.Notification || {}).NotificationType === "FORECASTED" && x2.Notification.Threshold === spec.forecast), "Une alerte quand la dépense prévue dépasse " + spec.forecast + " %");
  }
  const w = v.waste || {};
  if (w.nat !== undefined) push(live(acct, "aws_nat_gateway").length === w.nat, w.nat ? "Il reste " + w.nat + " NAT Gateway" : "Plus aucune NAT Gateway ne tourne");
  if (w.idleEips !== undefined) { const idle = live(acct, "aws_eip").filter((e) => !e.attrs.instance && !natOfEip(acct, e.id)); push(idle.length === w.idleEips, w.idleEips ? "Il reste " + w.idleEips + " adresse IP Elastic inutilisée" : "Plus aucune adresse IP Elastic inutilisée (facturée à l'heure)"); }
  if (w.keepInstances) for (const name of w.keepInstances) push(acct.list("aws_instance").some((i) => (i.attrs.tags || {}).Name === name && i.attrs.instance_state === "running"), "L'instance « " + name + " » tourne toujours (on ne casse pas la production)");
};
EXTRA_CHECKS.lambda = (sh, v, push) => {
  const acct = sh.aws; const X = x(acct);
  for (const [n, spec] of Object.entries(v)) {
    const f = acct.get("aws_lambda_function", n); push(!!f, "La fonction Lambda " + n + " existe"); if (!f) continue;
    if (spec.runtime) push(f.attrs.runtime === spec.runtime, "Elle tourne sous " + spec.runtime);
    if (spec.handler) push(f.attrs.handler === spec.handler, "Son point d'entrée est " + spec.handler);
    if (spec.ok !== undefined) { const inv = X.invocations[n] || []; const good = inv.filter((i) => !i.result.error); push(good.some((i) => pyJson(i.result.value).includes(spec.ok)), good.length ? "Une invocation a répondu avec « " + spec.ok + " »" : inv.length ? "Une invocation réussit (la dernière a échoué : " + inv[inv.length - 1].result.error.errorType + ")" : "La fonction a été invoquée"); }
    if (spec.logs) push(!!X.logs["/aws/lambda/" + n], "Ses journaux arrivent dans CloudWatch Logs (/aws/lambda/" + n + ")");
  }
};
