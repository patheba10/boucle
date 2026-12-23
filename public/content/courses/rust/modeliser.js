/* Cours Rust : modéliser avec les types (structures, énumérations et match, collections, erreurs, traits et
   génériques, closures et itérateurs). Les parcours de HashMap sont triés avant affichage : leur ordre est aléatoire
   en Rust. */
const R = String.raw;

export default [
  {
    id: "rs-07", section: "Modéliser avec les types", title: "Structures et méthodes", xp: 110, lang: "rust",
    theory: R`<p>Une <strong>structure</strong> regroupe des champs nommés. Les méthodes s'écrivent dans un bloc @@impl@@ ; leur premier paramètre dit comment elles utilisent l'objet :</p>
<ul><li>@@&self@@ : lecture seule (le cas le plus courant) ;</li>
<li>@@&mut self@@ : modification ;</li>
<li>@@self@@ : consomme l'objet (il n'est plus utilisable après) ;</li>
<li>pas de @@self@@ : une <em>fonction associée</em>, appelée avec @@Type::nom()@@, souvent un constructeur nommé @@new@@.</li></ul>
~~~rust
#[derive(Debug)]
struct Compte {
    titulaire: String,
    solde: i64,          // en cents : jamais de flottants pour de l'argent
}

impl Compte {
    fn new(titulaire: &str) -> Self {
        Self { titulaire: titulaire.to_string(), solde: 0 }
    }

    fn deposer(&mut self, cents: i64) {
        self.solde += cents;
    }

    fn solde_en_dollars(&self) -> f64 {
        self.solde as f64 / 100.0
    }
}

fn main() {
    let mut c = Compte::new("Awa");
    c.deposer(12_550);
    println!("{} : {:.2} $", c.titulaire, c.solde_en_dollars());
    println!("{:?}", c);
}
~~~
<p>@@#[derive(Debug)]@@ génère l'affichage de débogage @@{:?}@@ (et @@{:#?}@@ sur plusieurs lignes). On dérive de même @@Clone@@, @@PartialEq@@ (pour @@==@@), @@Default@@ (valeurs par défaut)…</p>
<p>La mutabilité est celle de la <em>variable</em> : @@let c = Compte::new(…)@@ interdit @@c.deposer(…)@@ (E0596). Pas de champ mutable à part : toute la valeur l'est ou non.</p>
<p><strong>Raccourcis</strong> : @@Point { x, y }@@ quand les variables ont le nom des champs ; @@Point { x: 0, ..autre }@@ pour reprendre les autres champs. <strong>Structures tuples</strong> : @@struct Metres(f64);@@, accès avec @@.0@@, pratiques pour donner un type distinct à une simple valeur (on ne mélange plus des mètres et des secondes).</p>`,
    quiz: [
      { q: "Quelle signature pour une méthode qui modifie l'objet ?", options: ["fn f(self)", "fn f(&self)", "fn f(&mut self)", "fn f()"], answer: 2, explain: "&mut self emprunte l'objet en écriture ; la variable de l'appelant doit être mut." },
      { q: "Comment appelle-t-on une fonction associée fn new() -> Self de Compte ?", options: ["c.new()", "Compte::new()", "new Compte()", "Compte.new()"], answer: 1, explain: "Sans self, ce n'est pas une méthode : on l'appelle par le nom du type." }
    ],
    challenge: {
      prompt: R`<p>Complète @@Rectangle@@ : @@fn carre(cote: u32) -> Self@@, @@fn aire(&self) -> u32@@, @@fn peut_contenir(&self, autre: &Rectangle) -> bool@@ (strictement plus large <em>et</em> plus haut), et @@fn agrandir(&mut self, facteur: u32)@@ qui multiplie les deux côtés.</p>`,
      starter: R`#[derive(Debug)]
struct Rectangle {
    largeur: u32,
    hauteur: u32,
}

impl Rectangle {
    fn carre(cote: u32) -> Self {
        todo!()
    }
}
`,
      solution: R`#[derive(Debug)]
struct Rectangle {
    largeur: u32,
    hauteur: u32,
}

impl Rectangle {
    fn carre(cote: u32) -> Self {
        Self { largeur: cote, hauteur: cote }
    }

    fn aire(&self) -> u32 {
        self.largeur * self.hauteur
    }

    fn peut_contenir(&self, autre: &Rectangle) -> bool {
        self.largeur > autre.largeur && self.hauteur > autre.hauteur
    }

    fn agrandir(&mut self, facteur: u32) {
        self.largeur *= facteur;
        self.hauteur *= facteur;
    }
}
`,
      tests: R`fn main() {
    let mut r = Rectangle { largeur: 8, hauteur: 5 };
    let c = Rectangle::carre(4);
    println!("{} {}", r.aire(), c.aire());
    println!("{} {}", r.peut_contenir(&c), c.peut_contenir(&r));
    r.agrandir(2);
    println!("{:?}", r);
}`,
      expected: "40 16\ntrue false\nRectangle { largeur: 16, hauteur: 10 }\n",
      hint: "Self { largeur: cote, hauteur: cote } ; aire lit self.largeur * self.hauteur ; agrandir prend &mut self et fait self.largeur *= facteur."
    }
  },
  {
    id: "rs-08", section: "Modéliser avec les types", title: "Énumérations, match et Option", xp: 120, lang: "rust",
    theory: R`<p>Une <strong>énumération</strong> dit qu'une valeur est <em>l'une</em> de plusieurs variantes, et chaque variante peut porter ses propres données. Avec @@match@@, le compilateur vérifie que chaque variante est traitée.</p>
~~~rust
enum Commande {
    Avancer(u32),                  // distance en cm
    Tourner { degres: i32 },
    Arreter,
}

fn decrire(c: &Commande) -> String {
    match c {
        Commande::Avancer(d) if *d >= 100 => format!("avance de {} m", d / 100),
        Commande::Avancer(d) => format!("avance de {d} cm"),
        Commande::Tourner { degres } => format!("tourne de {degres}°"),
        Commande::Arreter => String::from("s'arrête"),
    }
}

fn main() {
    let plan = [Commande::Avancer(250), Commande::Tourner { degres: -90 }, Commande::Avancer(40), Commande::Arreter];
    for c in &plan {
        println!("{}", decrire(c));
    }
}
~~~
<p>Oublier une variante est une erreur de compilation (E0004, <em>non-exhaustive patterns</em>) : quand on ajoute une variante, le compilateur liste chaque @@match@@ à compléter.</p>
<p><strong>Option : la fin du null.</strong> Rust n'a pas de valeur nulle. Une valeur qui peut manquer a le type @@Option<T>@@, qui vaut @@Some(valeur)@@ ou @@None@@, et on ne peut pas l'utiliser comme un @@T@@ sans traiter le cas @@None@@.</p>
~~~rust
fn diviser(a: f64, b: f64) -> Option<f64> {
    if b == 0.0 { None } else { Some(a / b) }
}

fn main() {
    match diviser(7.0, 2.0) {
        Some(q) => println!("quotient : {q}"),
        None => println!("division impossible"),
    }
    if let Some(q) = diviser(1.0, 0.0) {       // if let : un seul cas nous intéresse
        println!("{q}");
    } else {
        println!("rien");
    }
    let v = vec![3, 9, 4];
    println!("{}", v.iter().max().copied().unwrap_or(0));   // valeur de secours
    println!("{:?}", v.get(10));                            // get renvoie une Option : pas de panique
}
~~~
<p>Les méthodes utiles : @@unwrap_or(d)@@, @@map(|x| …)@@, @@is_some()@@, @@?@@ (leçon sur les erreurs). @@unwrap()@@ et @@expect("message")@@ paniquent sur @@None@@ : réserve-les aux cas impossibles, avec un message qui explique pourquoi.</p>`,
    quiz: [
      { q: "Pourquoi Rust n'a-t-il pas de null ?", options: ["Par oubli", "Une valeur absente a le type Option<T>, et le compilateur oblige à traiter None", "Pour aller plus vite", "null existe sous le nom nil"], answer: 1, explain: "Le cas « absent » devient visible dans le type, donc impossible à oublier." },
      { q: "On ajoute une variante à un enum utilisé dans trois match sans bras _. Que se passe-t-il ?", options: ["Rien", "Les trois match ne compilent plus tant qu'on n'a pas traité la variante", "Une panique à l'exécution", "La variante est ignorée"], answer: 1, explain: "E0004 : le compilateur pointe chaque match incomplet. C'est pour ça qu'on évite _ sur ses propres enums." }
    ],
    challenge: {
      prompt: R`<p>Un feu de circulation : complète @@fn suivant(&self) -> Feu@@ (vert → orange → rouge → vert, et @@Clignotant@@ reste @@Clignotant@@) et @@fn duree(&self) -> Option<u32>@@ (vert 30 s, orange 4 s, rouge 34 s, aucune durée pour @@Clignotant@@). Pas de bras @@_@@.</p>`,
      starter: R`#[derive(Debug, Clone, Copy, PartialEq)]
enum Feu {
    Vert,
    Orange,
    Rouge,
    Clignotant,
}

impl Feu {
    fn suivant(&self) -> Feu {
        match self {
            Feu::Vert => Feu::Orange,
        }
    }

    fn duree(&self) -> Option<u32> {
        todo!()
    }
}
`,
      solution: R`#[derive(Debug, Clone, Copy, PartialEq)]
enum Feu {
    Vert,
    Orange,
    Rouge,
    Clignotant,
}

impl Feu {
    fn suivant(&self) -> Feu {
        match self {
            Feu::Vert => Feu::Orange,
            Feu::Orange => Feu::Rouge,
            Feu::Rouge => Feu::Vert,
            Feu::Clignotant => Feu::Clignotant,
        }
    }

    fn duree(&self) -> Option<u32> {
        match self {
            Feu::Vert => Some(30),
            Feu::Orange => Some(4),
            Feu::Rouge => Some(34),
            Feu::Clignotant => None,
        }
    }
}
`,
      tests: R`fn main() {
    let mut f = Feu::Vert;
    let mut total = 0;
    for _ in 0..4 {
        print!("{:?} ", f);
        total += f.duree().unwrap_or(0);
        f = f.suivant();
    }
    println!("→ {total} s");
    println!("{:?} {:?}", Feu::Clignotant.suivant(), Feu::Clignotant.duree());
}`,
      expected: "Vert Orange Rouge Vert → 98 s\nClignotant None\n",
      hint: "Un bras par variante dans chaque match. duree renvoie Some(30), Some(4), Some(34) et None."
    }
  },
  {
    id: "rs-09", section: "Modéliser avec les types", title: "Collections : Vec, String et HashMap", xp: 120, lang: "rust",
    theory: R`<p>Trois collections de la bibliothèque standard, stockées sur le tas, qui grandissent à la demande.</p>
<p><strong>Vec<T></strong> : une liste de valeurs du même type.</p>
~~~rust
fn main() {
    let mut v: Vec<i32> = Vec::new();
    v.push(5);
    v.push(2);
    v.extend([8, 1]);
    v.sort();
    println!("{:?} len={} premier={:?}", v, v.len(), v.first());
    println!("{}", v[1]);           // panique si l'indice est trop grand
    println!("{:?}", v.get(9));     // None, sans paniquer
    for x in v.iter_mut() {
        *x *= 10;
    }
    println!("{:?} contient 20 : {}", v, v.contains(&20));
}
~~~
<p><strong>String</strong> : un texte UTF-8 possédé et modifiable ; @@&str@@ en est une vue empruntée. On ne peut pas écrire @@s[0]@@ : un caractère peut faire plusieurs octets. On passe par @@chars()@@.</p>
~~~rust
fn main() {
    let mut s = String::from("Été");
    s.push_str(" à Gatineau");
    s.push('!');
    println!("{s} : {} octets, {} caractères", s.len(), s.chars().count());
    let maj: String = s.chars().filter(|c| c.is_uppercase()).collect();
    println!("{maj}");
    let mots: Vec<&str> = s.split(' ').collect();
    println!("{:?}", mots);
    let phrase = format!("{}-{}", mots[0], mots.len());    // format! construit une String
    println!("{phrase}");
}
~~~
<p><strong>HashMap<K, V></strong> : un dictionnaire. L'API @@entry@@ insère ou met à jour en une ligne. Son ordre de parcours est <em>aléatoire</em> (il change d'une exécution à l'autre) : on trie les clés pour afficher, ou on prend un @@BTreeMap@@, toujours trié.</p>
~~~rust
use std::collections::HashMap;

fn main() {
    let texte = "le chat voit le chien et le chat fuit";
    let mut compte: HashMap<&str, u32> = HashMap::new();
    for mot in texte.split_whitespace() {
        *compte.entry(mot).or_insert(0) += 1;
    }
    println!("le : {:?}, loup : {:?}", compte.get("le"), compte.get("loup"));
    let mut paires: Vec<(&str, u32)> = compte.into_iter().collect();
    paires.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));     // par fréquence, puis par ordre alphabétique
    for (mot, n) in paires.iter().take(3) {
        println!("{mot} {n}");
    }
}
~~~`,
    quiz: [
      { q: "Pourquoi s[0] est-il refusé sur une String ?", options: ["Les String sont immuables", "Un caractère UTF-8 peut faire plusieurs octets : l'indice n'aurait pas de sens clair", "Il faut écrire s(0)", "Les indices commencent à 1"], answer: 1, explain: "On utilise s.chars().nth(0) pour un caractère, ou une tranche d'octets &s[0..1] quand on sait ce qu'on fait." },
      { q: "On affiche une HashMap avec for (k, v) in &m. L'ordre est…", options: ["Alphabétique", "L'ordre d'insertion", "Imprévisible : il peut changer à chaque exécution", "Toujours le même"], answer: 2, explain: "HashMap n'a pas d'ordre. Trie les clés, ou utilise BTreeMap." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn anagrammes(a: &str, b: &str) -> bool@@ (mêmes lettres, sans tenir compte des espaces ni des majuscules) et @@fn plus_frequente(texte: &str) -> Option<char>@@ qui renvoie la lettre la plus fréquente (en minuscule, espaces ignorés ; en cas d'égalité, la plus petite dans l'ordre alphabétique ; @@None@@ pour un texte sans lettre).</p>`,
      starter: R`use std::collections::HashMap;

fn anagrammes(a: &str, b: &str) -> bool {
    todo!()
}

fn plus_frequente(texte: &str) -> Option<char> {
    todo!()
}
`,
      solution: R`use std::collections::HashMap;

fn lettres_triees(s: &str) -> Vec<char> {
    let mut v: Vec<char> = s.to_lowercase().chars().filter(|c| c.is_alphabetic()).collect();
    v.sort();
    v
}

fn anagrammes(a: &str, b: &str) -> bool {
    lettres_triees(a) == lettres_triees(b)
}

fn plus_frequente(texte: &str) -> Option<char> {
    let mut compte: HashMap<char, u32> = HashMap::new();
    for c in texte.to_lowercase().chars() {
        if c.is_alphabetic() {
            *compte.entry(c).or_insert(0) += 1;
        }
    }
    let mut meilleure: Option<(char, u32)> = None;
    for (c, n) in compte {
        meilleure = match meilleure {
            Some((m, k)) if k > n || (k == n && m < c) => Some((m, k)),
            _ => Some((c, n)),
        };
    }
    meilleure.map(|(c, _)| c)
}
`,
      tests: R`fn main() {
    println!("{} {}", anagrammes("Marie", "aimer"), anagrammes("Chien", "niche"));
    println!("{}", anagrammes("rust", "trust"));
    println!("{:?}", plus_frequente("Bonjour Boucle"));
    println!("{:?}", plus_frequente("abba"));
    println!("{:?}", plus_frequente("  123 "));
}`,
      expected: "true true\nfalse\nSome('o')\nSome('a')\nNone\n",
      hint: "Pour anagrammes : mets les lettres en minuscules dans un Vec<char>, trie, et compare les deux Vec. Pour la fréquence : *compte.entry(c).or_insert(0) += 1, puis garde la meilleure paire (lettre, nombre) en parcourant le dictionnaire."
    }
  },
  {
    id: "rs-10", section: "Modéliser avec les types", title: "Erreurs : Result et l'opérateur ?", xp: 120, lang: "rust",
    theory: R`<p>Rust sépare deux sortes d'erreurs :</p>
<ul><li>les <strong>bugs</strong>, qui arrêtent le programme avec @@panic!@@ (indice hors limites, @@unwrap@@ sur @@None@@) ;</li>
<li>les <strong>erreurs prévues</strong> (fichier absent, saisie invalide), renvoyées comme une valeur de type @@Result<T, E>@@ : @@Ok(valeur)@@ ou @@Err(erreur)@@. Pas d'exception cachée : la signature dit que ça peut échouer.</li></ul>
~~~rust
fn lire_age(saisie: &str) -> Result<u8, String> {
    let n: i32 = match saisie.trim().parse() {
        Ok(n) => n,
        Err(_) => return Err(format!("« {saisie} » n'est pas un nombre")),
    };
    if n < 0 || n > 130 {
        return Err(format!("{n} n'est pas un âge plausible"));
    }
    Ok(n as u8)
}

fn main() {
    for s in ["42", "abc", "200"] {
        match lire_age(s) {
            Ok(a) => println!("âge : {a}"),
            Err(e) => println!("erreur : {e}"),
        }
    }
}
~~~
<p><strong>L'opérateur ?</strong> fait ce @@match@@ en un caractère : sur @@Ok(v)@@, il donne @@v@@ ; sur @@Err(e)@@, il quitte la fonction en renvoyant @@Err(e)@@. On l'utilise dans une fonction qui renvoie elle-même un @@Result@@ (ou une @@Option@@).</p>
~~~rust
use std::num::ParseIntError;

fn somme_csv(ligne: &str) -> Result<i32, ParseIntError> {
    let mut total = 0;
    for champ in ligne.split(',') {
        total += champ.trim().parse::<i32>()?;     // la première erreur arrête tout
    }
    Ok(total)
}

fn main() {
    println!("{:?}", somme_csv("3, 4, 10"));
    match somme_csv("3, x, 10") {
        Ok(t) => println!("{t}"),
        Err(e) => println!("ligne invalide : {e}"),
    }
}
~~~
<p><strong>Un type d'erreur à soi</strong> : un @@enum@@ avec une variante par cause, et @@impl std::fmt::Display@@ pour un message lisible. L'appelant peut alors réagir différemment à chaque cause avec @@match@@. Dans un vrai projet, les crates @@thiserror@@ (bibliothèques) et @@anyhow@@ (applications) évitent ce code répétitif.</p>
~~~rust
use std::fmt;

#[derive(Debug)]
enum ErreurRetrait {
    SoldeInsuffisant { manque: u32 },
    MontantNul,
}

impl fmt::Display for ErreurRetrait {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            ErreurRetrait::SoldeInsuffisant { manque } => write!(f, "il manque {manque} $"),
            ErreurRetrait::MontantNul => write!(f, "montant nul"),
        }
    }
}

fn retirer(solde: u32, montant: u32) -> Result<u32, ErreurRetrait> {
    if montant == 0 {
        return Err(ErreurRetrait::MontantNul);
    }
    if montant > solde {
        return Err(ErreurRetrait::SoldeInsuffisant { manque: montant - solde });
    }
    Ok(solde - montant)
}

fn main() {
    println!("{:?}", retirer(100, 30));
    if let Err(e) = retirer(100, 130) {
        println!("refusé : {e}");
    }
}
~~~`,
    quiz: [
      { q: "Que fait let n = texte.parse::<i32>()?; dans une fonction qui renvoie Result ?", options: ["Panique si le texte est invalide", "Donne le nombre, ou renvoie l'erreur à l'appelant", "Renvoie 0 en cas d'erreur", "Ignore l'erreur"], answer: 1, explain: "? propage l'erreur : c'est un match Ok/Err écrit en un caractère." },
      { q: "Quand utiliser panic! plutôt que Result ?", options: ["Pour toute erreur", "Pour un bug, un état qui ne devrait jamais arriver", "Pour une saisie invalide de l'utilisateur", "Jamais"], answer: 1, explain: "Une erreur prévisible (saisie, réseau, fichier) se renvoie dans un Result, pour que l'appelant décide." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn parser_duree(s: &str) -> Result<u32, String>@@ qui convertit @@"1h30"@@, @@"45m"@@ ou @@"2h"@@ en minutes. Erreurs : texte vide (@@"durée vide"@@), unité inconnue ou nombre invalide (@@"format invalide : …"@@ suivi du texte). Écris ensuite @@fn total(liste: &[&str]) -> Result<u32, String>@@ qui additionne les durées avec l'opérateur @@?@@.</p>`,
      starter: R`fn parser_duree(s: &str) -> Result<u32, String> {
    // découpe sur 'h' avec split_once, puis lis les minutes avant 'm'
    todo!()
}

fn total(liste: &[&str]) -> Result<u32, String> {
    todo!()
}
`,
      solution: R`fn nombre(texte: &str, s: &str) -> Result<u32, String> {
    texte.parse::<u32>().map_err(|_| format!("format invalide : {s}"))
}

fn parser_duree(s: &str) -> Result<u32, String> {
    if s.is_empty() {
        return Err(String::from("durée vide"));
    }
    let (heures, reste) = match s.split_once('h') {
        Some((h, r)) => (nombre(h, s)?, r),
        None => (0, s),
    };
    let minutes = if reste.is_empty() {
        0
    } else if let Some(m) = reste.strip_suffix('m') {
        nombre(m, s)?
    } else if heures > 0 {
        nombre(reste, s)?
    } else {
        return Err(format!("format invalide : {s}"));
    };
    Ok(heures * 60 + minutes)
}

fn total(liste: &[&str]) -> Result<u32, String> {
    let mut somme = 0;
    for s in liste {
        somme += parser_duree(s)?;
    }
    Ok(somme)
}
`,
      tests: R`fn main() {
    for s in ["1h30", "45m", "2h", "", "3x", "h20m"] {
        println!("{s:?} -> {:?}", parser_duree(s));
    }
    println!("{:?}", total(&["1h", "20m", "1h10"]));
    println!("{:?}", total(&["1h", "beaucoup"]));
}`,
      expected: "\"1h30\" -> Ok(90)\n\"45m\" -> Ok(45)\n\"2h\" -> Ok(120)\n\"\" -> Err(\"durée vide\")\n\"3x\" -> Err(\"format invalide : 3x\")\n\"h20m\" -> Err(\"format invalide : h20m\")\nOk(150)\nErr(\"format invalide : beaucoup\")\n",
      hint: "s.split_once('h') renvoie Some((avant, après)) ; texte.parse::<u32>() renvoie un Result, et .map_err(|_| format!(\"format invalide : {s}\")) change son erreur en String pour pouvoir utiliser ?. strip_suffix('m') enlève le m final."
    }
  },
  {
    id: "rs-11", section: "Modéliser avec les types", title: "Traits et génériques", xp: 130, lang: "rust",
    theory: R`<p>Un <strong>trait</strong> décrit un comportement partagé, comme une interface : une liste de méthodes que des types implémentent. Il peut fournir une implémentation par défaut.</p>
~~~rust
trait Forme {
    fn aire(&self) -> f64;
    fn nom(&self) -> String;
    fn decrire(&self) -> String {                  // méthode par défaut
        format!("{} d'aire {:.2}", self.nom(), self.aire())
    }
}

struct Cercle { r: f64 }
struct Carre { c: f64 }

impl Forme for Cercle {
    fn aire(&self) -> f64 { std::f64::consts::PI * self.r * self.r }
    fn nom(&self) -> String { String::from("cercle") }
}

impl Forme for Carre {
    fn aire(&self) -> f64 { self.c * self.c }
    fn nom(&self) -> String { String::from("carré") }
    fn decrire(&self) -> String { format!("carré de côté {}", self.c) }   // remplace la version par défaut
}

fn main() {
    let formes: Vec<Box<dyn Forme>> = vec![Box::new(Cercle { r: 1.0 }), Box::new(Carre { c: 3.0 })];
    for f in &formes {
        println!("{}", f.decrire());
    }
    let total: f64 = formes.iter().map(|f| f.aire()).sum();
    println!("total {total:.2}");
}
~~~
<p>@@Box<dyn Forme>@@ est un <em>objet trait</em> : la méthode à appeler est choisie à l'exécution, ce qui permet de ranger des types différents dans le même @@Vec@@.</p>
<p><strong>Les génériques</strong> écrivent une fonction une seule fois pour plusieurs types. Les <em>bornes</em> (@@T: PartialOrd@@) disent ce que le type doit savoir faire ; sans elles, le compilateur refuse @@>@@ sur un @@T@@ inconnu. Le code est recopié pour chaque type utilisé (monomorphisation) : aucun coût à l'exécution.</p>
~~~rust
fn plus_grand<T: PartialOrd + Copy>(liste: &[T]) -> T {
    let mut max = liste[0];
    for &x in liste {
        if x > max {
            max = x;
        }
    }
    max
}

fn main() {
    println!("{} {} {}", plus_grand(&[3, 17, 5]), plus_grand(&[0.5, -2.0]), plus_grand(&['r', 'u', 's', 't']));
}
~~~
<p><strong>Les traits de la bibliothèque standard</strong> à connaître : @@Display@@ (affichage @@{}@@, à écrire soi-même), @@Debug@@ (@@{:?}@@, dérivable), @@Clone@@ et @@Copy@@, @@PartialEq@@ et @@PartialOrd@@ (comparaisons), @@Default@@, @@From@@ (conversions, utilisé par @@into()@@ et par @@?@@), @@Iterator@@, et @@Add@@, @@Mul@@… pour surcharger les opérateurs.</p>
~~~rust
use std::fmt;
use std::ops::Add;

#[derive(Debug, Clone, Copy, PartialEq)]
struct Vecteur { x: f64, y: f64 }

impl Add for Vecteur {
    type Output = Vecteur;
    fn add(self, o: Vecteur) -> Vecteur {
        Vecteur { x: self.x + o.x, y: self.y + o.y }
    }
}

impl fmt::Display for Vecteur {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "({:.1}, {:.1})", self.x, self.y)
    }
}

fn main() {
    let a = Vecteur { x: 1.0, y: 2.0 };
    let b = Vecteur { x: 0.5, y: -1.0 };
    println!("{} + {} = {}", a, b, a + b);
}
~~~`,
    quiz: [
      { q: "fn max<T>(a: T, b: T) -> T { if a > b { a } else { b } } compile-t-il ?", options: ["Oui", "Non : il faut la borne T: PartialOrd pour comparer", "Non : les génériques n'existent pas", "Oui mais seulement pour i32"], answer: 1, explain: "Le compilateur ne suppose rien sur T : la borne promet que > existe pour ce type." },
      { q: "À quoi sert Vec<Box<dyn Forme>> ?", options: ["À stocker des formes toutes du même type", "À ranger des types différents qui implémentent Forme, appelés à l'exécution", "À copier les formes", "À rien, c'est interdit"], answer: 1, explain: "dyn Forme est un objet trait : chaque élément garde son type réel, et l'appel est résolu à l'exécution." }
    ],
    challenge: {
      prompt: R`<p>Définis le trait @@Resume@@ avec @@fn auteur(&self) -> String@@ et une méthode par défaut @@fn resumer(&self) -> String@@ qui renvoie @@"(lire la suite de …)"@@ avec l'auteur. Implémente-le pour @@Tweet@@ (en gardant la version par défaut) et pour @@Article@@ (en la remplaçant par @@"titre, par auteur"@@). Écris enfin @@fn annoncer(item: &impl Resume) -> String@@ qui renvoie @@"Nouveau : "@@ suivi du résumé.</p>`,
      starter: R`struct Tweet {
    pseudo: String,
    texte: String,
}

struct Article {
    titre: String,
    auteur: String,
}

trait Resume {
    fn auteur(&self) -> String;
}
`,
      solution: R`struct Tweet {
    pseudo: String,
    texte: String,
}

struct Article {
    titre: String,
    auteur: String,
}

trait Resume {
    fn auteur(&self) -> String;
    fn resumer(&self) -> String {
        format!("(lire la suite de {})", self.auteur())
    }
}

impl Resume for Tweet {
    fn auteur(&self) -> String {
        format!("@{}", self.pseudo)
    }
}

impl Resume for Article {
    fn auteur(&self) -> String {
        self.auteur.clone()
    }
    fn resumer(&self) -> String {
        format!("{}, par {}", self.titre, self.auteur)
    }
}

fn annoncer(item: &impl Resume) -> String {
    format!("Nouveau : {}", item.resumer())
}
`,
      tests: R`fn main() {
    let t = Tweet { pseudo: String::from("boucle"), texte: String::from("Rust arrive !") };
    let a = Article { titre: String::from("La possession expliquée"), auteur: String::from("Awa Diop") };
    println!("{}", t.resumer());
    println!("{}", annoncer(&t));
    println!("{}", annoncer(&a));
    println!("{} ({} caractères)", a.auteur(), t.texte.len());
}`,
      expected: "(lire la suite de @boucle)\nNouveau : (lire la suite de @boucle)\nNouveau : La possession expliquée, par Awa Diop\nAwa Diop (13 caractères)\n",
      hint: "Dans le trait : fn resumer(&self) -> String { format!(\"(lire la suite de {})\", self.auteur()) }. L'auteur d'un tweet est \"@\" suivi du pseudo. annoncer appelle item.resumer()."
    }
  },
  {
    id: "rs-12", section: "Modéliser avec les types", title: "Closures et itérateurs", xp: 130, lang: "rust",
    theory: R`<p>Une <strong>closure</strong> est une fonction anonyme, écrite @@|paramètres| corps@@, qui peut utiliser les variables autour d'elle (elle les <em>capture</em>).</p>
~~~rust
fn appliquer<F: Fn(i32) -> i32>(f: F, x: i32) -> i32 {
    f(x)
}

fn main() {
    let taux = 3;
    let tripler = |x| x * taux;            // capture taux par référence
    println!("{}", appliquer(tripler, 7));

    let mut compteur = 0;
    let mut incrementer = || compteur += 1; // capture compteur en écriture : FnMut
    incrementer();
    incrementer();
    println!("{compteur}");
}
~~~
<p>Trois traits selon ce que la closure fait de ses captures : @@Fn@@ (lit), @@FnMut@@ (modifie), @@FnOnce@@ (consomme, appelable une fois). @@move |…|@@ force la closure à prendre possession de ses captures, indispensable quand elle part dans un autre thread.</p>
<p><strong>Les itérateurs</strong> enchaînent les traitements sur une collection. Ils sont <em>paresseux</em> : rien n'est calculé tant qu'un consommateur (@@collect@@, @@sum@@, @@count@@, @@for@@…) ne le demande. Le compilateur les transforme en boucles aussi rapides qu'écrites à la main.</p>
~~~rust
fn main() {
    let notes = vec![12, 18, 7, 15, 9, 20];

    let admis: Vec<i32> = notes.iter().filter(|&&n| n >= 10).copied().collect();
    let moyenne = notes.iter().sum::<i32>() as f64 / notes.len() as f64;
    let doubles: Vec<i32> = notes.iter().map(|n| n * 2).take(3).collect();
    println!("{:?} {:.2} {:?}", admis, moyenne, doubles);

    println!("{}", notes.iter().any(|&n| n == 20));
    println!("{:?}", notes.iter().position(|&n| n < 8));
    println!("{:?}", notes.iter().max());

    for (rang, n) in notes.iter().enumerate().skip(4) {
        println!("{rang} : {n}");
    }
    let texte: Vec<String> = notes.iter().rev().map(|n| n.to_string()).collect();
    println!("{}", texte.join(" > "));
}
~~~
<p>Trois façons de parcourir un @@Vec@@ : @@iter()@@ donne des @@&T@@, @@iter_mut()@@ des @@&mut T@@, @@into_iter()@@ (ou @@for x in v@@) des @@T@@, et consomme le vecteur.</p>
<p>D'autres adaptateurs utiles : @@zip@@ (deux suites en parallèle), @@chain@@, @@flat_map@@, @@windows(2)@@ (paires voisines), @@fold@@ (accumuler), @@filter_map@@ (filtrer et transformer d'un coup, avec une @@Option@@).</p>`,
    quiz: [
      { q: "let v2 = v.iter().map(|x| x * 2); : que contient v2 ?", options: ["Un Vec des doubles", "Un itérateur paresseux : rien n'est calculé avant collect ou une boucle", "Une erreur", "La somme"], answer: 1, explain: "map ne fait rien seul ; il faut un consommateur. Le compilateur avertit d'ailleurs qu'un itérateur inutilisé ne sert à rien." },
      { q: "Après for x in v { … }, peut-on encore utiliser v ?", options: ["Oui", "Non : for x in v appelle into_iter() et déplace v", "Seulement en lecture", "Seulement si v est mut"], answer: 1, explain: "Pour garder v, on parcourt &v (des références) : for x in &v." }
    ],
    challenge: {
      prompt: R`<p>Sans écrire de boucle @@for@@ ni @@while@@, écris @@fn stats(mesures: &[f64]) -> (f64, f64, usize)@@ qui renvoie la moyenne des mesures valides (positives ou nulles), la plus grande, et le nombre de mesures rejetées (négatives). Puis @@fn lisser(v: &[f64]) -> Vec<f64>@@ qui renvoie la moyenne de chaque paire de valeurs voisines (@@windows(2)@@).</p>`,
      starter: R`fn stats(mesures: &[f64]) -> (f64, f64, usize) {
    // filter, puis sum et count ; fold pour le maximum
    todo!()
}

fn lisser(v: &[f64]) -> Vec<f64> {
    todo!()
}
`,
      solution: R`fn stats(mesures: &[f64]) -> (f64, f64, usize) {
    let valides: Vec<f64> = mesures.iter().copied().filter(|&m| m >= 0.0).collect();
    let moyenne = valides.iter().sum::<f64>() / valides.len() as f64;
    let max = valides.iter().fold(f64::MIN, |a, &b| a.max(b));
    let rejetees = mesures.len() - valides.len();
    (moyenne, max, rejetees)
}

fn lisser(v: &[f64]) -> Vec<f64> {
    v.windows(2).map(|p| (p[0] + p[1]) / 2.0).collect()
}
`,
      tests: R`fn main() {
    let m = [21.5, -1.0, 23.0, 22.5, -99.0, 25.0];
    let (moy, max, rej) = stats(&m);
    println!("{moy:.3} {max} {rej}");
    println!("{:?}", lisser(&[1.0, 3.0, 4.0, 8.0]));
}`,
      expected: "23.000 25 2\n[2.0, 3.5, 6.0]\n",
      hint: "mesures.iter().copied().filter(|&m| m >= 0.0).collect::<Vec<f64>>() ; la somme avec .sum::<f64>(), le maximum avec fold(f64::MIN, |a, &b| a.max(b)). Pour lisser : windows(2) donne des tranches de 2 éléments."
    }
  }
];
