/* Cours Rust : possession, emprunts et tranches, durées de vie. Les extraits « erreur » montrent le refus du
   compilateur ; scripts/validate.mjs vérifie que rustc et minirust les refusent tous les deux. */
const R = String.raw;

export default [
  {
    id: "rs-04", section: "Possession et emprunts", title: "La possession (ownership)", xp: 110, lang: "rust",
    theory: R`<p>C'est l'idée centrale de Rust. Trois règles :</p>
<ol><li>chaque valeur a <strong>un seul propriétaire</strong>, une variable ;</li>
<li>quand le propriétaire sort de sa portée (la fin du bloc @@}@@), la valeur est libérée, automatiquement ;</li>
<li>affecter ou passer la valeur à une fonction la <strong>déplace</strong> (<em>move</em>) : l'ancien propriétaire ne peut plus s'en servir.</li></ol>
~~~rust erreur
fn main() {
    let s1 = String::from("salut");
    let s2 = s1;                  // la chaîne passe à s2
    println!("{s1}, le monde");   // s1 n'est plus valide
}
~~~
<p>Erreur E0382 : <em>borrow of moved value: s1</em>. Pourquoi ? Une @@String@@ est un petit en-tête (pointeur, longueur, capacité) sur la pile, qui désigne le texte sur le tas. Copier l'en-tête donnerait deux propriétaires du même texte, et il serait libéré deux fois. Rust déplace donc l'en-tête et invalide @@s1@@. Rien n'est copié, rien n'est libéré deux fois.</p>
~~~text
pile                     tas
s1 [ptr | 5 | 5]  ─┐
                   ├──►  s a l u t
s2 [ptr | 5 | 5]  ─┘     (s1 n'est plus utilisable après le move)
~~~
<p><strong>Deux façons de garder l'original :</strong> le cloner (@@s1.clone()@@ copie aussi le texte, ce qui coûte), ou mieux, le <em>prêter</em> avec une référence (leçon suivante).</p>
<p><strong>Les types Copy.</strong> Les entiers, flottants, @@bool@@, @@char@@ et les tuples ou tableaux de ces types tiennent entièrement sur la pile : les copier ne coûte rien. Ils sont <em>copiés</em> au lieu d'être déplacés, et l'original reste valide.</p>
~~~rust
fn main() {
    let a = 5;
    let b = a;                    // copie : a reste valide
    println!("{a} {b}");

    let s1 = String::from("salut");
    let s2 = s1.clone();          // copie explicite du texte
    println!("{s1} {s2}");
}
~~~
<p><strong>Avec les fonctions</strong>, c'est pareil : passer une @@String@@ à une fonction la lui donne. Elle peut la rendre en la renvoyant.</p>
~~~rust
fn longueur(s: String) -> (String, usize) {
    let n = s.len();
    (s, n)                        // on rend la chaîne avec le résultat
}

fn main() {
    let texte = String::from("Gatineau");
    let (texte, n) = longueur(texte);
    println!("{texte} : {n} octets");
}
~~~
<p>Rendre la valeur à chaque appel serait pénible : c'est exactement ce que les références évitent.</p>`,
    quiz: [
      { q: "let v = vec![1, 2]; let w = v; println!(\"{:?}\", v); ?", options: ["Affiche [1, 2]", "Erreur E0382 : v a été déplacé dans w", "Affiche []", "Panique"], answer: 1, explain: "Un Vec possède ses données sur le tas : l'affectation le déplace." },
      { q: "let x = 3; let y = x; x est-il encore utilisable ?", options: ["Non, il a été déplacé", "Oui : i32 est Copy, il a été copié", "Seulement en lecture", "Seulement avec clone()"], answer: 1, explain: "Les types simples (entiers, flottants, bool, char) sont copiés, pas déplacés." },
      { q: "Quand une String est-elle libérée ?", options: ["Par le ramasse-miettes, plus tard", "Quand son propriétaire sort de sa portée", "Il faut appeler free", "Jamais"], answer: 1, explain: "À la fin du bloc, Rust appelle drop pour le propriétaire : pas de ramasse-miettes, pas de free oublié." }
    ],
    challenge: {
      prompt: R`<p>Ce programme ne compile pas : @@nom@@ est déplacé dans @@saluer@@, puis réutilisé. Corrige la fonction @@saluer@@ pour qu'elle n'exige plus la possession du texte : elle doit <em>emprunter</em> une @@&str@@ (une tranche de texte). Ne touche pas aux tests (sauf pour vérifier), et n'utilise pas @@clone@@.</p>`,
      starter: R`fn saluer(nom: String) -> String {
    format!("Bonjour, {nom} !")
}

fn compter(nom: &str) -> usize {
    nom.chars().count()
}
`,
      solution: R`fn saluer(nom: &str) -> String {
    format!("Bonjour, {nom} !")
}

fn compter(nom: &str) -> usize {
    nom.chars().count()
}
`,
      tests: R`fn main() {
    let nom = String::from("Aïssatou");
    println!("{}", saluer(&nom));
    println!("{} lettres", compter(&nom));
    println!("{}", saluer("Demba"));
}`,
      expected: "Bonjour, Aïssatou !\n8 lettres\nBonjour, Demba !\n",
      hint: "Change seulement la signature : fn saluer(nom: &str) -> String. &nom (une &String) se convertit tout seul en &str, et un littéral \"Demba\" est déjà une &str."
    }
  },
  {
    id: "rs-05", section: "Possession et emprunts", title: "Références, emprunts et tranches", xp: 120, lang: "rust",
    theory: R`<p>Une <strong>référence</strong> @@&x@@ prête la valeur sans la donner : la fonction l'utilise, le propriétaire la garde. C'est un <em>emprunt</em>.</p>
~~~rust
fn longueur(s: &String) -> usize {
    s.len()
}

fn ajouter_point(s: &mut String) {
    s.push('.');
}

fn main() {
    let mut phrase = String::from("Rust est sûr");
    let n = longueur(&phrase);          // emprunt partagé
    ajouter_point(&mut phrase);         // emprunt mutable
    println!("{phrase} ({n} octets avant le point)");
}
~~~
<p><strong>La règle des emprunts</strong>, vérifiée par le <em>borrow checker</em> : à un instant donné, on a <strong>soit</strong> autant de références partagées @@&T@@ qu'on veut, <strong>soit</strong> une seule référence mutable @@&mut T@@. Jamais les deux. Ainsi, personne ne modifie une donnée pendant qu'un autre la lit.</p>
~~~rust erreur
fn main() {
    let mut v = vec![1, 2, 3];
    let premier = &v[0];      // emprunt partagé de v
    v.push(4);                // emprunt mutable : push peut déplacer le tableau en mémoire
    println!("{premier}");    // … et premier viserait l'ancienne zone
}
~~~
<p>Erreur E0502. En C++, ce code compile et lit de la mémoire libérée si @@push@@ réalloue. Ici, il ne compile pas. La correction : utiliser @@premier@@ avant de modifier, ou copier la valeur (@@let premier = v[0];@@, un @@i32@@ est Copy).</p>
<p>Un emprunt dure jusqu'à la <strong>dernière utilisation</strong> de la référence, pas jusqu'à la fin du bloc. Ce code est donc accepté :</p>
~~~rust
fn main() {
    let mut v = vec![1, 2, 3];
    let premier = &v[0];
    println!("{premier}");    // dernière utilisation : l'emprunt se termine ici
    v.push(4);
    println!("{:?}", v);
}
~~~
<p><strong>Les tranches</strong> (slices) sont des références vers une partie d'une collection : @@&v[1..3]@@ pour un @@Vec@@ (type @@&[i32]@@), @@&s[0..5]@@ pour un texte (type @@&str@@). Une fonction qui accepte une tranche marche avec un tableau, un @@Vec@@ ou une partie de l'un d'eux : c'est la signature à préférer.</p>
~~~rust
fn somme(valeurs: &[i32]) -> i32 {
    let mut total = 0;
    for v in valeurs {
        total += v;
    }
    total
}

fn premier_mot(s: &str) -> &str {
    match s.find(' ') {
        Some(i) => &s[..i],
        None => s,
    }
}

fn main() {
    let v = vec![4, 8, 15, 16, 23, 42];
    println!("{} {}", somme(&v), somme(&v[..3]));
    println!("{}", premier_mot("bonjour le monde"));
}
~~~
<p>Attention : les indices d'une tranche de texte comptent des <em>octets</em>, et un accent en prend deux. Couper au milieu d'un caractère fait paniquer le programme. Pour parcourir les caractères : @@s.chars()@@.</p>`,
    quiz: [
      { q: "Combien de références &mut vers la même valeur peut-on avoir en même temps ?", options: ["Autant qu'on veut", "Une seule, et aucune référence partagée pendant ce temps", "Deux", "Aucune, &mut est interdit"], answer: 1, explain: "Une seule référence mutable, ou plusieurs partagées : jamais les deux à la fois." },
      { q: "Quelle signature est la plus souple pour une fonction qui lit un texte ?", options: ["fn f(s: String)", "fn f(s: &String)", "fn f(s: &str)", "fn f(s: &mut String)"], answer: 2, explain: "&str accepte une &String, un littéral et une partie de texte, sans prendre la possession." },
      { q: "Pourquoi let p = &v[0]; v.push(1); println!(\"{p}\"); est-il refusé ?", options: ["push est interdit sur un Vec", "push peut réallouer le tableau, et p pointerait vers une zone libérée", "p n'est pas mutable", "v[0] n'existe pas"], answer: 1, explain: "C'est l'erreur E0502 : le borrow checker empêche cette lecture après libération à la compilation." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn normaliser(notes: &mut Vec<u32>)@@ qui ramène à 20 toute note supérieure à 20, puis supprime les doublons en gardant l'ordre croissant (trie, puis @@dedup()@@). Écris aussi @@fn meilleure(notes: &[u32]) -> u32@@ qui renvoie la plus haute note (0 si la tranche est vide).</p>`,
      starter: R`fn normaliser(notes: &mut Vec<u32>) {
    // parcours avec for n in notes.iter_mut() et modifie *n
    todo!()
}

fn meilleure(notes: &[u32]) -> u32 {
    todo!()
}
`,
      solution: R`fn normaliser(notes: &mut Vec<u32>) {
    for n in notes.iter_mut() {
        if *n > 20 {
            *n = 20;
        }
    }
    notes.sort();
    notes.dedup();
}

fn meilleure(notes: &[u32]) -> u32 {
    let mut max = 0;
    for &n in notes {
        if n > max {
            max = n;
        }
    }
    max
}
`,
      tests: R`fn main() {
    let mut notes = vec![14, 25, 9, 14, 20, 31];
    normaliser(&mut notes);
    println!("{:?}", notes);
    println!("{}", meilleure(&notes));
    println!("{}", meilleure(&notes[..2]));
    println!("{}", meilleure(&[]));
}`,
      expected: "[9, 14, 20]\n20\n14\n0\n",
      hint: "Dans for n in notes.iter_mut(), n est une &mut u32 : on lit et on écrit avec *n. Puis notes.sort(); notes.dedup();. Pour meilleure, for &n in notes copie chaque valeur."
    }
  },
  {
    id: "rs-06", section: "Possession et emprunts", title: "Durées de vie", xp: 110, lang: "rust",
    theory: R`<p>Une référence ne doit jamais survivre à la valeur qu'elle désigne. Le compilateur le vérifie avec les <strong>durées de vie</strong> (lifetimes) : la portion du programme pendant laquelle une référence est valide.</p>
~~~rust erreur
fn main() {
    let r;
    {
        let x = 5;
        r = &x;
    }                       // x est libéré ici
    println!("{r}");        // r désignerait une valeur disparue
}
~~~
<p>Erreur E0597 : <em>x does not live long enough</em>. Dans la plupart des fonctions, le compilateur devine seul les durées de vie. Mais quand une fonction reçoit <em>deux</em> références et en renvoie une, il ne peut pas savoir de laquelle vient le résultat :</p>
~~~rust erreur
fn plus_long(a: &str, b: &str) -> &str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    println!("{}", plus_long("Rust", "Python"));
}
~~~
<p>Erreur E0106. On l'écrit avec un paramètre de durée de vie, noté @@'a@@ : « le résultat vit au moins aussi longtemps que les deux arguments ». Ça ne change pas ce que fait le programme : ça décrit une contrainte que le compilateur vérifie à chaque appel.</p>
~~~rust
fn plus_long<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let ville = String::from("Gatineau");
    let resultat;
    {
        let autre = String::from("Ottawa");
        resultat = plus_long(&ville, &autre);
        println!("{resultat}");      // utilisé tant que autre existe : accepté
    }
}
~~~
<p><strong>Les règles d'élision</strong> qui évitent de les écrire : chaque référence en paramètre reçoit sa propre durée de vie ; s'il n'y a qu'un paramètre référence, le résultat prend la sienne ; dans une méthode avec @@&self@@, le résultat prend celle de @@self@@.</p>
<p><strong>Une structure qui contient une référence</strong> doit aussi déclarer sa durée de vie : @@struct Extrait<'a> { texte: &'a str }@@ ne peut pas vivre plus longtemps que le texte. @@'static@@ désigne ce qui vit tout le programme, comme les littéraux @@"…"@@.</p>
~~~rust erreur
fn creer() -> &String {
    let s = String::from("local");
    &s                     // s disparaît à la fin de la fonction
}

fn main() {
    println!("{}", creer());
}
~~~
<p>Le réflexe : si une fonction crée la valeur, elle renvoie la valeur elle-même (@@-> String@@), pas une référence.</p>`,
    quiz: [
      { q: "Que signifie fn f<'a>(x: &'a str, y: &'a str) -> &'a str ?", options: ["x et y sont copiés", "Le résultat reste valide tant que x et y le sont", "Le résultat vit tout le programme", "f ne peut être appelée qu'une fois"], answer: 1, explain: "'a est la plus courte des deux durées de vie : le résultat ne peut pas être utilisé au-delà." },
      { q: "Une fonction crée une String et veut la donner à l'appelant. Que renvoyer ?", options: ["&String", "&'static str", "String", "&mut String"], answer: 2, explain: "Une référence vers une variable locale serait invalide (E0515 ou E0106) : on renvoie la valeur, qui est déplacée vers l'appelant." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn mot_le_plus_long<'a>(texte: &'a str) -> &'a str@@ qui renvoie le plus long mot du texte (le premier en cas d'égalité, mots séparés par des espaces, longueur en caractères). Écris aussi la structure @@Citation<'a>@@ avec un champ @@texte: &'a str@@ et une méthode @@fn debut(&self) -> &str@@ qui renvoie le premier mot.</p>`,
      starter: R`fn mot_le_plus_long<'a>(texte: &'a str) -> &'a str {
    // texte.split_whitespace() donne les mots, des &str qui empruntent texte
    todo!()
}

struct Citation<'a> {
    texte: &'a str,
}

