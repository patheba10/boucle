/* Cours Jenkins : outils partagés.
   R : comme String.raw, mais « €{ » devient « ${ ». Les Jenkinsfile contiennent des ${…} (interpolation Groovy)
   qu'un gabarit JavaScript interpréterait : on les écrit €{…} dans le contenu. */
export const R = (s, ...v) => String.raw(s, ...v).replace(/€\{/g, "${");
