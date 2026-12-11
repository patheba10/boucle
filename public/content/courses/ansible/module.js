/* Cours Ansible (module F3) : leçons ajoutées autour des trois leçons historiques ex-08 à ex-10 :
   à quoi ça sert, rôles, idempotence et mode check, Vault, pièges, mini-projet, entretien. */
import { R } from "../linux/tag.js";

const A = "/home/eleve/ansible";
const INV = "[web]\nlocalhost ansible_connection=local\n";
const base = (files = {}) => ({ files: { [A + "/inventaire.ini"]: INV, ...files }, commands: ["#apt install -y ansible-core"], cwd: A });

/* ---------- Rôles ---------- */
const SITE_ROLE = `- name: Serveur web de la boutique
  hosts: web
  become: true
  roles:
    - role: nginx
      vars:
        titre: Boutique de Gatineau
`;
const ROLE_FILES = {
  [A + "/site.yml"]: SITE_ROLE,
  [A + "/roles/nginx/defaults/main.yml"]: "---\ntitre: Boutique\nport: 80\n",
  [A + "/roles/nginx/handlers/main.yml"]: "---\n- name: Recharger nginx\n  ansible.builtin.service:\n    name: nginx\n    state: reloaded\n",
  [A + "/roles/nginx/templates/index.html.j2"]: "<h1>{{ titre }}</h1>\n<p>Servi sur le port {{ port }}.</p>\n",
  [A + "/roles/nginx/meta/main.yml"]: "galaxy_info:\n  author: eleve\n  description: Serveur web nginx\ndependencies: []\n",
  [A + "/roles/nginx/tasks/main.yml"]: "---\n"
};
const ROLE_TASKS = `---
- name: Installer nginx
  ansible.builtin.apt:
    name: nginx
    state: present

- name: Page d'accueil
  ansible.builtin.template:
    src: index.html.j2
    dest: /var/www/html/index.html
    owner: www-data
    mode: "0644"
  notify: Recharger nginx

- name: nginx tourne et démarre au boot
  ansible.builtin.service:
    name: nginx
    state: started
    enabled: true
`;

/* ---------- Idempotence ---------- */
const NON_IDEMPOTENT = `- name: Préparer l'application
  hosts: web
  become: true
  tasks:
    - name: Compte de déploiement
      ansible.builtin.shell: useradd -m deploy

    - name: Dossier de l'application
      ansible.builtin.shell: mkdir /opt/boutique

    - name: Fichier de version
      ansible.builtin.shell: echo "1.4.0" > /opt/boutique/VERSION
`;
const IDEMPOTENT = `- name: Préparer l'application
  hosts: web
  become: true
  tasks:
    - name: Compte de déploiement
      ansible.builtin.user:
        name: deploy
        create_home: true

    - name: Dossier de l'application
      ansible.builtin.file:
        path: /opt/boutique
        state: directory
        owner: deploy
        mode: "0755"

    - name: Fichier de version
      ansible.builtin.copy:
        content: "1.4.0\\n"
        dest: /opt/boutique/VERSION
        owner: deploy
        mode: "0644"
`;

/* ---------- Vault ---------- */
const SECRETS = "db_password: Tr3s-S3cret-2026\n";
const VAULT_PB = `- name: Configuration de l'application
  hosts: web
  become: true
  vars_files:
    - secrets.yml
  tasks:
    - name: Dossier de configuration
      ansible.builtin.file:
        path: /etc/boutique
        state: directory
        mode: "0750"

    - name: Fichier de connexion à la base
      ansible.builtin.copy:
        content: "DB_PASSWORD={{ db_password }}\\n"
        dest: /etc/boutique/db.env
        mode: "0600"
      no_log: true
`;

