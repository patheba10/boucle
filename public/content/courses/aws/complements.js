/* Cours AWS — compléments du module F9 : à quoi sert AWS, Lambda en pratique, EKS (optionnel et payant),
   budgets et alertes, ressources oubliées qui coûtent, pièges, mini-projet. Terminal relié au compte simulé
   (lib/aws/cli.js et lib/aws/extra.js). */
import { R } from "../linux/tag.js";
import { awsSetup } from "./fondations.js";

const ACCT = "123456789012";
const ROLE = "arn:aws:iam::" + ACCT + ":role/lambda-boutique-exec";
const PRIX = `import json

TPS = 0.05      # taxe fédérale
TVQ = 0.09975   # taxe du Québec


def handler(event, context):
    """Calcule le total d'une commande, taxes du Québec comprises."""
    total = 0
    for ligne in event["lignes"]:
        total += ligne["prix"] * ligne.get("qte", 1)
    taxes = round(total * (TPS + TVQ), 2)
    print(f"Commande de {len(event['lignes'])} lignes : {total} $ HT")
    return {
        "statusCode": 200,
        "body": json.dumps({"total_ht": total, "taxes": taxes, "total_ttc": round(total + taxes, 2)}),
    }
`;
const COMMANDE = '{"lignes": [{"prix": 24.5, "qte": 2}, {"prix": 12}]}\n';
const BUDGET = '{\n  "BudgetName": "plafond-mensuel",\n  "BudgetLimit": { "Amount": "5", "Unit": "USD" },\n  "TimeUnit": "MONTHLY",\n  "BudgetType": "COST"\n}\n';
const ALERTE = (type, seuil) => '  {\n    "Notification": {\n      "NotificationType": "' + type + '",\n      "ComparisonOperator": "GREATER_THAN",\n      "Threshold": ' + seuil + ',\n      "ThresholdType": "PERCENTAGE"\n    },\n    "Subscribers": [{ "SubscriptionType": "EMAIL", "Address": "eleve@example.com" }]\n  }';
const ALERTES_DEBUT = "[\n" + ALERTE("ACTUAL", 80) + "\n]\n";
const ALERTES = "[\n" + ALERTE("ACTUAL", 50) + ",\n" + ALERTE("ACTUAL", 100) + ",\n" + ALERTE("FORECASTED", 100) + "\n]\n";
const CE = "aws ce get-cost-and-usage --time-period Start=2026-12-01,End=2026-12-12 --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE --query 'ResultsByTime[0].Groups[].[Keys[0],Metrics.UnblendedCost.Amount]' --output table";
const COUTS = [["Amazon Simple Storage Service", 0.0213], ["Amazon Elastic Compute Cloud - Compute", 0], ["AWS Key Management Service", 0], ["Amazon Route 53", 0.5]];
const WEB = { type: "aws_instance", args: { ami: "ami-0c9b7f4e5d3a21f80", instance_type: "t3.micro", tags: { Name: "web-prod", Env: "prod", Equipe: "boutique" } } };

