/* Cours « Ansible » (module F3) : configuration de serveurs avec Ansible, dans le terminal Linux simulé
   (lib/ansible/) ; inventaires, playbooks, gabarits, rôles, idempotence, Vault. Les leçons ex-08 à ex-10
   viennent de l'ancien cours « Exploitation » : leurs identifiants ne changent pas (progression conservée). */
import historique from "./exploitation/ansible.js";
import { aQuoiCaSert, roles, idempotence, vault, pieges, miniProjet, entretien } from "./ansible/module.js";

const garde = (ids) => historique.filter((l) => ids.includes(l.id));

export default {
  id: "ansible", route: "ansible", badge: "AN", name: "Ansible", tag: "hosts: web", lang: "sh",
  blurb: "Configurer des serveurs par le code : inventaires, playbooks, gabarits et handlers, rôles réutilisables, idempotence, mode check et secrets chiffrés avec Vault.",
  note: "Le terminal simule une machine Ubuntu sur laquelle Ansible s'applique pour de vrai (connexion locale) : paquets installés, fichiers déposés, services démarrés. Chaque défi relance ton playbook pour vérifier qu'un second passage ne change rien.",
  lessons: [aQuoiCaSert, ...garde(["ex-08", "ex-09", "ex-10"]), roles, idempotence, vault, pieges, miniProjet, entretien]
};