export const aQuoiCaSert = {
  id: "an-01", section: "Découvrir Ansible", title: "À quoi sert Ansible ?", xp: 40, theoryOnly: true,
  theory: R`<p><strong>Le problème.</strong> Préparer un serveur à la main (paquets, comptes, configuration, pare-feu), c'est une heure de commandes que personne ne refait à l'identique. Avec dix serveurs, ils finissent tous un peu différents (« dérive de configuration »), et le jour où il faut en reconstruire un, plus personne ne sait exactement ce qui avait été fait.</p>
<p><strong>Ce que fait Ansible.</strong> On décrit l'état voulu des machines dans des fichiers YAML versionnés (les <strong>playbooks</strong>), et Ansible l'applique par SSH, sur une ou mille machines. Pas d'agent à installer sur les serveurs : il suffit de SSH et de Python. Chaque module vérifie l'état réel avant d'agir : relancé, le playbook ne change que ce qui diffère. C'est l'<strong>idempotence</strong>.</p>
<p><strong>Sa place dans la chaîne :</strong></p>
<ol><li><strong>Infrastructure</strong> : Terraform crée les machines, les réseaux, les bases (le « quoi »).</li>
<li><strong>Configuration</strong> : Ansible prépare ces machines : utilisateurs, durcissement SSH, Docker, agents de supervision, certificats (le « comment »).</li>
<li><strong>Déploiement</strong> : selon les équipes, Ansible déploie aussi l'application ; avec Kubernetes, ce rôle passe plutôt à Helm et Argo CD, et Ansible prépare les nœuds ou les postes.</li>
<li><strong>Surveillance</strong> : un playbook installe l'exporteur Prometheus sur chaque serveur, à l'identique.</li></ol>
<p><strong>Le vocabulaire :</strong> l'<strong>inventaire</strong> (les machines, en groupes), les <strong>modules</strong> (@@apt@@, @@copy@@, @@template@@, @@user@@, @@service@@…), les <strong>playbooks</strong> (des tâches appliquées à des groupes), les <strong>rôles</strong> (des playbooks rangés et réutilisables), et <strong>Vault</strong> (les secrets chiffrés dans le dépôt).</p>
<p>Ansible face aux autres : Puppet et Chef demandent un agent sur chaque serveur et un serveur central ; Ansible pousse depuis n'importe quel poste. Terraform sait aussi lancer des scripts, mais il décrit des ressources, pas la configuration interne d'une machine.</p>
<p>Dans ce cours, le terminal simulé fait tourner un vrai cycle Ansible sur la machine elle-même (@@localhost@@). Pour l'installer chez toi : <a href="#installer-devops">guide des outils DevOps</a> (dans WSL sous Windows).</p>`,
  quiz: [
    { q: "Terraform a créé trois machines virtuelles. Qui y installe Docker et durcit SSH ?", options: ["Terraform, avec une ressource docker", "Ansible : il configure l'intérieur des machines", "Argo CD", "Le registre d'images"], answer: 1, explain: "Terraform crée l'infrastructure, Ansible la configure. Les deux se complètent." },
    { q: "Pourquoi dit-on qu'Ansible est « sans agent » ?", options: ["Il ne fonctionne qu'en local", "Il se connecte par SSH et n'a besoin que de Python sur la cible : rien à installer ni à maintenir sur les serveurs", "Il n'a pas besoin d'inventaire", "Il utilise Docker"], answer: 1, explain: "C'est sa grande différence avec Puppet ou Chef." },
    { q: "Qu'appelle-t-on « dérive de configuration » ?", options: ["Un serveur qui tombe en panne", "Des serveurs censés être identiques qui finissent différents, à force de modifications manuelles", "Une mise à jour d'Ansible", "Un playbook trop long"], answer: 1, explain: "Rejouer régulièrement le même playbook ramène chaque serveur à l'état décrit." }
  ]
};