export const debut = [
  {
    id: "aws-00", section: "Les fondations", title: "À quoi sert AWS ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> Faire tourner une application, c'est des serveurs, du stockage, un réseau, des sauvegardes, de la place dans un centre de données, et des gens pour remplacer un disque à 3 h du matin. Acheter ce matériel coûte cher, prend des semaines, et il faut le dimensionner pour le pic de Noël même s'il dort le reste de l'année.</p>
<p><strong>Ce que fait AWS.</strong> Amazon Web Services loue cette infrastructure <strong>à la demande</strong>, facturée à l'usage (à la seconde pour une machine, au Go pour le stockage) et pilotée par API :</p>
<ul><li>des machines virtuelles (EC2), des conteneurs (ECS, EKS), des fonctions (Lambda) ;</li>
<li>du stockage d'objets (S3), des disques (EBS), des bases gérées (RDS, DynamoDB) ;</li>
<li>un réseau privé (VPC), des équilibreurs de charge, un DNS (Route 53) ;</li>
<li>des identités et des droits fins (IAM), des journaux et des métriques (CloudWatch), le suivi des coûts (Budgets, Cost Explorer).</li></ul>
<p>Tout se crée en minutes, dans plus de trente régions du monde (dont @@ca-central-1@@ à Montréal), et se détruit aussi vite.</p>
<p><strong>Sa place dans la chaîne :</strong> le code est construit en image par la CI ; l'infrastructure (réseau, cluster, base) est décrite en Terraform ; le déploiement (Argo CD sur EKS, ou ECS) fait tourner l'application ; la surveillance passe par CloudWatch ou Prometheus et Grafana. Pour un profil DevOps ou cloud, AWS est l'environnement le plus souvent demandé dans les offres d'emploi.</p>
<p><strong>Et les autres ?</strong> Microsoft Azure et Google Cloud offrent les mêmes briques sous d'autres noms (machines virtuelles, AKS et GKE, Blob Storage et Cloud Storage) ; des hébergeurs comme OVHcloud ou Scaleway proposent une offre plus simple. Les notions apprises ici (identités, réseau privé, stockage d'objets, coûts) se transposent.</p>
<p><strong>Le compte et l'argent.</strong> Depuis le 15 juillet 2025, un nouveau compte choisit entre un plan gratuit (des crédits à l'inscription, pour six mois au plus, puis le compte se ferme s'il n'est pas converti) et un plan payant. Même avec des crédits, certaines ressources coûtent dès qu'elles existent : ce module apprend à poser un budget avec alertes et à repérer ce qui coûte. Détails à jour : <a href="#installer-devops">guide des outils DevOps</a>.</p>
<p>Dans ce cours, le terminal a la CLI @@aws@@ branchée sur un compte simulé (123456789012, région @@ca-central-1@@) : rien n'est facturé, et chaque leçon propose aussi le même travail sur un vrai compte.</p>`,
    quiz: [
      { q: "Pourquoi louer à la demande plutôt qu'acheter des serveurs pour une boutique en ligne ?", options: ["C'est toujours moins cher", "On paie à l'usage et on ajuste la capacité au besoin (pic de Noël compris), sans attendre ni gérer le matériel", "AWS est plus rapide que tout serveur", "On n'a plus rien à sécuriser"], answer: 1, explain: "L'élasticité et l'absence de matériel à gérer ; la sécurité de ce qu'on y met reste à notre charge." },
      { q: "Un compte au plan gratuit peut-il coûter de l'argent ?", options: ["Jamais", "Oui, s'il passe au plan payant ou si des ressources facturées dépassent les crédits : d'où les budgets et alertes dès le premier jour", "Seulement en dehors du Canada", "Seulement pour Lambda"], answer: 1, explain: "Les crédits s'épuisent ; une NAT Gateway ou un cluster EKS oubliés les consomment vite." }
    ]
  }
];