impl<'a> Citation<'a> {
    fn debut(&self) -> &str {
        todo!()
    }
}
`,
      solution: R`fn mot_le_plus_long<'a>(texte: &'a str) -> &'a str {
    let mut meilleur = "";
    for mot in texte.split_whitespace() {
        if mot.chars().count() > meilleur.chars().count() {
            meilleur = mot;
        }
    }
    meilleur
}

struct Citation<'a> {
    texte: &'a str,
}

impl<'a> Citation<'a> {
    fn debut(&self) -> &str {
        match self.texte.split_whitespace().next() {
            Some(mot) => mot,
            None => "",
        }
    }
}
`,
      tests: R`fn main() {
    let livre = String::from("La possession évite les fuites de mémoire");
    println!("{}", mot_le_plus_long(&livre));
    println!("{}", mot_le_plus_long("un deux six"));
    let c = Citation { texte: &livre };
    println!("{}", c.debut());
    println!("[{}]", Citation { texte: "" }.debut());
}`,
      expected: "possession\ndeux\nLa\n[]\n",
      hint: "let mut meilleur = \"\"; puis pour chaque mot de split_whitespace(), garde-le si mot.chars().count() > meilleur.chars().count(). Pour debut : self.texte.split_whitespace().next() renvoie une Option<&str>."
    }
  }
];