export const roles = {
  id: "an-02", section: "Organiser son code", title: "Rôles", xp: 120,
  theory: R`<p>Quand un playbook grossit, on le découpe en <strong>rôles</strong> : un dossier par responsabilité (nginx, postgresql, durcissement SSH), réutilisable d'un projet à l'autre. @@ansible-galaxy init roles/nginx@@ crée la structure :</p>
~~~text
roles/nginx/
  tasks/main.yml        # les tâches du rôle
  handlers/main.yml     # ses handlers (Recharger nginx…)
  defaults/main.yml     # valeurs par défaut, faciles à surcharger
  vars/main.yml         # valeurs internes, rarement surchargées
  templates/            # gabarits Jinja2 cherchés ici par template
  files/                # fichiers copiés tels quels par copy
  meta/main.yml         # description, dépendances vers d'autres rôles
~~~
<p>Le playbook devient une simple liste de rôles, avec des valeurs adaptées au projet :</p>
~~~text
- name: Serveur web
  hosts: web
  become: true
  roles:
    - common
    - role: nginx
      vars:
        titre: Boutique de Gatineau
~~~
<p>Dans la sortie, chaque tâche est préfixée par son rôle : @@TASK [nginx : Installer nginx]@@.</p>
<p><strong>Où mettre une variable ?</strong> Ansible a plus de vingt niveaux de priorité ; retiens l'essentiel, du plus faible au plus fort :</p>
<ol><li>@@defaults/main.yml@@ du rôle : la valeur par défaut, pensée pour être surchargée ;</li>
<li>l'inventaire, puis @@group_vars/@@ et @@host_vars/@@ : ce qui dépend du groupe ou de la machine ;</li>
<li>@@vars:@@ du play, @@vars_files@@, @@vars:@@ d'un rôle dans la liste ;</li>
<li>@@vars/main.yml@@ du rôle ;</li>
<li>@@-e@@ en ligne de commande, qui gagne toujours.</li></ol>
<p>Les rôles se partagent sur <strong>Ansible Galaxy</strong> (@@ansible-galaxy install geerlingguy.docker@@) ou dans des <strong>collections</strong>. On teste un rôle avec <strong>Molecule</strong>, qui l'applique dans un conteneur puis vérifie l'idempotence.</p>`,
  setup: R`<p><strong>Sur ta machine</strong> : dans un dossier de projet, @@ansible-galaxy init roles/nginx@@, puis remplis @@tasks/main.yml@@ comme dans le défi. Le dossier @@roles/@@ doit être à côté du playbook.</p>`,
  quiz: [
    { q: "Une valeur que chaque projet doit pouvoir changer facilement va dans…", options: ["vars/main.yml du rôle", "defaults/main.yml du rôle", "tasks/main.yml", "meta/main.yml"], answer: 1, explain: "defaults a la priorité la plus faible : n'importe quel autre niveau la surcharge." },
    { q: "Dans un rôle, template: src: index.html.j2 cherche le fichier…", options: ["À la racine du projet seulement", "Dans le dossier templates/ du rôle", "Dans /etc/ansible", "Dans files/ du rôle"], answer: 1, explain: "Un rôle est autonome : ses gabarits et fichiers voyagent avec lui." }
  ],
  challenge: {
    kind: "script", file: A + "/roles/nginx/tasks/main.yml", editorLang: "yaml",
    run: ["ansible-playbook -i inventaire.ini site.yml", "curl -s localhost"],
    checkLabel: "Lancer le playbook", checkNote: "ansible-playbook site.yml (qui applique le rôle), curl, puis un second passage", okMsg: "Bravo : ton rôle est complet, réutilisable et idempotent.",
    prompt: R`<p>Le playbook @@site.yml@@ applique le rôle @@nginx@@, dont la structure existe déjà : @@defaults/main.yml@@ (@@titre@@, @@port@@), un gabarit @@templates/index.html.j2@@ et un handler @@Recharger nginx@@. Il manque les tâches. Écris @@roles/nginx/tasks/main.yml@@ :</p><ol><li>installer @@nginx@@ ;</li><li>générer @@/var/www/html/index.html@@ à partir du gabarit, propriétaire @@www-data@@, droits @@0644@@, en notifiant @@Recharger nginx@@ ;</li><li>s'assurer que nginx tourne et démarre au boot.</li></ol><p>Le playbook surcharge @@titre@@ : la page doit afficher « Boutique de Gatineau ». Un second passage ne doit rien changer.</p>`,
    starter: "---\n# Tâches du rôle nginx\n",
    solution: ROLE_TASKS,
    setup: base(ROLE_FILES),
    tests: [{ label: "Le rôle configure le serveur, la variable du playbook l'emporte, et c'est idempotent", outHas: ["TASK [nginx : ", "<h1>Boutique de Gatineau</h1>", "Servi sur le port 80", "RUNNING HANDLER [nginx : Recharger nginx]", "failed=0"],
      checks: { playbook: { ran: true, idempotent: true, file: "site.yml", inventory: "inventaire.ini" }, services: { nginx: "active" }, enabled: { nginx: true }, files: { "/var/www/html/index.html": { owner: "www-data", mode: "644" } } } }],
    hint: "Trois tâches : ansible.builtin.apt (name: nginx, state: present) ; ansible.builtin.template (src: index.html.j2 — cherché dans templates/ du rôle —, dest, owner, mode: \"0644\", notify: Recharger nginx) ; ansible.builtin.service (state: started, enabled: true)."
  }
};