export const calcul = [
  {
    id: "aws-13", section: "Réseau et calcul", title: "Lambda en pratique", xp: 110,
    theory: R`<p>Une fonction <strong>Lambda</strong> est du code qu'AWS exécute à la demande : pas de serveur à gérer, une facture au nombre d'appels et à la durée (un million d'appels par mois restent gratuits, en permanence). Elle sert aux tâches courtes déclenchées par un événement : une requête HTTP, un fichier déposé dans S3, un message dans une file, une planification.</p>
<p>Le code Python reçoit l'événement et un contexte, et renvoie une réponse :</p>
~~~py norun
import json

def handler(event, context):
    nom = event.get("nom", "monde")
    print(f"Requête pour {nom}")          # va dans CloudWatch Logs
    return {"statusCode": 200, "body": json.dumps({"message": f"Bonjour {nom} !"})}
~~~
<p>Le cycle complet avec la CLI :</p>
~~~bash
zip function.zip app.py                                   # le paquet de déploiement
aws lambda create-function --function-name bonjour --runtime python3.12 \
  --handler app.handler --zip-file fileb://function.zip \
  --role arn:aws:iam::123456789012:role/lambda-boutique-exec
aws lambda invoke --function-name bonjour --cli-binary-format raw-in-base64-out \
  --payload '{"nom": "Demba"}' reponse.json && cat reponse.json
aws logs tail /aws/lambda/bonjour                          # ce que print a écrit
aws lambda update-function-code --function-name bonjour --zip-file fileb://function.zip
~~~
<ul><li>@@--handler app.handler@@ : le fichier @@app.py@@, la fonction @@handler@@ ;</li>
<li>le <strong>rôle d'exécution</strong> est le rôle IAM que prend la fonction : il doit faire confiance à @@lambda.amazonaws.com@@ et avoir au minimum @@AWSLambdaBasicExecutionRole@@ (sinon, aucun journal) ;</li>
<li>@@fileb://@@ (binaire) pour l'archive, @@file://@@ pour du texte ;</li>
<li>la CLI v2 attend un @@--payload@@ en base64 : sans @@--cli-binary-format raw-in-base64-out@@, un JSON brut donne « Invalid base64 » ;</li>
<li>une exception Python ne fait pas échouer la commande : @@StatusCode@@ vaut 200 et @@FunctionError@@ vaut « Unhandled ». Il faut lire @@reponse.json@@ et les journaux.</li></ul>
<p>En pratique, on déploie avec Terraform, AWS SAM ou le CDK, et on expose la fonction par une <em>Function URL</em> ou API Gateway.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : le même enchaînement fonctionne sur un vrai compte ; crée d'abord le rôle d'exécution (confiance @@lambda.amazonaws.com@@, politique @@AWSLambdaBasicExecutionRole@@). Supprime la fonction et le rôle à la fin.</p>`,
    quiz: [
      { q: "aws lambda invoke répond StatusCode 200 et FunctionError « Unhandled ». Que s'est-il passé ?", options: ["Tout va bien", "La fonction a levé une exception : l'appel a eu lieu, le code a échoué ; le détail est dans le fichier de sortie et les journaux", "Le rôle IAM est faux", "La fonction n'existe pas"], answer: 1, explain: "200 dit que Lambda a bien exécuté l'appel ; FunctionError dit que ton code a échoué." },
      { q: "La fonction tourne mais aucun journal n'apparaît dans CloudWatch Logs. Suspect numéro un ?", options: ["print ne marche pas sur Lambda", "Le rôle d'exécution n'a pas le droit d'écrire dans CloudWatch Logs (AWSLambdaBasicExecutionRole manquante)", "La région", "La taille du zip"], answer: 1, explain: "Les journaux sont écrits avec les droits du rôle d'exécution, comme tout le reste." }
    ],
    challenge: {
      prompt: R`<p>Dans @@~/prix@@, @@app.py@@ calcule le total d'une commande, taxes du Québec comprises. Le rôle d'exécution @@lambda-boutique-exec@@ existe déjà.</p><ol><li>emballe @@app.py@@ dans @@function.zip@@ ;</li><li>crée la fonction @@prix-ttc@@ (Python 3.12, point d'entrée @@app.handler@@, ce rôle) ;</li><li>invoque-la avec la commande de @@commande.json@@ (@@--payload file://commande.json@@) et affiche la réponse ;</li><li>lis ses journaux.</li></ol>`,
      setup: awsSetup({ lambdaRole: "lambda-boutique-exec" }, { files: { "prix/app.py": PRIX, "prix/commande.json": COMMANDE } }),
      checks: { lambda: { "prix-ttc": { runtime: "python3.12", handler: "app.handler", ok: "70.13", logs: true } } },
      solution: ["cd prix", "zip function.zip app.py", "aws lambda create-function --function-name prix-ttc --runtime python3.12 --handler app.handler --role " + ROLE + " --zip-file fileb://function.zip", "aws lambda invoke --function-name prix-ttc --cli-binary-format raw-in-base64-out --payload file://commande.json reponse.json", "cat reponse.json", "aws logs tail /aws/lambda/prix-ttc"],
      hint: "cd prix ; zip function.zip app.py ; aws lambda create-function --function-name prix-ttc --runtime python3.12 --handler app.handler --role " + ROLE + " --zip-file fileb://function.zip ; puis aws lambda invoke … --cli-binary-format raw-in-base64-out --payload file://commande.json reponse.json."
    }
  },
  {
    id: "aws-16", section: "Réseau et calcul", title: "EKS : Kubernetes géré (optionnel, payant)", xp: 50, theoryOnly: true,
    theory: R`<p><strong>Cette leçon est optionnelle, et la pratiquer sur un vrai compte coûte de l'argent.</strong> Le chemin principal du parcours reste ton cluster <strong>kind</strong> local, gratuit : tout ce que tu as fait avec Helm, Argo CD et Prometheus s'y applique à l'identique.</p>
<p><strong>Ce qu'EKS apporte.</strong> AWS opère le plan de contrôle de Kubernetes (API, etcd, mises à jour), sur plusieurs zones de disponibilité. Les nœuds de travail sont des instances EC2 (groupes de nœuds gérés), ou du Fargate. EKS s'intègre à IAM (un Pod peut prendre un rôle IAM), aux équilibreurs de charge et aux disques EBS.</p>
<p><strong>Ce que ça coûte</strong>, même sans trafic :</p>
<ul><li>le plan de contrôle : <strong>0,10 $ de l'heure par cluster</strong> (environ 73 $ par mois), et <strong>0,60 $ de l'heure</strong> si sa version de Kubernetes passe en support étendu ;</li>
<li>les nœuds EC2, leurs disques et leurs adresses IPv4 publiques (0,005 $ de l'heure chacune) ;</li>
<li>la <strong>NAT Gateway</strong> que @@eksctl@@ crée par défaut pour les sous-réseaux privés (facturée à l'heure et au Go) ;</li>
<li>chaque équilibreur de charge créé par un Service @@LoadBalancer@@ ou un Ingress.</li></ul>
<p><strong>Pour essayer une heure</strong>, avec un budget et ses alertes déjà en place :</p>
~~~bash
eksctl create cluster --name essai --region ca-central-1 --nodes 2 --node-type t3.small
kubectl get nodes                       # eksctl a mis à jour ~/.kube/config
# … installe le chart de la boutique avec Helm, ou une Application Argo CD …
eksctl delete cluster --name essai --region ca-central-1   # surtout ne pas oublier
aws ec2 describe-nat-gateways --query 'NatGateways[?State==${"`"}available${"`"}].NatGatewayId'   # vérifier qu'il ne reste rien
~~~
<p>Sans @@eksctl@@, Terraform (module @@terraform-aws-modules/eks/aws@@) décrit le même cluster en code. En entretien, sache expliquer ce qu'EKS gère pour toi, ce qu'il te laisse (nœuds, mises à jour des add-ons, versions), et ce qu'il coûte au repos.</p>`,
    quiz: [
      { q: "Combien coûte le plan de contrôle d'un cluster EKS en support standard ?", options: ["Rien", "0,10 $ de l'heure, environ 73 $ par mois, nœuds non compris", "0,10 $ par Pod", "1 $ par jour"], answer: 1, explain: "Et 0,60 $ de l'heure si la version de Kubernetes passe en support étendu." },
      { q: "Tu as supprimé ton cluster d'essai. Que vérifier ensuite ?", options: ["Rien", "Qu'aucune NAT Gateway, équilibreur de charge, disque ou adresse IP créés pour lui ne reste facturé", "Que kind tourne", "Que le budget est supprimé"], answer: 1, explain: "Les ressources annexes survivent parfois à une suppression ratée ; Cost Explorer le montre le lendemain." }
    ]
  }
];

