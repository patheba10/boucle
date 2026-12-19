/* Cours Rust : en pratique (tests, modules et Cargo ; concurrence ; pièges ; mini-projet ; entretien). Les extraits
   de threads sont en norun : minirust n'a pas de threads. */
const R = String.raw;

export default [
  {
    id: "rs-13", section: "En pratique", title: "Modules, tests et Cargo", xp: 110, lang: "rust",
    theory: R`<p><strong>Les modules</strong> rangent le code et décident de ce qui est visible. Tout est <em>privé</em> par défaut ; @@pub@@ rend public. On désigne un élément par son chemin @@module::nom@@, et @@use@@ crée un raccourci.</p>
~~~rust
mod banque {
    pub struct Compte {
        pub titulaire: String,
        solde: i64,                       // privé : on ne le modifie que par les méthodes
    }

    impl Compte {
        pub fn ouvrir(titulaire: &str) -> Compte {
            Compte { titulaire: titulaire.to_string(), solde: 0 }
        }
        pub fn deposer(&mut self, montant: i64) {
            if montant > 0 {
                self.solde += montant;
            }
        }
        pub fn solde(&self) -> i64 {
            self.solde
        }
    }
}

use banque::Compte;

fn main() {
    let mut c = Compte::ouvrir("Ousmane");
    c.deposer(500);
    c.deposer(-80);                       // refusé par la méthode
    println!("{} : {}", c.titulaire, c.solde());
}
~~~
<p>Dans un projet, chaque module peut avoir son fichier : @@mod banque;@@ dans @@main.rs@@ charge @@src/banque.rs@@.</p>
<p><strong>Les tests</strong> sont dans le même fichier que le code, dans un module @@tests@@ compilé seulement par @@cargo test@@. Chaque fonction marquée @@#[test]@@ est un test ; @@assert_eq!@@ compare et affiche les deux valeurs en cas d'échec.</p>
~~~rust
fn pgcd(a: u64, b: u64) -> u64 {
    if b == 0 { a } else { pgcd(b, a % b) }
}

fn main() {
    println!("{}", pgcd(84, 36));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cas_simples() {
        assert_eq!(pgcd(84, 36), 12);
        assert_eq!(pgcd(7, 0), 7);
    }

    #[test]
    #[should_panic]
    fn indice_invalide() {
        let v: Vec<u64> = Vec::new();
        let _ = v[0];
    }
}
~~~
<h3>Cargo au quotidien</h3>
~~~text
cargo new mon_outil          créer un projet (binaire) ; --lib pour une bibliothèque
cargo run                    compiler en debug et exécuter
cargo build --release        compiler optimisé (target/release/)
cargo test                   lancer les tests (et les exemples de la documentation)
cargo check                  vérifier sans produire de binaire : le plus rapide
cargo fmt                    formater le code
cargo clippy                 linter : des centaines de conseils de style et de bugs
cargo add serde              ajouter une dépendance (une crate de crates.io)
cargo doc --open             générer la documentation du projet et des dépendances
~~~
<p>Les dépendances sont déclarées dans @@Cargo.toml@@ et leurs versions exactes figées dans @@Cargo.lock@@ (à versionner pour une application). En CI : @@cargo fmt --check@@, @@cargo clippy -- -D warnings@@ et @@cargo test@@.</p>`,
    quiz: [
      { q: "Un champ de structure sans pub dans un module : qui peut le lire ?", options: ["Tout le monde", "Seulement le code de ce module (et de ses sous-modules)", "Personne", "Seulement les tests"], answer: 1, explain: "La visibilité est privée par défaut ; c'est ce qui permet de protéger un invariant (le solde)." },
      { q: "Quelle commande vérifie le code le plus vite, sans produire de binaire ?", options: ["cargo run", "cargo build --release", "cargo check", "cargo doc"], answer: 2, explain: "cargo check fait l'analyse complète (types, emprunts) sans générer de code machine." }
    ],
    challenge: {
      prompt: R`<p>Complète le module @@temperature@@ : rends publiques les fonctions @@celsius_vers_fahrenheit@@ et @@classer@@, et écris @@classer(c: f64) -> &'static str@@ : @@"gel"@@ sous 0, @@"froid"@@ sous 15, @@"doux"@@ sous 25, sinon @@"chaud"@@. La fonction @@arrondir@@ reste privée.</p>`,
      starter: R`mod temperature {
    fn arrondir(x: f64) -> f64 {
        (x * 10.0).round() / 10.0
    }

    fn celsius_vers_fahrenheit(c: f64) -> f64 {
        arrondir(c * 9.0 / 5.0 + 32.0)
    }
}
`,
      solution: R`mod temperature {
    fn arrondir(x: f64) -> f64 {
        (x * 10.0).round() / 10.0
    }

    pub fn celsius_vers_fahrenheit(c: f64) -> f64 {
        arrondir(c * 9.0 / 5.0 + 32.0)
    }

    pub fn classer(c: f64) -> &'static str {
        if c < 0.0 {
            "gel"
        } else if c < 15.0 {
            "froid"
        } else if c < 25.0 {
            "doux"
        } else {
            "chaud"
        }
    }
}
`,
      tests: R`use temperature::classer;

fn main() {
    for c in [-12.5, 3.0, 21.0, 31.4] {
        println!("{c} °C = {} °F, {}", temperature::celsius_vers_fahrenheit(c), classer(c));
    }
}`,
      expected: "-12.5 °C = 9.5 °F, gel\n3 °C = 37.4 °F, froid\n21 °C = 69.8 °F, doux\n31.4 °C = 88.5 °F, chaud\n",
      hint: "Ajoute pub devant fn celsius_vers_fahrenheit et devant ta nouvelle fn classer. arrondir peut rester privée : elle est appelée depuis le module lui-même."
    }
  },
  {
    id: "rs-14", section: "En pratique", title: "Concurrence sans peur", xp: 90, theoryOnly: true,
    theory: R`<p>Les règles de possession valent aussi entre threads, et c'est là qu'elles paient le plus : une <strong>course de données</strong> (deux threads qui accèdent à la même donnée, dont au moins un en écriture, sans synchronisation) est une erreur de <em>compilation</em>. En C++, c'est un bug intermittent qu'on cherche des jours.</p>
<p><strong>Lancer des threads.</strong> @@thread::spawn@@ prend une closure @@move@@ : le thread doit posséder ce qu'il utilise, car il peut vivre plus longtemps que la fonction qui l'a lancé. @@join()@@ attend sa fin et récupère son résultat.</p>
~~~rust norun
use std::thread;

fn main() {
    let donnees = vec![1, 2, 3, 4, 5, 6];
    let (gauche, droite) = donnees.split_at(3);
    let (g, d) = (gauche.to_vec(), droite.to_vec());
    let t1 = thread::spawn(move || g.iter().sum::<i32>());
    let t2 = thread::spawn(move || d.iter().sum::<i32>());
    println!("{}", t1.join().unwrap() + t2.join().unwrap());   // 21
}
~~~
<p><strong>Partager une donnée modifiable</strong> : @@Arc@@ (un compteur de références utilisable entre threads) autour d'un @@Mutex@@ (un verrou). @@lock()@@ rend un accès exclusif, relâché automatiquement à la fin de la portée : impossible d'oublier de déverrouiller.</p>
~~~rust norun
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let compteur = Arc::new(Mutex::new(0));
    let mut fils = vec![];
    for _ in 0..8 {
        let c = Arc::clone(&compteur);
        fils.push(thread::spawn(move || {
            for _ in 0..1000 {
                *c.lock().unwrap() += 1;
            }
        }));
    }
    for f in fils {
        f.join().unwrap();
    }
    println!("{}", *compteur.lock().unwrap());   // toujours 8000
}
~~~
<p>Sans @@Mutex@@ (avec un simple @@Arc<i32>@@ modifié), le code ne compile pas. Sans @@Arc@@ (@@Rc@@, plus léger), non plus : @@Rc@@ n'implémente pas le trait @@Send@@, qui marque ce qui peut passer d'un thread à l'autre. Ce sont ces deux traits, @@Send@@ et @@Sync@@, que le compilateur vérifie.</p>
<p><strong>Communiquer par messages</strong> plutôt que partager : un canal @@mpsc@@ (plusieurs producteurs, un consommateur).</p>
~~~rust norun
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    for id in 0..3 {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send(format!("capteur {id} prêt")).unwrap();
        });
    }
    drop(tx);                          // le canal se ferme quand tous les émetteurs ont disparu
    for message in rx {
        println!("{message}");
    }
}
~~~
<p><strong>Pour aller plus loin</strong> : @@rayon@@ parallélise un itérateur en changeant @@iter()@@ en @@par_iter()@@ ; @@tokio@@ est le moteur asynchrone (@@async@@ / @@await@@) des serveurs web et des outils réseau (axum, reqwest). Ce cours ne les exécute pas : essaie-les avec @@cargo add rayon@@ sur ta machine.</p>`,
    quiz: [
      { q: "Pourquoi thread::spawn exige-t-il une closure move ?", options: ["Pour aller plus vite", "Le thread peut survivre à la fonction : il doit posséder ses données, pas les emprunter", "move est facultatif", "Pour copier les données"], answer: 1, explain: "Une référence vers une variable locale pourrait devenir invalide pendant que le thread tourne." },
      { q: "Huit threads incrémentent un compteur partagé. Quel type utiliser ?", options: ["Rc<i32>", "Arc<Mutex<i32>>", "&mut i32", "Box<i32>"], answer: 1, explain: "Arc pour partager entre threads, Mutex pour modifier un à la fois. Les autres choix ne compilent pas." },
      { q: "Que garantit Rust sur les courses de données ?", options: ["Rien", "Qu'un programme qui compile (sans unsafe) n'en a pas", "Qu'elles sont détectées à l'exécution", "Qu'il n'y a jamais d'interblocage"], answer: 1, explain: "Les courses de données sont exclues à la compilation. Un interblocage (deux verrous pris dans des ordres différents) reste possible." }
    ]
  },
  {
    id: "rs-15", section: "En pratique", title: "Pièges et erreurs classiques", xp: 80, theoryOnly: true,
    theory: R`<p>Les erreurs que tout le monde rencontre en apprenant Rust, avec le code de l'erreur et le réflexe pour la corriger. Lis le message du compilateur jusqu'au bout : il propose souvent la correction (« help: … »).</p>
<h3>1. Utiliser une valeur après l'avoir donnée (E0382)</h3>
~~~rust erreur
fn afficher(v: Vec<i32>) {
    println!("{:?}", v);
}

fn main() {
    let v = vec![1, 2, 3];
    afficher(v);
    println!("{}", v.len());
}
~~~
<p>Réflexe : la fonction n'a besoin que de lire, donc @@fn afficher(v: &[i32])@@ et @@afficher(&v)@@. @@clone()@@ marche aussi, mais copie tout.</p>
<h3>2. Modifier une collection pendant qu'on la parcourt (E0502)</h3>
~~~rust erreur
fn main() {
    let mut taches = vec![String::from("lire"), String::from("coder")];
    for t in &taches {
        if t == "coder" {
            taches.push(String::from("tester"));
        }
    }
    println!("{:?}", taches);
}
~~~
<p>Réflexe : collecter d'abord ce qu'il faut ajouter dans un autre @@Vec@@, puis l'ajouter après la boucle ; ou parcourir par indice (@@for i in 0..taches.len()@@).</p>
<h3>3. Renvoyer une référence vers une variable locale (E0106 ou E0515)</h3>
<p>Réflexe : renvoyer la valeur possédée (@@String@@, @@Vec@@), pas une référence. Vu dans la leçon sur les durées de vie.</p>
<h3>4. Mélanger les types numériques (E0308, E0277)</h3>
~~~rust erreur
fn main() {
    let v = vec![10, 20, 30];
    let i: i32 = 1;
    println!("{}", v[i]);
}
~~~
<p>Réflexe : un indice est un @@usize@@ ; @@v[i as usize]@@, ou mieux, déclarer @@i@@ en @@usize@@ dès le départ.</p>
<h3>5. Le point-virgule de trop (E0308)</h3>
<p>@@fn carre(x: i32) -> i32 { x * x; }@@ renvoie @@()@@. Le compilateur dit « remove this semicolon ».</p>
<h3>6. Oublier mut (E0596, E0384)</h3>
~~~rust erreur
fn main() {
    let liste = Vec::new();
    liste.push(1);
    println!("{:?}", liste);
}
~~~
<h3>7. unwrap() partout</h3>
<p>Le programme compile, puis panique en production sur la première saisie inattendue. Réflexe : @@?@@ dans les fonctions qui renvoient un @@Result@@, @@match@@ ou @@unwrap_or@@ ailleurs ; @@expect("raison")@@ seulement quand l'échec est vraiment impossible.</p>
<h3>8. Couper une chaîne au milieu d'un caractère (panique)</h3>
~~~rust erreur
fn main() {
    let ville = "Montréal";
    println!("{}", &ville[0..6]);
}
~~~
<p>« é » prend deux octets : l'indice 6 tombe au milieu. Réflexe : @@ville.chars().take(6).collect::<String>()@@.</p>
<h3>9. Se battre avec le borrow checker</h3>
<p>Quand une structure de données résiste (graphe, liste doublement chaînée, données partagées entre plusieurs propriétaires), ce n'est pas un échec : on change de représentation. Des indices dans un @@Vec@@ au lieu de références, @@Rc<RefCell<T>>@@ pour une possession partagée, ou une crate qui l'a déjà fait. Et on évite @@unsafe@@ tant qu'on n'en comprend pas toutes les règles.</p>`,
    quiz: [
      { q: "Le compilateur refuse v.push(x) dans un for x in &v. Quelle correction est la bonne ?", options: ["Ajouter unsafe", "Collecter les ajouts dans un autre Vec et les ajouter après la boucle", "Mettre v en static", "Utiliser clone() sur chaque élément"], answer: 1, explain: "On ne modifie pas une collection pendant qu'on l'emprunte pour la parcourir : on sépare lecture et écriture." },
      { q: "Pourquoi &\"Montréal\"[0..6] panique-t-il ?", options: ["La chaîne est trop courte", "L'indice 6 tombe au milieu du é, qui fait deux octets", "Les tranches de texte sont interdites", "Il faut 0..=6"], answer: 1, explain: "Les indices de &str comptent des octets, et la coupe doit tomber entre deux caractères." }
    ]
  },
  {
    id: "rs-16", section: "En pratique", title: "Mini-projet : un gestionnaire de tâches", xp: 180, lang: "rust",
    theory: R`<p>On assemble tout le cours dans un petit programme : un gestionnaire de tâches piloté par des commandes texte, comme le serait un outil en ligne de commande.</p>
~~~text
ajouter Écrire le rapport      → tâche 1 ajoutée
ajouter Réviser Rust           → tâche 2 ajoutée
fait 1                         → tâche 1 terminée
lister                         → [x] 1 Écrire le rapport
                                 [ ] 2 Réviser Rust
supprimer 7                    → erreur : tâche 7 introuvable
~~~
<p>Ce que chaque partie mobilise :</p>
<ul><li>une @@enum Commande@@ qui décrit les commandes valides, et une fonction @@analyser(ligne) -> Result<Commande, String>@@ : toute saisie invalide devient une erreur explicite, pas une panique ;</li>
<li>une @@struct Gestionnaire@@ qui possède les tâches (un @@Vec<Tache>@@) et le prochain identifiant ; ses méthodes prennent @@&mut self@@ pour modifier et @@&self@@ pour lister ;</li>
<li>@@match@@ exhaustif sur la commande : ajouter une commande au programme obligera à la traiter partout ;</li>
<li>les itérateurs (@@iter().position(…)@@, @@iter_mut().find(…)@@, @@retain@@) pour retrouver une tâche par son numéro.</li></ul>
<p>Sur ta machine, ajoute une boucle qui lit l'entrée standard (@@std::io::stdin().lines()@@) et la sauvegarde dans un fichier (@@std::fs::write@@), et tu as un vrai outil : @@cargo build --release@@ produit un exécutable autonome.</p>`,
    quiz: [
      { q: "Pourquoi analyser renvoie-t-elle Result<Commande, String> plutôt que de paniquer ?", options: ["C'est plus rapide", "Une saisie invalide est une erreur prévue : l'appelant l'affiche et continue", "panic! est interdit", "Pour éviter clone"], answer: 1, explain: "Une faute de frappe de l'utilisateur ne doit pas arrêter le programme." }
    ],
    challenge: {
      prompt: R`<p>Complète @@analyser@@ et @@Gestionnaire::executer@@. Les commandes : @@ajouter <titre>@@, @@fait <n>@@, @@supprimer <n>@@, @@lister@@. Messages attendus : @@tâche N ajoutée@@, @@tâche N terminée@@, @@tâche N supprimée@@, et pour lister une ligne par tâche (@@[x]@@ ou @@[ ]@@, le numéro, le titre) ou @@aucune tâche@@. Erreurs : @@commande inconnue : …@@, @@titre manquant@@, @@numéro invalide : …@@, @@tâche N introuvable@@. Les numéros ne sont jamais réutilisés.</p>`,
      starter: R`#[derive(Debug, PartialEq)]
enum Commande {
    Ajouter(String),
    Fait(u32),
    Supprimer(u32),
    Lister,
}

struct Tache {
    id: u32,
    titre: String,
    faite: bool,
}

struct Gestionnaire {
    taches: Vec<Tache>,
    prochain: u32,
}

fn analyser(ligne: &str) -> Result<Commande, String> {
    todo!()
}

impl Gestionnaire {
    fn new() -> Self {
        Gestionnaire { taches: Vec::new(), prochain: 1 }
    }

    fn executer(&mut self, c: Commande) -> Result<String, String> {
        todo!()
    }
}
`,
      solution: R`#[derive(Debug, PartialEq)]
enum Commande {
    Ajouter(String),
    Fait(u32),
    Supprimer(u32),
    Lister,
}

struct Tache {
    id: u32,
    titre: String,
    faite: bool,
}

struct Gestionnaire {
    taches: Vec<Tache>,
    prochain: u32,
}

fn numero(texte: &str) -> Result<u32, String> {
    texte.trim().parse::<u32>().map_err(|_| format!("numéro invalide : {}", texte.trim()))
}

fn analyser(ligne: &str) -> Result<Commande, String> {
    let ligne = ligne.trim();
    let (mot, reste) = match ligne.split_once(' ') {
        Some((m, r)) => (m, r.trim()),
        None => (ligne, ""),
    };
    match mot {
        "ajouter" if reste.is_empty() => Err(String::from("titre manquant")),
        "ajouter" => Ok(Commande::Ajouter(reste.to_string())),
        "fait" => Ok(Commande::Fait(numero(reste)?)),
        "supprimer" => Ok(Commande::Supprimer(numero(reste)?)),
        "lister" => Ok(Commande::Lister),
        _ => Err(format!("commande inconnue : {mot}")),
    }
}

impl Gestionnaire {
    fn new() -> Self {
        Gestionnaire { taches: Vec::new(), prochain: 1 }
    }

    fn executer(&mut self, c: Commande) -> Result<String, String> {
        match c {
            Commande::Ajouter(titre) => {
                let id = self.prochain;
                self.prochain += 1;
                self.taches.push(Tache { id, titre, faite: false });
                Ok(format!("tâche {id} ajoutée"))
            }
            Commande::Fait(id) => match self.taches.iter_mut().find(|t| t.id == id) {
                Some(t) => {
                    t.faite = true;
                    Ok(format!("tâche {id} terminée"))
                }
                None => Err(format!("tâche {id} introuvable")),
            },
            Commande::Supprimer(id) => match self.taches.iter().position(|t| t.id == id) {
                Some(i) => {
                    self.taches.remove(i);
                    Ok(format!("tâche {id} supprimée"))
                }
                None => Err(format!("tâche {id} introuvable")),
            },
            Commande::Lister => {
                if self.taches.is_empty() {
                    return Ok(String::from("aucune tâche"));
                }
                let lignes: Vec<String> = self
                    .taches
                    .iter()
                    .map(|t| format!("[{}] {} {}", if t.faite { "x" } else { " " }, t.id, t.titre))
                    .collect();
                Ok(lignes.join("\n"))
            }
        }
    }
}
`,
      tests: R`fn main() {
    let script = [
        "lister",
        "ajouter Écrire le rapport",
        "ajouter Réviser Rust",
        "fait 1",
        "ajouter",
        "fait deux",
        "supprimer 7",
        "dormir 8h",
        "supprimer 1",
        "ajouter Préparer l'entretien",
        "lister",
    ];
    let mut g = Gestionnaire::new();
    for ligne in script {
        let reponse = analyser(ligne).and_then(|c| g.executer(c));
        match reponse {
            Ok(texte) => println!("{texte}"),
            Err(e) => println!("erreur : {e}"),
        }
    }
    println!("{:?}", analyser("  fait 3 "));
}`,
      expected: "aucune tâche\ntâche 1 ajoutée\ntâche 2 ajoutée\ntâche 1 terminée\nerreur : titre manquant\nerreur : numéro invalide : deux\nerreur : tâche 7 introuvable\nerreur : commande inconnue : dormir\ntâche 1 supprimée\ntâche 3 ajoutée\n[ ] 2 Réviser Rust\n[ ] 3 Préparer l'entretien\nOk(Fait(3))\n",
      hint: "ligne.trim().split_once(' ') sépare le mot de commande du reste. Un match sur le mot, avec une garde \"ajouter\" if reste.is_empty(). Dans executer, iter_mut().find(|t| t.id == id) pour marquer une tâche, iter().position(…) puis remove(i) pour la supprimer."
    }
  },
  {
    id: "rs-17", section: "En pratique", title: "Questions d'entretien : Rust", xp: 80, theoryOnly: true,
    theory: R`<p>Les questions qui reviennent pour un poste où Rust est demandé (infrastructure, outils, embarqué, blockchain). Réponds à voix haute avant d'ouvrir.</p>
<div class="qa">
<details><summary>Qu'est-ce que la possession, et que se passe-t-il quand on affecte une String à une autre variable ?</summary><p>Chaque valeur a un propriétaire unique ; à la fin de sa portée, la valeur est libérée (drop). Affecter une String la déplace : l'en-tête (pointeur, longueur, capacité) est copié, l'ancienne variable est invalidée, et le texte n'est libéré qu'une fois. Les types Copy (entiers, bool, char…) sont copiés à la place.</p></details>
<details><summary>Énoncez les règles du borrow checker.</summary><p>À tout instant, soit plusieurs références partagées &T, soit une seule référence mutable &mut T ; et une référence ne vit jamais plus longtemps que la valeur. Les emprunts durent jusqu'à leur dernière utilisation (NLL). Ça exclut les lectures après libération et les courses de données à la compilation.</p></details>
<details><summary>String ou &str ? Vec<T> ou &[T] ?</summary><p>String et Vec possèdent leurs données (sur le tas) et peuvent grandir ; &str et &[T] sont des vues empruntées. En paramètre, on préfère &str et &[T] : ils acceptent plus de choses et ne prennent pas la possession.</p></details>
<details><summary>À quoi servent les durées de vie ('a) ?</summary><p>À relier la validité des références entre elles, surtout quand une fonction reçoit plusieurs références et en renvoie une, ou quand une structure garde une référence. Elles ne changent pas l'exécution : elles décrivent des contraintes que le compilateur vérifie. L'élision les rend implicites dans la plupart des cas.</p></details>
<details><summary>Option et Result : pourquoi pas null et des exceptions ?</summary><p>L'absence et l'échec sont dans le type, donc impossibles à ignorer : le compilateur oblige à traiter None et Err. L'opérateur ? propage l'erreur sans code répétitif. panic! reste pour les bugs, pas pour les erreurs prévues.</p></details>
<details><summary>Box, Rc, Arc, RefCell, Mutex : quand utiliser quoi ?</summary><p>Box : une valeur sur le tas avec un seul propriétaire (types récursifs, objets trait). Rc : plusieurs propriétaires dans un thread ; Arc : la même chose entre threads (compteur atomique). RefCell : mutabilité intérieure vérifiée à l'exécution, dans un thread ; Mutex ou RwLock : son équivalent entre threads. Combinaisons classiques : Rc<RefCell<T>>, Arc<Mutex<T>>.</p></details>
<details><summary>Que sont Send et Sync ?</summary><p>Deux traits marqueurs. Send : le type peut être déplacé vers un autre thread. Sync : il peut être partagé par référence entre threads (&T est Send). Rc n'est ni l'un ni l'autre, d'où l'erreur si on l'envoie dans un thread ; Arc<Mutex<T>> est les deux.</p></details>
<details><summary>Génériques ou objets trait (dyn Trait) ?</summary><p>Les génériques sont résolus à la compilation (monomorphisation) : rapides, mais du code recopié par type. dyn Trait passe par une table de méthodes à l'exécution : un seul code, des types différents dans une même collection, un petit coût d'appel indirect.</p></details>
<details><summary>Que permet unsafe, et que ne permet-il pas ?</summary><p>Déréférencer un pointeur brut, appeler une fonction unsafe (FFI vers le C), accéder à une variable static mutable, implémenter un trait unsafe. Il ne désactive pas le borrow checker sur les références ordinaires. On l'isole dans de petites fonctions sûres à l'extérieur, avec un commentaire SAFETY qui justifie chaque bloc.</p></details>
<details><summary>Pourquoi Rust compile-t-il lentement, et comment accélérer ?</summary><p>Monomorphisation des génériques, optimisations de LLVM, vérifications complètes. On accélère avec cargo check pendant le développement, la compilation incrémentale, moins de dépendances lourdes, un éditeur de liens plus rapide (mold, lld), et le cache en CI (sccache ou le cache de target/).</p></details>
<details><summary>Rust ou C++ pour un nouveau projet système ?</summary><p>Rust pour la sûreté mémoire garantie, les erreurs à la compilation, Cargo et un écosystème homogène. C++ quand il faut une énorme base de code ou des bibliothèques existantes (moteurs de jeu, CUDA, certains SDK embarqués), ou une équipe déjà formée. Les deux interopèrent (FFI, cxx).</p></details>
</div>`,
    quiz: [
      { q: "Quel type pour partager une liste modifiable entre plusieurs threads ?", options: ["Rc<RefCell<Vec<T>>>", "Arc<Mutex<Vec<T>>>", "&mut Vec<T>", "Box<Vec<T>>"], answer: 1, explain: "Arc pour la possession partagée entre threads, Mutex pour la modification exclusive." }
    ]
  }
];