export const idempotence = {
  id: "an-03", section: "Organiser son code", title: "Idempotence et mode check", xp: 110,
  theory: R`<p>Un playbook doit pouvoir être relancé à tout moment : après un incident, sur un nouveau serveur, chaque nuit pour corriger la dérive. Pour ça, chaque tâche doit décrire un <strong>état</strong> (« le paquet est présent », « le fichier contient ceci »), pas une <strong>action</strong> (« installe », « ajoute une ligne »).</p>
<p>Les modules @@command@@ et @@shell@@ lancent une action sans savoir si elle est déjà faite :</p>
<ul><li>@@shell: useradd deploy@@ échoue au second passage (« user already exists ») ;</li>
<li>@@shell: echo "x" >> fichier@@ ajoute une ligne à chaque passage ;</li>
<li>toute tâche @@shell@@ affiche @@changed@@, même quand rien n'a changé : le PLAY RECAP ment.</li></ul>
<p>La règle : un module dédié dès qu'il existe (@@user@@, @@file@@, @@copy@@, @@lineinfile@@, @@apt@@, @@service@@…). Quand il faut vraiment une commande, on dit à Ansible comment savoir :</p>
~~~text
- name: Initialiser la base (une seule fois)
  ansible.builtin.command: /opt/boutique/init-db.sh
  args:
    creates: /opt/boutique/.db-initialisee     # ne s'exécute pas si ce fichier existe

- name: Version installée
  ansible.builtin.command: /opt/boutique/boutique --version
  register: version
  changed_when: false                          # une lecture ne change rien
~~~
<p><strong>Le mode check.</strong> @@ansible-playbook site.yml --check --diff@@ simule le passage : chaque tâche dit si elle <em>changerait</em> quelque chose, et @@--diff@@ montre les lignes de fichiers modifiées, sans rien toucher. C'est le « plan » d'Ansible, à lancer avant chaque passage en production, ou chaque nuit pour détecter la dérive.</p>
<p><strong>Le test d'idempotence</strong> : lancer deux fois ; au second passage, le PLAY RECAP doit afficher @@changed=0@@. Molecule et les défis de ce cours font exactement ce test.</p>`,
  quiz: [
    { q: "Au second passage, une tâche shell: echo \"export PATH=…\" >> ~/.bashrc affiche changed. Quel est le problème ?", options: ["Aucun, c'est normal", "La ligne est ajoutée une fois de plus à chaque passage : il faut lineinfile, qui vérifie si elle existe déjà", "Il manque become", "Le fichier n'existe pas"], answer: 1, explain: "lineinfile décrit un état : « cette ligne est présente »." },
    { q: "Une tâche command lit seulement une version. Comment éviter qu'elle affiche changed ?", options: ["ignore_errors: true", "changed_when: false", "become: false", "no_log: true"], answer: 1, explain: "changed_when dit à Ansible quand considérer qu'il y a eu un changement." }
  ],
  challenge: {
    kind: "script", file: A + "/app.yml", editorLang: "yaml",
    run: ["ansible-playbook -i inventaire.ini app.yml", "cat /opt/boutique/VERSION"],
    checkLabel: "Lancer le playbook", checkNote: "ansible-playbook, puis un second passage qui ne doit rien changer", okMsg: "Bravo : ton playbook décrit un état et peut être relancé à volonté.",
    prompt: R`<p>Ce playbook marche une fois… puis échoue au second passage (@@useradd: user 'deploy' already exists@@). Réécris ses trois tâches avec des modules idempotents, sans @@shell@@ ni @@command@@ :</p><ol><li>le compte @@deploy@@ existe, avec son dossier personnel ;</li><li>le dossier @@/opt/boutique@@ existe, propriétaire @@deploy@@, droits @@0755@@ ;</li><li>@@/opt/boutique/VERSION@@ contient @@1.4.0@@, propriétaire @@deploy@@.</li></ol><p>Le test relance le playbook : le second passage doit afficher @@changed=0@@.</p>`,
    starter: NON_IDEMPOTENT,
    solution: IDEMPOTENT,
    setup: base(),
    tests: [{ label: "Même résultat, et le second passage ne change rien", outHas: ["1.4.0", "failed=0"],
      checks: { playbook: { ran: true, idempotent: true, file: "app.yml", inventory: "inventaire.ini" }, users: ["deploy"], files: { "/opt/boutique": { owner: "deploy", mode: "755" }, "/opt/boutique/VERSION": { contains: ["1.4.0"], owner: "deploy" }, [A + "/app.yml"]: { lacks: ["shell", "command"] } } } }],
    hint: "ansible.builtin.user (name: deploy, create_home: true) ; ansible.builtin.file (path: /opt/boutique, state: directory, owner: deploy, mode: \"0755\") ; ansible.builtin.copy (content: \"1.4.0\\n\", dest: /opt/boutique/VERSION, owner: deploy)."
  }
};