export const couts = [
  {
    id: "aws-14", section: "Exploitation", title: "Budgets et alertes de dépense", xp: 100,
    theory: R`<p>Sur AWS, une erreur se paie en dollars : une instance oubliée, une boucle qui appelle une API sans fin, des identifiants volés qui lancent des machines de minage. Le premier réglage d'un compte, avant toute ressource, est un <strong>budget avec alertes</strong>.</p>
<ul><li>un budget de <strong>coût</strong>, <strong>mensuel</strong>, avec un montant (5 $ pour un compte d'apprentissage) ;</li>
<li>des alertes sur la dépense <strong>réelle</strong> (@@ACTUAL@@ : 50 %, 100 %) et sur la dépense <strong>prévue</strong> (@@FORECASTED@@ : 100 %), qui préviennent avant la fin du mois ;</li>
<li>des destinataires par e-mail, ou un sujet SNS vers un salon de discussion.</li></ul>
~~~json norun
[
  {
    "Notification": { "NotificationType": "FORECASTED", "ComparisonOperator": "GREATER_THAN", "Threshold": 100, "ThresholdType": "PERCENTAGE" },
    "Subscribers": [{ "SubscriptionType": "EMAIL", "Address": "eleve@example.com" }]
  }
]
~~~
~~~bash
aws budgets create-budget --account-id 123456789012 \
  --budget file://budget.json --notifications-with-subscribers file://alertes.json
aws budgets describe-budgets --account-id 123456789012 --query 'Budgets[].[BudgetName,BudgetLimit.Amount,CalculatedSpend.ActualSpend.Amount]' --output table
~~~
<p>Un budget <strong>prévient, il n'arrête rien</strong> : les ressources continuent de tourner. Les <em>Budget actions</em> peuvent appliquer une politique IAM restrictive ou arrêter des instances au dépassement. Dans la console, le modèle « Zero spend budget » alerte dès le premier centime. Les alertes de facturation de CloudWatch (métrique @@EstimatedCharges@@, en @@us-east-1@@) sont un complément.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : dans Billing and Cost Management, Budgets, crée un budget mensuel de 5 $ avec les mêmes trois alertes, puis vérifie que l'e-mail de confirmation est arrivé.</p>`,
    quiz: [
      { q: "Le budget de 5 $ est dépassé. Que fait AWS par défaut ?", options: ["Il arrête toutes les ressources", "Il envoie les alertes prévues ; les ressources continuent de tourner (et de coûter)", "Il ferme le compte", "Il bloque les nouvelles ressources"], answer: 1, explain: "Pour agir automatiquement, il faut des Budget actions ; sinon, c'est à toi de réagir." },
      { q: "Pourquoi une alerte FORECASTED en plus des alertes ACTUAL ?", options: ["Elle est gratuite", "Elle prévient dès que la tendance du mois dépassera le budget, avant que la dépense réelle l'atteigne", "Elle remplace Cost Explorer", "Elle arrête les instances"], answer: 1, explain: "Une NAT Gateway oubliée le 2 du mois se voit dans la prévision bien avant le 31." }
    ],
    challenge: {
      kind: "script", file: "/home/eleve/alertes.json", editorLang: "json",
      run: ["aws budgets create-budget --account-id " + ACCT + " --budget file://budget.json --notifications-with-subscribers file://alertes.json", "aws budgets describe-notifications-for-budget --account-id " + ACCT + " --budget-name plafond-mensuel --output table"],
      checkLabel: "Créer le budget", checkNote: "aws budgets create-budget avec budget.json et ton fichier d'alertes", okMsg: "Bravo : le compte prévient avant de coûter, et même avant la fin du mois.",
      prompt: R`<p>@@budget.json@@ décrit déjà un budget mensuel de 5 $ nommé @@plafond-mensuel@@. Complète @@alertes.json@@ pour que @@eleve@example.com@@ soit prévenu :</p><ul><li>quand la dépense réelle dépasse 50 % puis 100 % du budget ;</li><li>quand la dépense prévue du mois dépasse 100 %.</li></ul>`,
      starter: ALERTES_DEBUT,
      solution: ALERTES,
      setup: awsSetup({}, { files: { "budget.json": BUDGET, "alertes.json": ALERTES_DEBUT } }),
      tests: [{ label: "Budget de 5 $ avec trois alertes", checks: { awsCosts: { budgets: { "plafond-mensuel": { limit: 5, monthly: true, emails: ["eleve@example.com"], actual: [50, 100], forecast: 100 } } } } }],
      hint: "Trois objets dans la liste : deux avec NotificationType ACTUAL (Threshold 50 et 100), un avec FORECASTED (Threshold 100), tous en GREATER_THAN et PERCENTAGE, avec le même abonné e-mail."
    }
  },
  {
    id: "aws-15", section: "Exploitation", title: "Chasser ce qui coûte sans servir", xp: 110,
    theory: R`<p>Certaines ressources coûtent <strong>dès qu'elles existent</strong>, qu'elles servent ou non :</p>
<ul><li>une <strong>NAT Gateway</strong> : facturée à l'heure (0,045 $ dans les régions américaines, un peu plus à Montréal) et au Go traité ; les assistants « VPC and more » et @@eksctl@@ en créent souvent une sans qu'on y pense ;</li>
<li>chaque <strong>adresse IPv4 publique</strong> : 0,005 $ de l'heure depuis février 2024, environ 3,65 $ par mois, qu'elle soit attachée ou non (une adresse IP Elastic non attachée n'est jamais couverte par le niveau gratuit) ;</li>
<li>les équilibreurs de charge, les disques EBS et instantanés orphelins, un cluster EKS, une base RDS arrêtée (elle redémarre seule après sept jours).</li></ul>
<p>La méthode : <strong>Cost Explorer</strong> par service pour voir où part l'argent, puis la liste des ressources de ce service, puis la suppression, dans le bon ordre.</p>
~~~bash
aws ce get-cost-and-usage --time-period Start=2026-12-01,End=2026-12-12 --granularity MONTHLY \
  --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE \
  --query 'ResultsByTime[0].Groups[].[Keys[0],Metrics.UnblendedCost.Amount]' --output table
aws ec2 describe-nat-gateways --query 'NatGateways[].[NatGatewayId,State,NatGatewayAddresses[0].AllocationId]' --output text
aws ec2 describe-addresses --query 'Addresses[].[AllocationId,PublicIp,AssociationId]' --output text
~~~
<p>Dans Cost Explorer, la NAT Gateway apparaît sous « EC2 - Other », les adresses IPv4 sous « Amazon Virtual Private Cloud ». L'adresse IP Elastic d'une NAT Gateway ne se libère qu'après la suppression de la passerelle (sinon @@InvalidIPAddress.InUse@@). Pour éviter la NAT Gateway : des <em>VPC endpoints</em> gratuits vers S3 et DynamoDB, ou des sous-réseaux publics pour un environnement d'apprentissage.</p>`,
    setup: R`<p><strong>Sur ta machine</strong> : Cost Explorer, regroupé par service puis par « Usage type », sur le mois en cours. Dans la console EC2, regarde « Elastic IPs » et, dans VPC, « NAT gateways », dans chaque région où tu as travaillé.</p>`,
    quiz: [
      { q: "Pourquoi aws ec2 release-address répond « InvalidIPAddress.InUse » sur l'adresse d'une NAT Gateway ?", options: ["L'adresse est protégée par AWS", "La NAT Gateway l'utilise encore : il faut d'abord supprimer la passerelle", "Il manque un droit IAM", "Il faut changer de région"], answer: 1, explain: "On supprime dans l'ordre inverse de la création : la passerelle, puis son adresse." },
      { q: "Une adresse IP Elastic n'est attachée à rien. Est-elle gratuite ?", options: ["Oui", "Non : 0,005 $ de l'heure, et jamais couverte par le niveau gratuit", "Seulement le week-end", "Elle est supprimée automatiquement"], answer: 1, explain: "Environ 3,65 $ par mois chacune : on les libère dès qu'elles ne servent plus." }
    ],
    challenge: {
      prompt: R`<p>La facture de décembre grimpe alors que seule l'instance @@web-prod@@ est censée tourner. Un ancien tutoriel a laissé des ressources derrière lui.</p><ol><li>regarde les coûts du mois par service ;</li><li>trouve la NAT Gateway et supprime-la ;</li><li>libère <strong>toutes</strong> les adresses IP Elastic qui ne servent plus (celle de la passerelle comprise, une fois la passerelle supprimée) ;</li><li>ne touche pas à @@web-prod@@.</li></ol>`,
      setup: awsSetup({ costs: COUTS, forgotten: { nat: true, idleEip: true }, resources: [WEB] }),
      checks: { awsCosts: { waste: { nat: 0, idleEips: 0, keepInstances: ["web-prod"] } } },
      solution: [CE, "aws ec2 describe-nat-gateways --query 'NatGateways[].[NatGatewayId,State,NatGatewayAddresses[0].AllocationId]' --output text", "aws ec2 delete-nat-gateway --nat-gateway-id $(aws ec2 describe-nat-gateways --query 'NatGateways[?State==`available`].NatGatewayId' --output text)", "aws ec2 describe-addresses --query 'Addresses[].[AllocationId,PublicIp,AssociationId]' --output text", "for id in $(aws ec2 describe-addresses --query 'Addresses[?AssociationId==null].AllocationId' --output text); do aws ec2 release-address --allocation-id $id; done", CE],
      hint: "aws ec2 describe-nat-gateways donne l'identifiant nat-… ; aws ec2 delete-nat-gateway --nat-gateway-id nat-… ; puis aws ec2 describe-addresses : libère chaque adresse sans AssociationId avec aws ec2 release-address --allocation-id eipalloc-…"
    }
  }
];

