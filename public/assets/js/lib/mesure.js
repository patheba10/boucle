/* Mesure d'usage anonyme avec Vercel Web Analytics (audit #23). Active seulement sur le site publié par Vercel ; jamais
   sur GitHub Pages, en local, ni quand le navigateur demande de ne pas être suivi. Pas de cookie, pas d'identifiant.
   Le site navigue par le fragment d'URL (#py-04), que Vercel ne suit pas : chaque page est signalée ici, sous la forme
   /py-04. L'adresse réelle n'est jamais envoyée : au retour d'une connexion, son fragment contient un jeton. */

const SCRIPT = "/_vercel/insights/script.js";   // servi par Vercel, sur le même domaine (la CSP n'admet que 'self')
const HOTES = ["boucle-two.vercel.app", "boucle-demba6.vercel.app"];

export function mesureActive(hote, nav) {
  return HOTES.includes(hote) && nav.doNotTrack !== "1" && nav.globalPrivacyControl !== true;
}

/** Démarre la mesure et renvoie la fonction qui signale une page (sans effet si la mesure est inactive).
    connue(route) dit si la route est une page du site ; toute autre valeur est comptée comme « /autre ». */
export function demarrerMesure(connue, { fenetre = window, doc = document } = {}) {
  if (!mesureActive(fenetre.location.hostname, fenetre.navigator)) return () => {};
  let chemin = "/";
  fenetre.va = fenetre.va || function (...params) { (fenetre.vaq = fenetre.vaq || []).push(params); };
  fenetre.va("beforeSend", (evenement) => ({ ...evenement, url: fenetre.location.origin + chemin }));
  const script = doc.createElement("script");
  script.src = SCRIPT; script.defer = true; script.dataset.disableAutoTrack = "1";
  doc.head.appendChild(script);
  let derniere = null;
  return (route) => {
    if (route === derniere) return;             // la page se redessine sans changer (défi vérifié, thème…)
    derniere = route;
    chemin = route === "home" ? "/" : connue(route) ? "/" + route : "/autre";
    fenetre.va("pageview", { route: chemin, path: chemin });
  };
}