export const vault = {
  id: "an-04", section: "Organiser son code", title: "Secrets avec Ansible Vault", xp: 120,
  theory: R`<p>Les playbooks vivent dans Git ; les mots de passe ne doivent jamais y être en clair. <strong>Ansible Vault</strong> chiffre un fichier de variables, qu'on peut alors versionner :</p>
~~~bash
ansible-vault encrypt secrets.yml --vault-password-file ~/.vault_pass
head -1 secrets.yml          # $ANSIBLE_VAULT;1.1;AES256
ansible-vault view secrets.yml --vault-password-file ~/.vault_pass
ansible-playbook -i inventaire.ini site.yml --vault-password-file ~/.vault_pass
~~~
<p>Le playbook le charge comme n'importe quel fichier de variables :</p>
~~~text
- hosts: web
  vars_files:
    - secrets.yml          # déchiffré à la volée avec le mot de passe Vault
  tasks:
    - name: Fichier de connexion à la base
      ansible.builtin.copy:
        content: "DB_PASSWORD={{ db_password }}\n"
        dest: /etc/boutique/db.env
        mode: "0600"
      no_log: true          # ne jamais afficher le secret, même en cas d'erreur ou avec -v
~~~
<p>Les règles :</p>
<ul><li>le <strong>mot de passe Vault</strong> lui-même ne va jamais dans le dépôt : un fichier hors du dépôt (droits @@0600@@), un gestionnaire de mots de passe, ou un credential de la CI (Jenkins, GitHub Actions) ;</li>
<li>sans mot de passe, @@ansible-playbook@@ s'arrête : @@ERROR! Attempting to decrypt but no vault secrets found@@ ;</li>
<li>@@no_log: true@@ sur toute tâche qui manipule un secret : sinon, une erreur ou @@-v@@ l'affiche dans la console, puis dans les journaux de la CI ;</li>
<li>le fichier final sur le serveur reste lisible par root seulement (@@mode: "0600"@@).</li></ul>
<p>Autres façons de faire : @@ansible-vault encrypt_string@@ pour chiffrer une seule valeur dans un fichier en clair, ou un coffre externe (HashiCorp Vault, AWS Secrets Manager) lu par un plugin de recherche.</p>`,
  setup: R`<p><strong>Sur ta machine</strong> : @@echo "un-long-mot-de-passe" > ~/.vault_pass && chmod 600 ~/.vault_pass@@, puis les commandes de la leçon. Ajoute @@.vault_pass@@ à ton @@.gitignore@@ si tu le gardes dans le projet.</p>`,
  quiz: [
    { q: "Peut-on pousser secrets.yml chiffré par Vault dans un dépôt Git ?", options: ["Non, jamais", "Oui : c'est le but de Vault ; seul le mot de passe Vault doit rester hors du dépôt", "Oui, avec le mot de passe à côté", "Seulement dans un dépôt privé"], answer: 1, explain: "Le fichier chiffré se versionne et se relit (on voit qu'il a changé), le mot de passe reste ailleurs." },
    { q: "À quoi sert no_log: true sur une tâche ?", options: ["À accélérer la tâche", "À ne jamais afficher ses arguments ni son résultat (erreurs et mode verbeux compris) : le secret ne finit pas dans les journaux", "À désactiver l'idempotence", "À chiffrer le fichier de destination"], answer: 1, explain: "Ansible remplace la sortie par « censored »." }
  ],
  challenge: {
    kind: "script", file: A + "/site.yml", editorLang: "yaml",
    run: ["ansible-vault encrypt secrets.yml --vault-password-file .vault_pass", "head -1 secrets.yml", "ansible-playbook -i inventaire.ini site.yml --vault-password-file .vault_pass -v"],
    checkLabel: "Chiffrer et lancer", checkNote: "ansible-vault encrypt, puis ansible-playbook -v (verbeux : le secret ne doit pas s'afficher)", okMsg: "Bravo : le secret est chiffré dans le dépôt, déposé en 0600 sur le serveur, et jamais affiché.",
    prompt: R`<p>@@secrets.yml@@ contient le mot de passe de la base (@@db_password@@) et @@.vault_pass@@ le mot de passe Vault. Le test chiffre @@secrets.yml@@, puis lance ton playbook en mode verbeux. Écris @@site.yml@@ pour le groupe @@web@@ (avec @@become@@) :</p><ol><li>charger @@secrets.yml@@ avec @@vars_files@@ ;</li><li>créer le dossier @@/etc/boutique@@ ;</li><li>écrire @@/etc/boutique/db.env@@ contenant @@DB_PASSWORD=@@ suivi du mot de passe, droits @@0600@@ ;</li><li>sans que le mot de passe apparaisse dans la sortie, même avec @@-v@@.</li></ol>`,
    starter: "- name: Configuration de l'application\n  hosts: web\n  become: true\n  tasks:\n",
    solution: VAULT_PB,
    setup: base({ [A + "/secrets.yml"]: SECRETS, [A + "/.vault_pass"]: "boucle-vault-2026\n" }),
    tests: [{ label: "Secret chiffré, fichier déposé en 0600, rien d'affiché", outHas: ["$ANSIBLE_VAULT;1.1;AES256", "failed=0"], outLacks: ["Tr3s-S3cret-2026"],
      checks: { playbook: { ran: true, idempotent: true, file: "site.yml", inventory: "inventaire.ini", vaultPasswordFile: ".vault_pass" }, files: { "/etc/boutique/db.env": { contains: ["DB_PASSWORD=Tr3s-S3cret-2026"], mode: "600" }, [A + "/secrets.yml"]: { contains: ["$ANSIBLE_VAULT"] } } } }],
    hint: "vars_files: [secrets.yml] au niveau du play ; une tâche ansible.builtin.file (path: /etc/boutique, state: directory) ; une tâche ansible.builtin.copy (content: \"DB_PASSWORD={{ db_password }}\\n\", dest, mode: \"0600\") avec no_log: true."
  }
};