export const fin = [
  {
    id: "aws-17", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques sur AWS", xp: 70, theoryOnly: true,
    theory: R`<p>Ce qui casse le plus souvent sur AWS, et comment l'éviter.</p>
<div class="qa">
<details><summary>Des clés d'accès publiées sur GitHub</summary><p><strong>Cause :</strong> @@aws_access_key_id@@ dans un fichier commité, un @@.env@@ poussé, une capture d'écran. Des robots les exploitent en minutes (instances de minage). <strong>Correction :</strong> pas de clés longue durée : IAM Identity Center (@@aws configure sso@@) pour toi, des rôles pour les applications et la CI (OIDC de GitHub Actions) ; un scanner de secrets en pré-commit ; en cas de fuite, désactiver la clé tout de suite puis analyser CloudTrail.</p></details>
<details><summary>Le compte racine utilisé au quotidien, sans MFA</summary><p><strong>Cause :</strong> c'est le premier identifiant qu'on a. <strong>Correction :</strong> MFA sur le compte racine, puis on ne s'en sert plus ; un utilisateur d'administration via Identity Center pour le travail.</p></details>
<details><summary>Une facture surprise en fin de mois</summary><p><strong>Cause :</strong> NAT Gateway, adresses IPv4, équilibreur, cluster EKS ou instance oubliés, souvent dans une autre région. <strong>Correction :</strong> budget avec alertes réelles et prévues dès le premier jour, étiquettes @@Projet@@ et @@Env@@ partout, revue de Cost Explorer chaque semaine, tout créer en Terraform pour tout détruire d'un @@terraform destroy@@.</p></details>
<details><summary>« Je ne vois pas mes ressources »</summary><p><strong>Cause :</strong> mauvaise région (la console garde la dernière utilisée, la CLI lit @@~/.aws/config@@) ou mauvais profil. <strong>Correction :</strong> @@aws sts get-caller-identity@@ et @@aws configure get region@@ avant de chercher plus loin.</p></details>
<details><summary>Un bucket S3 rendu public pour « que ça marche »</summary><p><strong>Cause :</strong> désactiver Block Public Access pour servir un site ou partager un fichier. <strong>Correction :</strong> CloudFront avec accès d'origine contrôlé pour un site, URL présignées pour partager, Block Public Access activé au niveau du compte.</p></details>
<details><summary>SSH ouvert à 0.0.0.0/0</summary><p><strong>Cause :</strong> une règle de security group trop large. <strong>Correction :</strong> Session Manager (aucun port ouvert), ou le port 22 limité à ton adresse en /32.</p></details>
<details><summary>@@AccessDenied@@ incompréhensible</summary><p><strong>Cause :</strong> un Deny explicite, une politique de ressource, une limite de permissions ou une SCP. <strong>Correction :</strong> lire le message en entier (action, ressource), @@aws iam simulate-principal-policy@@, CloudTrail ; ne pas répondre par @@AdministratorAccess@@.</p></details>
<details><summary>Lambda : « Invalid base64 », pas de journaux, délai dépassé</summary><p><strong>Cause :</strong> @@--payload@@ sans @@--cli-binary-format raw-in-base64-out@@ ; rôle d'exécution sans @@AWSLambdaBasicExecutionRole@@ ; délai par défaut de 3 secondes. <strong>Correction :</strong> les bons paramètres, le bon rôle, un @@--timeout@@ adapté, et la lecture de @@aws logs tail@@.</p></details>
</div>`,
    quiz: [
      { q: "Ta clé d'accès vient d'être poussée sur un dépôt public. Première action ?", options: ["Supprimer le commit", "Désactiver (puis supprimer) la clé dans IAM immédiatement, puis chercher dans CloudTrail ce qu'elle a fait", "Changer le mot de passe du compte", "Attendre l'e-mail d'AWS"], answer: 1, explain: "L'historique Git garde la clé : seule sa désactivation arrête les dégâts." },
      { q: "Comment une CI GitHub Actions déploie-t-elle sur AWS sans clé longue durée ?", options: ["Avec les clés du compte racine dans les secrets", "Par OIDC : le workflow prend un rôle IAM avec des identifiants temporaires", "Avec un utilisateur IAM par workflow", "Par SSH"], answer: 1, explain: "Le rôle ne fait confiance qu'au dépôt et à la branche prévus." }
    ]
  },
  {
    id: "aws-18", section: "Mini-projet", title: "Mini-projet : une API de prix sans serveur", xp: 150, theoryOnly: true,
    theory: R`<p><strong>Objectif.</strong> Mettre en ligne une petite API de calcul de prix (la fonction @@prix-ttc@@), décrite en Terraform, protégée par un budget, et entièrement destructible d'une commande. Tout tient dans le niveau gratuit permanent de Lambda.</p>
<p><strong>Ce que tu construis :</strong></p>
<ol><li>un compte propre : MFA sur la racine, un utilisateur Identity Center, un budget de 5 $ avec alertes réelles et prévues ;</li>
<li>en Terraform : le rôle d'exécution, la fonction Lambda (@@archive_file@@ pour le zip), son groupe de journaux avec une rétention de 7 jours, et une <em>Function URL</em> ;</li>
<li>des tests Python du handler (pytest) lancés par la CI avant tout déploiement ;</li>
<li>un workflow GitHub Actions qui se connecte à AWS par OIDC (aucune clé dans les secrets), lance @@terraform plan@@ sur chaque pull request et @@terraform apply@@ sur @@main@@ ;</li>
<li>des étiquettes @@Projet=boutique@@ et @@Env=dev@@ sur toutes les ressources.</li></ol>
<p><strong>Liste de vérification :</strong></p>
~~~bash
terraform apply
curl -s -X POST "$(terraform output -raw url)" -d @commande.json
aws logs tail /aws/lambda/prix-ttc --since 10m
aws budgets describe-budgets --account-id 123456789012 --query 'Budgets[].[BudgetName,CalculatedSpend.ActualSpend.Amount]' --output text
terraform destroy             # et vérifier dans Cost Explorer le lendemain
~~~
<p><strong>Pour aller plus loin :</strong> une table DynamoDB pour garder les commandes, une alarme CloudWatch sur les erreurs de la fonction, et le même service en conteneur sur ton cluster kind (chart Helm, Argo CD) pour comparer les deux approches dans le projet fil rouge.</p>`,
    practice: { title: "Montrer ton travail", body: R`<p>Dans le README : le schéma (Function URL, Lambda, CloudWatch Logs, budget), la sortie de @@terraform plan@@ d'une pull request, la preuve que la CI n'utilise aucune clé (rôle OIDC), et la facture du mois (0 $ ou quelques centimes) avec l'explication de chaque ligne.</p>` },
    quiz: [
      { q: "Pourquoi tout créer en Terraform, même pour un petit projet personnel ?", options: ["C'est obligatoire", "Pour tout recréer à l'identique et surtout tout détruire d'une commande, sans ressource oubliée qui coûte", "C'est plus rapide que la console pour une ressource", "AWS facture moins cher"], answer: 1, explain: "terraform destroy est la meilleure assurance contre la facture surprise." },
      { q: "Qu'apporte une rétention de 7 jours sur le groupe de journaux ?", options: ["Rien", "Par défaut, les journaux sont gardés indéfiniment et facturés au stockage ; la rétention borne la facture", "Elle accélère Lambda", "Elle chiffre les journaux"], answer: 1, explain: "« Never expire » est le réglage par défaut des groupes créés automatiquement." }
    ]
  }
];
