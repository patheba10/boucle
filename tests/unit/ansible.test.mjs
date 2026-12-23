/* Ansible simulé, ajouts du module F3 : rôles, vars_files, Vault, ansible-galaxy init, no_log, outLacks. */
import test from "node:test";
import assert from "node:assert/strict";
import { createShell } from "../../public/assets/js/lib/shell/shell.js";
import { vaultEncrypt, vaultDecrypt, isVault } from "../../public/assets/js/lib/ansible/ansible.js";
import { runScriptTests } from "../../public/assets/js/lib/shterm.js";

const A = "/home/eleve/ansible";
const monde = (files = {}) => createShell({ files: { [A + "/inventaire.ini"]: "[web]\nlocalhost ansible_connection=local\n", ...files }, commands: ["#apt install -y ansible-core"], cwd: A });
const run = (sh, c) => sh.run(c);

test("Vault : chiffrement réversible, en-tête d'Ansible, mauvais mot de passe refusé", () => {
  const c = vaultEncrypt("db_password: x\n", "secret");
  assert.ok(isVault(c));
  assert.match(c, /^\$ANSIBLE_VAULT;1\.1;AES256\n[0-9a-f\n]+$/);
  assert.ok(!c.includes("db_password"));
  assert.equal(vaultDecrypt(c, "secret"), "db_password: x\n");
  assert.throws(() => vaultDecrypt(c, "autre"), /Decryption failed/);
  assert.ok(c.split("\n").slice(1, -1).every((l) => l.length <= 80));
});

test("ansible-vault : encrypt, view, decrypt, erreurs", () => {
  const sh = monde({ [A + "/s.yml"]: "token: abc\n", [A + "/.pw"]: "motdepasse\n", [A + "/.faux"]: "nope\n" });
  assert.match(run(sh, "ansible-vault encrypt s.yml").err, /A vault password must be specified/);
  const e = run(sh, "ansible-vault encrypt s.yml --vault-password-file .pw");
  assert.equal(e.code, 0); assert.match(e.err, /Encryption successful/);
  assert.match(run(sh, "head -1 s.yml").out, /^\$ANSIBLE_VAULT/);
  assert.match(run(sh, "ansible-vault encrypt s.yml --vault-password-file .pw").err, /already encrypted/);
  assert.equal(run(sh, "ansible-vault view s.yml --vault-password-file .pw").out, "token: abc\n");
  assert.match(run(sh, "ansible-vault view s.yml --vault-password-file .faux").err, /Decryption failed/);
  assert.match(run(sh, "ansible-vault edit s.yml --vault-password-file .pw").err, /pas simulé/);
  run(sh, "ansible-vault decrypt s.yml --vault-password-file .pw");
  assert.equal(run(sh, "cat s.yml").out, "token: abc\n");
});

test("ansible-galaxy init : structure d'un rôle", () => {
  const sh = monde();
  assert.match(run(sh, "ansible-galaxy init roles/web").out, /Role roles\/web was created successfully/);
  assert.equal(run(sh, "ls roles/web").out.trim().split(/\s+/).sort().join(" "), "README.md defaults files handlers meta tasks templates tests vars");
  assert.match(run(sh, "cat roles/web/tasks/main.yml").out, /tasks file for/);
  assert.match(run(sh, "ansible-galaxy init roles/web").err, /already exists/);
  assert.match(run(sh, "ansible-galaxy install geerlingguy.docker").err, /seulement/);
});

const ROLE = {
  [A + "/site.yml"]: "- hosts: web\n  become: true\n  vars:\n    port: 8080\n  roles:\n    - role: web\n      vars:\n        titre: Surcharge\n  tasks:\n    - name: Fin\n      ansible.builtin.debug:\n        msg: \"{{ titre }} {{ port }} {{ couleur }}\"\n",
  [A + "/roles/web/defaults/main.yml"]: "titre: Défaut\nport: 80\ncouleur: bleu\n",
  [A + "/roles/web/tasks/main.yml"]: "- name: Page\n  ansible.builtin.template:\n    src: page.j2\n    dest: /tmp/page.html\n  notify: Signal\n",
  [A + "/roles/web/handlers/main.yml"]: "- name: Signal\n  ansible.builtin.debug:\n    msg: handler du rôle\n",
  [A + "/roles/web/templates/page.j2"]: "{{ titre }} sur {{ port }}\n"
};

test("rôles : tâches préfixées, gabarits du rôle, priorité des variables, handlers, idempotence", () => {
  const sh = monde(ROLE);
  const r = run(sh, "ansible-playbook -i inventaire.ini site.yml");
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /TASK \[web : Page\]/);
  assert.match(r.out, /RUNNING HANDLER \[web : Signal\]/);
  assert.match(r.out, /"msg": "Surcharge 8080 bleu"/);
  assert.equal(run(sh, "cat /tmp/page.html").out, "Surcharge sur 8080\n");
  assert.ok(r.out.indexOf("web : Page") < r.out.indexOf("TASK [Fin]"), "les tâches des rôles passent avant tasks");
  const r2 = run(sh, "ansible-playbook -i inventaire.ini site.yml");
  assert.match(r2.out, /changed=0/);
  assert.doesNotMatch(r2.out, /RUNNING HANDLER/);
  const absent = monde({ [A + "/site.yml"]: "- hosts: web\n  roles:\n    - inconnu\n" });
  assert.match(run(absent, "ansible-playbook -i inventaire.ini site.yml").err, /the role 'inconnu' was not found in \/home\/eleve\/ansible\/roles/);
});

test("vars_files chiffré : refus sans mot de passe, déchiffrement avec, no_log masque le secret", () => {
  const sh = monde({
    [A + "/secrets.yml"]: vaultEncrypt("mdp: Sup3r\n", "pw"), [A + "/.pw"]: "pw\n",
    [A + "/site.yml"]: "- hosts: web\n  become: true\n  vars_files: [secrets.yml]\n  tasks:\n    - name: Secret\n      ansible.builtin.copy:\n        content: \"{{ mdp }}\"\n        dest: /etc/mdp\n        mode: \"0600\"\n      no_log: true\n    - name: Échec masqué\n      ansible.builtin.command: false {{ mdp }}\n      no_log: true\n      ignore_errors: true\n"
  });
  assert.match(run(sh, "ansible-playbook -i inventaire.ini site.yml").err, /Attempting to decrypt but no vault secrets found/);
  const r = run(sh, "ansible-playbook -i inventaire.ini site.yml --vault-password-file .pw -v");
  assert.equal(r.code, 0, r.err);
  assert.equal(run(sh, "sudo cat /etc/mdp").out, "Sup3r");
  assert.match(run(sh, "cat /etc/mdp").err, /Permission denied/, "0600 : illisible sans root");
  assert.doesNotMatch(r.out, /Sup3r/);
  assert.match(r.out, /censored/);
  const manque = monde({ [A + "/site.yml"]: "- hosts: web\n  vars_files: [absent.yml]\n  tasks: []\n" });
  assert.match(run(manque, "ansible-playbook -i inventaire.ini site.yml").err, /vars file absent\.yml was not found/);
});

test("tests de script : outLacks refuse une sortie qui contient un secret", () => {
  const ch = { file: "/home/eleve/s.sh", tests: [{ label: "pas de secret", outLacks: ["S3cret"] }] };
  assert.equal(runScriptTests(ch, "echo ok")[0].ok, true);
  const r = runScriptTests(ch, "echo S3cret")[0];
  assert.equal(r.ok, false); assert.match(r.detail, /la sortie affiche « S3cret »/);
});