export const pieges = {
  id: "an-05", section: "Pièges et erreurs classiques", title: "Pièges et erreurs classiques avec Ansible", xp: 70, theoryOnly: true,
  theory: R`<p>Les erreurs qui reviennent en revue de code et en exploitation.</p>
<div class="qa">
<details><summary>Tout en @@shell@@ : le playbook n'est qu'un script bash en YAML</summary><p><strong>Symptôme :</strong> @@changed@@ partout, échecs au second passage. <strong>Correction :</strong> un module dédié par tâche ; @@creates@@ ou @@changed_when@@ quand une commande est inévitable.</p></details>
<details><summary>« Permission denied » sur apt, user ou service</summary><p><strong>Cause :</strong> @@become: true@@ oublié. <strong>Correction :</strong> au niveau du play si presque tout demande root, sinon sur les tâches concernées.</p></details>
<details><summary>Un fichier YAML de 800 lignes, sans structure</summary><p><strong>Cause :</strong> tout dans un seul playbook, valeurs en dur, copier-coller entre environnements. <strong>Correction :</strong> des rôles (un par responsabilité), des valeurs dans @@defaults@@ et @@group_vars@@, un inventaire par environnement.</p></details>
<details><summary>La variable ne prend pas la valeur attendue</summary><p><strong>Cause :</strong> la même variable définie à plusieurs niveaux de priorité (@@vars/main.yml@@ du rôle écrase @@group_vars@@). <strong>Correction :</strong> les valeurs surchargeables dans @@defaults@@, et @@ansible-inventory --host web1 --vars@@ ou @@debug: var=…@@ pour voir la valeur finale.</p></details>
<details><summary>Le mot de passe s'affiche dans les journaux de la CI</summary><p><strong>Cause :</strong> une tâche qui manipule un secret sans @@no_log: true@@, lancée avec @@-v@@ ou qui échoue. <strong>Correction :</strong> @@no_log@@, secrets dans Vault, mot de passe Vault en credential de la CI.</p></details>
<details><summary>nginx redémarre à chaque passage</summary><p><strong>Cause :</strong> une tâche @@service: state=restarted@@ dans la liste normale. <strong>Correction :</strong> un handler notifié par les tâches de configuration : il ne tourne que si quelque chose a changé.</p></details>
<details><summary>Le playbook a cassé la production en une seconde, sur tous les serveurs</summary><p><strong>Cause :</strong> lancé directement sur tout l'inventaire, sans essai. <strong>Correction :</strong> @@--check --diff@@ d'abord, @@--limit web1@@ pour un serveur, @@serial: 1@@ pour avancer serveur par serveur, et un environnement de test.</p></details>
<details><summary>« Host key verification failed »</summary><p><strong>Cause :</strong> première connexion SSH vers un nouveau serveur, sa clé n'est pas dans @@known_hosts@@. <strong>Correction :</strong> ajouter la clé (@@ssh-keyscan@@) par un processus maîtrisé ; ne pas désactiver la vérification des clés en production.</p></details>
</div>`,
  quiz: [
    { q: "Comment appliquer un changement risqué serveur par serveur, en s'arrêtant au premier problème ?", options: ["ignore_errors: true", "serial: 1 dans le play (et max_fail_percentage)", "--check", "become: false"], answer: 1, explain: "serial découpe l'inventaire en lots ; un échec arrête la suite avant de toucher les autres serveurs." },
    { q: "Comment voir la valeur finale d'une variable pour un hôte ?", options: ["Relire tous les fichiers à la main", "ansible-inventory --host web1 --vars, ou une tâche debug: var=ma_variable", "ansible-vault view", "ansible-galaxy info"], answer: 1, explain: "Les deux montrent la valeur après application des priorités." }
  ]
};

