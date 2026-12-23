"""Écrit la fiche du modèle (model card) à partir de ce que l'entraînement a produit : FICHE_MODELE.md."""
import json

SECTIONS = ["Détails du modèle", "Usage prévu", "Hors du champ", "Données", "Performances", "Analyse par groupe",
            "Limites connues", "Surveillance", "Contact et décisions"]


def ecrire_fiche(fiche, metriques):
    g = metriques["groupes_age"]
    jeunes, autres = g["moins de 25 ans"], g["25 ans et plus"]
    ratio = jeunes["taux_accord"] / autres["taux_accord"]
    lignes = [
        f"# Fiche du modèle {fiche['version']}",
        "## Détails du modèle",
        f"Régression logistique (scikit-learn {fiche['scikit-learn']}) dans un pipeline avec sa préparation ; "
        f"refus si la probabilité de défaut dépasse {fiche['seuil']:.4f} (coût 5 pour un mauvais payeur accepté, "
        f"1 pour un bon client refusé). Données : empreinte MD5 {fiche['donnees_md5']}.",
        "## Usage prévu",
        "Aide à la décision pour des demandes de crédit à la consommation de particuliers, avec une personne qui "
        "revoit tout refus contesté.",
        "## Hors du champ",
        "Crédit aux entreprises, crédit immobilier, décision sans possibilité de révision humaine, toute population "
        "différente de celle des données (autre pays, autre époque).",
        "## Données",
        "German Credit (Statlog, UCI), 1 000 crédits accordés dans une banque du sud de l'Allemagne en 1973-1975, "
        "mauvais payeurs surreprésentés ; 800 pour l'apprentissage, 200 mis de côté pour le test. Variables exclues "
        "par la politique de crédit : téléphone, âge, situation personnelle, nationalité.",
        "## Performances",
        f"Coût moyen par dossier : {metriques['cout_validation']:.3f} en validation croisée, "
        f"{metriques['cout_test']:.3f} sur le test (200 dossiers, intervalle large), contre "
        f"{metriques['cout_tout_refuser']:.3f} pour la règle « tout refuser ».",
        "## Analyse par groupe",
        f"Taux d'accord : {jeunes['taux_accord']:.1%} pour les moins de 25 ans ({jeunes['n']} dossiers), "
        f"{autres['taux_accord']:.1%} pour les autres ({autres['n']}) ; ratio {ratio:.2f}. Bons clients acceptés : "
        f"{jeunes['accord_bons_clients']:.1%} contre {autres['accord_bons_clients']:.1%}. Le taux de défaut réel est "
        "plus élevé chez les moins de 25 ans dans ces données ; l'écart est documenté et suivi, et sa correction "
        "éventuelle relève de la conformité.",
        "## Limites connues",
        "Données anciennes et peu nombreuses ; codage erroné de plusieurs variables du jeu Statlog (Grömping, 2019), "
        "dont la variable qui mêle sexe et situation familiale : aucune analyse par sexe n'est possible ; étiquettes "
        "observées seulement pour les crédits accordés.",
        "## Surveillance",
        "Journal JSON par requête ; PSI par variable chaque mois (alerte au-delà de 0,25 trois fenêtres de suite) ; "
        "calibration par cohorte d'octroi avec intervalle de Wilson ; taux d'accord par tranche d'âge.",
        "## Contact et décisions",
        "Équipe responsable du modèle ; toute mise en production passe par la porte de qualité de la CI.",
    ]
    return "\n\n".join(lignes) + "\n"


if __name__ == "__main__":
    with open("modele.json") as f, open("metriques.json") as g:
        texte = ecrire_fiche(json.load(f), json.load(g))
    with open("FICHE_MODELE.md", "w") as f:
        f.write(texte)
    print(texte)