export const miniProjet = {
  id: "an-06", section: "Mini-projet", title: "Mini-projet : préparer un serveur avec des rôles", xp: 150, theoryOnly: true,
  theory: R`<p><strong>Objectif.</strong> Un dépôt Ansible qui transforme une machine Ubuntu neuve en serveur prêt à faire tourner ton application conteneurisée, en une commande, autant de fois que tu veux.</p>
<p><strong>La cible.</strong> Gratuite : un conteneur Ubuntu avec SSH (@@docker run -d --name cible -p 2222:22 …@@) ou une machine virtuelle locale (Multipass, VirtualBox). Inventaire : @@cible ansible_host=127.0.0.1 ansible_port=2222 ansible_user=ubuntu@@.</p>
<p><strong>Trois rôles :</strong></p>
<ol><li><strong>@@common@@</strong> : mises à jour, paquets de base, fuseau horaire, utilisateur @@deploy@@ avec ta clé SSH, @@sudo@@ sans mot de passe pour ce compte seulement ;</li>
<li><strong>@@ssh_durci@@</strong> : @@PasswordAuthentication no@@ et @@PermitRootLogin no@@ avec @@lineinfile@@, handler qui recharge sshd, pare-feu @@ufw@@ qui n'ouvre que 22, 80 et 443 ;</li>
<li><strong>@@docker@@</strong> : dépôt officiel Docker, paquets, service démarré, @@deploy@@ dans le groupe @@docker@@.</li></ol>
<p>Plus un @@site.yml@@ qui applique les trois rôles, des valeurs dans @@defaults@@ et @@group_vars/all.yml@@, et un secret (un jeton de registre) chiffré avec Vault et déposé avec @@no_log@@.</p>
<p><strong>Liste de vérification :</strong></p>
~~~bash
ansible-playbook -i inventaire.ini site.yml --check --diff     # le plan
ansible-playbook -i inventaire.ini site.yml                     # premier passage
ansible-playbook -i inventaire.ini site.yml                     # changed=0 attendu
ssh -p 2222 deploy@127.0.0.1 docker run --rm hello-world       # Docker fonctionne pour deploy
ssh -p 2222 root@127.0.0.1                                      # doit être refusé
grep -r "PASSWORD\|token" --include=*.yml . | grep -v ANSIBLE_VAULT   # aucun secret en clair
~~~
<p><strong>Pour aller plus loin :</strong> un scénario Molecule par rôle (conteneur, puis vérification de l'idempotence), et un pipeline (Jenkins ou GitHub Actions) qui lance @@ansible-lint@@ et @@--check@@ à chaque pull request. Ce dépôt est l'étape « préparer l'infrastructure » du projet fil rouge DevOps.</p>`,
  practice: { title: "Montrer ton travail", body: R`<p>Dans le README : l'arborescence des rôles, la commande unique, et la sortie du second passage (@@changed=0@@). En entretien, explique pourquoi tu as choisi @@lineinfile@@ plutôt que de copier tout @@sshd_config@@, et comment le mot de passe Vault est protégé.</p>` },
  quiz: [
    { q: "Quelle preuve montre qu'un playbook est idempotent ?", options: ["Il se termine sans erreur une fois", "Le second passage affiche changed=0", "Il utilise des rôles", "Il passe ansible-lint"], answer: 1, explain: "Rien ne doit changer quand l'état est déjà celui décrit." },
    { q: "Pourquoi modifier sshd_config avec lineinfile plutôt que copier un fichier complet ?", options: ["C'est plus rapide à écrire", "On ne touche que les lignes voulues, sans écraser le reste de la configuration de la distribution", "copy est interdit pour /etc", "lineinfile chiffre le fichier"], answer: 1, explain: "Un fichier complet copié peut effacer des réglages de sécurité ajoutés par les mises à jour de la distribution." }
  ]
};

export const entretien = {
  id: "an-07", section: "Entretien", title: "Questions d'entretien Ansible", xp: 60, theoryOnly: true,
  theory: R`<p>Ansible revient dans les entretiens DevOps, cloud et administration système. Réponds à voix haute avant d'ouvrir chaque réponse.</p>
<div class="qa">
<details><summary>Qu'est-ce que l'idempotence, et comment la garantis-tu ?</summary><p>Appliquer deux fois le même playbook donne le même état, et le second passage ne change rien. Je la garantis en décrivant des états avec des modules dédiés (@@user@@, @@file@@, @@lineinfile@@, @@service@@), en limitant @@command@@ et @@shell@@ avec @@creates@@ ou @@changed_when@@, et en testant : deux passages, @@changed=0@@ au second (Molecule le fait automatiquement).</p></details>
<details><summary>Ansible, Terraform : quelle différence ?</summary><p>Terraform crée et détruit des ressources d'infrastructure (réseaux, machines, bases) et garde un état ; il est déclaratif et sait planifier une destruction. Ansible configure l'intérieur des machines existantes, sans fichier d'état, par SSH. On les combine : Terraform crée, Ansible configure (souvent via un inventaire dynamique).</p></details>
<details><summary>Comment organises-tu un projet Ansible ?</summary><p>Un inventaire par environnement (@@inventaires/prod@@, @@inventaires/staging@@) avec @@group_vars@@ et @@host_vars@@ ; un rôle par responsabilité ; des playbooks courts qui assemblent les rôles ; les secrets dans Vault ; @@ansible-lint@@ et @@--check@@ en CI ; Molecule pour tester les rôles.</p></details>
<details><summary>Comment gères-tu les secrets ?</summary><p>Ansible Vault pour chiffrer les fichiers de variables versionnés, le mot de passe Vault hors du dépôt (gestionnaire de mots de passe, credential de la CI), @@no_log: true@@ sur les tâches sensibles ; ou un coffre externe (HashiCorp Vault, AWS Secrets Manager) lu à l'exécution.</p></details>
<details><summary>Handler ou tâche « restart » ?</summary><p>Un handler ne s'exécute qu'une fois, en fin de play, et seulement si une tâche qui le notifie a changé quelque chose. Une tâche @@restarted@@ redémarre le service à chaque passage, ce qui coupe la production pour rien.</p></details>
<details><summary>Comment déployer sur 200 serveurs sans tout casser ?</summary><p>@@--check --diff@@ d'abord, puis @@serial@@ (par exemple 10 %) avec @@max_fail_percentage@@, des vérifications de santé après chaque lot (@@uri@@ sur le point de santé), le retrait du serveur du répartiteur de charge pendant son lot, et un environnement de préproduction identique.</p></details>
<details><summary>What does "agentless" mean for Ansible? (en anglais)</summary><p>Ansible doesn't need a daemon installed on managed nodes. The control node connects over SSH (or WinRM for Windows), copies small Python modules, runs them and removes them. Nothing to install, upgrade or secure on hundreds of servers, which is its main operational advantage over agent-based tools such as Puppet or Chef. The trade-off: it pushes changes, so drift is only corrected when a playbook runs, usually on a schedule or from CI.</p></details>
</div>`,
  practice: { title: "S'entraîner", body: R`<p>Choisis trois questions et réponds en deux minutes chacune, à voix haute. Puis raconte le défi « Idempotence et mode check » comme une histoire STAR : la situation (un playbook qui casse au second passage), ta tâche, ce que tu as fait, le résultat mesurable (@@changed=0@@).</p>` },
  quiz: [
    { q: "Comment tester un rôle Ansible de façon automatique ?", options: ["En le lisant attentivement", "Avec Molecule : il applique le rôle dans un conteneur, vérifie le résultat et l'idempotence", "Avec ansible-vault", "En production, sur un serveur"], answer: 1, explain: "Molecule est l'outil standard de test des rôles." },
    { q: "Ansible détecte-t-il seul la dérive de configuration en continu ?", options: ["Oui, un agent surveille chaque serveur", "Non : il corrige la dérive quand on relance le playbook (planifié ou depuis la CI) ; --check la détecte sans la corriger", "Oui, grâce à Vault", "Non, c'est impossible"], answer: 1, explain: "Modèle « push » : pas d'agent, donc pas de surveillance permanente." }
  ]
};
