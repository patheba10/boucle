/* Cours Rust : les bases (installation, variables, types, fonctions, contrôle du flux). Les défis sont exécutés par
   minirust (assets/py/minirust*.py), qui applique aussi les règles du compilateur enseignées ici ; en CI, chaque
   solution est comparée à rustc (scripts/validate.mjs). */
const R = String.raw;

export default [
  {
    id: "rs-00", section: "Les bases", title: "À quoi sert Rust ?", xp: 40, theoryOnly: true,
    theory: R`<p><strong>Le problème.</strong> C et C++ sont rapides, mais la mémoire y est gérée à la main : un pointeur qui vise une zone libérée, un tableau lu au-delà de sa fin, deux threads qui écrivent la même donnée. Ces erreurs plantent le programme, ou pire, ouvrent des failles. Microsoft et Google estiment qu'environ 70 % de leurs failles de sécurité graves viennent de là.</p>
<p><strong>La réponse de Rust.</strong> Un langage aussi rapide que le C, sans ramasse-miettes, où le <em>compilateur</em> vérifie que chaque valeur a un seul propriétaire et que les références restent valides. Un programme qui compile ne peut pas lire de mémoire libérée ni provoquer une course de données. Le prix : des règles à apprendre, et un compilateur qui refuse plus souvent. Ses messages d'erreur sont parmi les plus clairs qui existent, et ce cours t'apprend à les lire.</p>
~~~rust
fn main() {
    let langages = vec!["C", "C++", "Rust"];
    for (i, nom) in langages.iter().enumerate() {
        println!("{} : {}", i + 1, nom);
    }
}
~~~
<p><strong>Où on s'en sert :</strong> outils en ligne de commande (ripgrep, fd, bat), infrastructure et cloud (Firecracker chez AWS, le proxy Pingora chez Cloudflare, des services chez Discord et Dropbox), navigateurs (Firefox), noyau Linux (pilotes) et Windows, WebAssembly, embarqué (microcontrôleurs avec Embassy), robotique (ros2-rust), outils Python très rapides (uv, Ruff, Polars). Rust est en tête du classement « langage le plus apprécié » de Stack Overflow depuis des années.</p>
<h3>Installer, gratuitement</h3>
<ul><li><strong>rustup</strong> (rustup.rs) installe le compilateur @@rustc@@ et le gestionnaire de projets @@cargo@@, sous Windows, macOS et Linux. Sous Windows, il demande les outils de compilation de Visual Studio (gratuits).</li>
<li>Un projet : @@cargo new bonjour@@, puis @@cd bonjour@@ et @@cargo run@@. Le code est dans @@src/main.rs@@, la configuration dans @@Cargo.toml@@.</li>
<li>Dans VS Code, l'extension <strong>rust-analyzer</strong> affiche les types et les erreurs pendant la frappe.</li>
<li>Sans rien installer : le <strong>Rust Playground</strong> (play.rust-lang.org) compile et exécute dans le navigateur.</li></ul>
<p><strong>Dans Boucle</strong>, le Rust est exécuté par un interpréteur pédagogique qui applique les mêmes règles que le compilateur pour ce que couvre le cours : possession, emprunts, mutabilité, durées de vie, types, match exhaustif. Il affiche les erreurs au format de @@rustc@@, avec le même code (E0382…). Il ne couvre pas tout Rust (pas de threads, de macros maison ni de crates) : pour ça, cargo sur ta machine.</p>`,
    quiz: [
      { q: "Qu'est-ce que Rust garantit sur un programme qui compile ?", options: ["Qu'il n'a aucun bug", "Qu'il ne lit pas de mémoire libérée et n'a pas de course de données", "Qu'il est plus rapide que le C", "Qu'il ne panique jamais"], answer: 1, explain: "La sûreté mémoire est vérifiée à la compilation. Les bugs de logique et les paniques (indice hors limites) restent possibles." },
      { q: "Quelle commande crée un projet et l'exécute ?", options: ["rustc new puis rustc run", "cargo new bonjour puis cargo run", "rustup init puis rustup run", "npm init rust"], answer: 1, explain: "cargo crée l'arborescence, compile et lance. rustup installe et met à jour la chaîne d'outils." }
    ]
  },
  {
    id: "rs-01", section: "Les bases", title: "Variables, mutabilité et masquage", xp: 80, lang: "rust",
    theory: R`<p>Un programme Rust commence par @@fn main()@@. @@println!@@ est une <em>macro</em> (le point d'exclamation) : @@{}@@ insère une valeur, et on peut nommer la variable dans les accolades.</p>
~~~rust
fn main() {
    let age = 20;
    let nom = "Awa";
    println!("{} a {} ans", nom, age);
    println!("{nom} a {age} ans");      // même chose, plus court
}
~~~
<p><strong>Immuable par défaut.</strong> Une variable déclarée avec @@let@@ ne change plus. Pour la modifier, il faut le dire : @@let mut@@. C'est voulu : en lisant le code, on sait tout de suite ce qui peut bouger.</p>
~~~rust erreur
fn main() {
    let score = 10;
    score = score + 5;
    println!("{score}");
}
~~~
<p>Le compilateur refuse (erreur E0384) et propose la correction : @@let mut score = 10;@@.</p>
~~~rust
fn main() {
    let mut score = 10;
    score += 5;
    println!("{score}");
}
~~~
<p><strong>Le masquage (shadowing).</strong> Un nouveau @@let@@ avec le même nom crée une <em>nouvelle</em> variable, qui cache l'ancienne. Utile pour transformer une valeur sans inventer de nom, même en changeant de type :</p>
~~~rust
fn main() {
    let saisie = "  42 ";
    let saisie = saisie.trim();                    // toujours un texte
    let saisie: i32 = saisie.parse().unwrap();     // maintenant un entier
    println!("{}", saisie * 2);
}
~~~
<p><strong>Les constantes</strong> (@@const@@) s'écrivent en majuscules, avec leur type, et ne peuvent jamais changer : @@const SECONDES_PAR_HEURE: u32 = 3600;@@.</p>`,
    quiz: [
      { q: "let x = 5; puis x = 6; : que se passe-t-il ?", options: ["x vaut 6", "Erreur de compilation : x n'est pas mutable", "Une panique à l'exécution", "x vaut 5 et 6 est ignoré"], answer: 1, explain: "Il faut let mut x = 5;. Le compilateur le dit (E0384) avant même l'exécution." },
      { q: "Quelle différence entre let mut et le masquage (let x = … deux fois) ?", options: ["Aucune", "Le masquage crée une nouvelle variable, qui peut avoir un autre type", "let mut permet de changer de type", "Le masquage est interdit en Rust"], answer: 1, explain: "let mut modifie la même variable (même type) ; un second let en crée une nouvelle." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn prix_ttc(ht: f64) -> f64@@ qui renvoie le prix toutes taxes comprises : @@ht@@ plus 5 % de TPS, puis 9,975 % de TVQ calculée sur le prix hors taxes (comme au Québec). Dans le corps, utilise une variable @@mut@@ que tu augmentes en deux étapes.</p>`,
      starter: R`fn prix_ttc(ht: f64) -> f64 {
    // let mut total = ht;
    // ajoute la TPS (5 %) puis la TVQ (9,975 %), toutes deux calculées sur ht
    todo!()
}
`,
      solution: R`fn prix_ttc(ht: f64) -> f64 {
    let mut total = ht;
    total += ht * 0.05;
    total += ht * 0.09975;
    total
}
`,
      tests: R`fn main() {
    println!("{:.2}", prix_ttc(100.0));
    println!("{:.2}", prix_ttc(19.99));
    println!("{:.2}", prix_ttc(0.0));
}`,
      expected: "114.97\n22.98\n0.00\n",
      hint: "let mut total = ht; total += ht * 0.05; total += ht * 0.09975; puis total, sans point-virgule, pour le renvoyer."
    }
  },
  {
    id: "rs-02", section: "Les bases", title: "Types et fonctions", xp: 90, lang: "rust",
    theory: R`<p>Rust est <strong>typé statiquement</strong> : chaque valeur a un type connu à la compilation. Le compilateur le déduit souvent, mais il ne convertit jamais en silence.</p>
<ul><li>entiers signés @@i8 i16 i32 i64 i128 isize@@, non signés @@u8 … u64 usize@@ (@@usize@@ sert aux indices et aux longueurs) ; par défaut @@i32@@ ;</li>
<li>flottants @@f32 f64@@ (par défaut @@f64@@) ; @@bool@@ ; @@char@@ (un caractère Unicode, entre apostrophes : @@'é'@@) ;</li>
<li>tuples @@(i32, f64, char)@@ et tableaux de taille fixe @@[i32; 5]@@.</li></ul>
~~~rust erreur
fn main() {
    let total: i32 = 7;
    let n: usize = 2;
    let moyenne = total / n;
    println!("{moyenne}");
}
~~~
<p>Deux types différents ne se mélangent pas (E0308, E0277) : on convertit explicitement avec @@as@@.</p>
~~~rust
fn main() {
    let total: i32 = 7;
    let n: usize = 2;
    let moyenne = total as f64 / n as f64;
    println!("{moyenne}");
    let octet: u8 = 255;
    println!("{}", octet as i32 + 1);       // 256 : la conversion vient avant l'addition
}
~~~
<p><strong>Les fonctions</strong> déclarent le type de chaque paramètre et du résultat après @@->@@. La <em>dernière expression</em> du corps, sans point-virgule, est la valeur renvoyée ; @@return@@ sert à sortir plus tôt.</p>
~~~rust
fn aire(largeur: f64, hauteur: f64) -> f64 {
    largeur * hauteur          // pas de point-virgule : c'est la valeur de la fonction
}

fn signe(x: i32) -> &'static str {
    if x < 0 {
        return "négatif";
    }
    "positif ou nul"
}

fn main() {
    println!("{} {}", aire(2.0, 3.5), signe(-4));
}
~~~
<p>Un point-virgule de trop transforme l'expression en instruction, et la fonction renvoie @@()@@ (le type vide) : erreur E0308, avec le conseil « remove this semicolon ».</p>
<p><strong>Le dépassement d'entier</strong> fait paniquer le programme en mode debug (@@cargo run@@) ; en mode release, il boucle. Quand c'est voulu, on le dit : @@wrapping_add@@, @@checked_add@@ (renvoie une @@Option@@), @@saturating_add@@.</p>`,
    quiz: [
      { q: "fn double(x: i32) -> i32 { x * 2; } : que dit le compilateur ?", options: ["Rien, la fonction renvoie x * 2", "mismatched types : la fonction renvoie () à cause du point-virgule", "Il faut écrire return", "x n'est pas mutable"], answer: 1, explain: "Avec le point-virgule, x * 2 devient une instruction, et le corps n'a plus de valeur : il renvoie ()." },
      { q: "Quel type utiliser pour l'indice d'un tableau ?", options: ["i32", "usize", "u8", "f64"], answer: 1, explain: "Indices et longueurs (len()) sont des usize : un i32 doit être converti avec as usize." },
      { q: "let x: u8 = 255; let y = x + 1; en mode debug ?", options: ["y vaut 256", "y vaut 0", "Le programme panique : dépassement", "Erreur de type"], answer: 2, explain: "En debug, le dépassement panique (attempt to add with overflow). wrapping_add donnerait 0." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn moyenne(notes: [u32; 4]) -> f64@@ qui renvoie la moyenne des quatre notes, et @@fn mention(m: f64) -> &'static str@@ qui renvoie @@"très bien"@@ à partir de 16, @@"bien"@@ à partir de 14, @@"assez bien"@@ à partir de 12, @@"passable"@@ à partir de 10, sinon @@"ajourné"@@.</p>`,
      starter: R`fn moyenne(notes: [u32; 4]) -> f64 {
    // additionne les notes, puis convertis avec as f64 avant de diviser
    todo!()
}

fn mention(m: f64) -> &'static str {
    todo!()
}
`,
      solution: R`fn moyenne(notes: [u32; 4]) -> f64 {
    let somme = notes[0] + notes[1] + notes[2] + notes[3];
    somme as f64 / 4.0
}

fn mention(m: f64) -> &'static str {
    if m >= 16.0 {
        "très bien"
    } else if m >= 14.0 {
        "bien"
    } else if m >= 12.0 {
        "assez bien"
    } else if m >= 10.0 {
        "passable"
    } else {
        "ajourné"
    }
}
`,
      tests: R`fn main() {
    for notes in [[12, 15, 9, 14], [18, 17, 16, 15], [8, 9, 10, 11], [5, 7, 9, 2]] {
        let m = moyenne(notes);
        println!("{:.2} {}", m, mention(m));
    }
}`,
      expected: "12.50 assez bien\n16.50 très bien\n9.50 ajourné\n5.75 ajourné\n",
      hint: "let somme = notes[0] + notes[1] + notes[2] + notes[3]; puis somme as f64 / 4.0. Pour mention, une chaîne de if / else if, du plus haut seuil au plus bas."
    }
  },
  {
    id: "rs-03", section: "Les bases", title: "Conditions et boucles", xp: 90, lang: "rust",
    theory: R`<p>En Rust, @@if@@ est une <strong>expression</strong> : il a une valeur, et les deux branches doivent avoir le même type. Pas de parenthèses autour de la condition, et elle doit être un @@bool@@ (pas de « 0 vaut faux »).</p>
~~~rust
fn main() {
    let temperature = 28;
    let tenue = if temperature > 25 { "short" } else { "pull" };
    println!("{tenue}");
}
~~~
<p>Trois boucles :</p>
~~~rust
fn main() {
    // for parcourt un intervalle (fin exclue) ou une collection
    for i in 1..4 {
        print!("{i} ");
    }
    println!();
    for i in (1..=3).rev() {       // ..= inclut la fin ; rev() inverse
        print!("{i} ");
    }
    println!();

    // while : tant que la condition est vraie
    let mut n = 27;
    let mut etapes = 0;
    while n != 1 {
        n = if n % 2 == 0 { n / 2 } else { 3 * n + 1 };
        etapes += 1;
    }
    println!("{etapes} étapes");

    // loop : boucle infinie, dont break peut renvoyer une valeur
    let mut essai = 1;
    let carre = loop {
        if essai * essai > 50 {
            break essai * essai;
        }
        essai += 1;
    };
    println!("{carre}");
}
~~~
<p>@@continue@@ passe au tour suivant. Pour sortir de deux boucles imbriquées, on nomme la boucle extérieure avec une <em>étiquette</em> : @@'externe: for …@@ puis @@break 'externe;@@.</p>
<p><strong>match</strong> compare une valeur à une suite de motifs, dans l'ordre, et le compilateur exige que tous les cas soient couverts (le bras @@_@@ attrape le reste) :</p>
~~~rust
fn main() {
    for code in [200, 404, 503, 302] {
        let texte = match code {
            200 => "OK",
            301 | 302 => "redirection",
            400..=499 => "erreur du client",
            500..=599 => "erreur du serveur",
            _ => "autre",
        };
        println!("{code} : {texte}");
    }
}
~~~`,
    quiz: [
      { q: "let x = if ok { 1 } else { \"non\" }; compile-t-il ?", options: ["Oui", "Non : les deux branches d'un if doivent avoir le même type", "Oui si ok est vrai", "Non : il manque des parenthèses"], answer: 1, explain: "Un if qui produit une valeur doit produire le même type dans les deux branches." },
      { q: "Combien de tours fait for i in 0..5 ?", options: ["4", "5", "6", "Infini"], answer: 1, explain: "0, 1, 2, 3, 4 : la fin est exclue. 0..=5 ferait 6 tours." }
    ],
    challenge: {
      prompt: R`<p>Écris @@fn fizzbuzz(n: u32) -> String@@ qui renvoie @@"FizzBuzz"@@ si @@n@@ est divisible par 15, @@"Fizz"@@ par 3, @@"Buzz"@@ par 5, sinon le nombre en texte (@@n.to_string()@@). Utilise un @@match@@ sur le tuple @@(n % 3, n % 5)@@.</p>`,
      starter: R`fn fizzbuzz(n: u32) -> String {
    match (n % 3, n % 5) {
        _ => todo!(),
    }
}
`,
      solution: R`fn fizzbuzz(n: u32) -> String {
    match (n % 3, n % 5) {
        (0, 0) => String::from("FizzBuzz"),
        (0, _) => String::from("Fizz"),
        (_, 0) => String::from("Buzz"),
        _ => n.to_string(),
    }
}
`,
      tests: R`fn main() {
    let mut ligne = Vec::new();
    for n in 1..=15 {
        ligne.push(fizzbuzz(n));
    }
    println!("{}", ligne.join(" "));
    println!("{}", fizzbuzz(30));
}`,
      expected: "1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz\nFizzBuzz\n",
      hint: "(0, 0) => String::from(\"FizzBuzz\"), puis (0, _) et (_, 0), et enfin _ => n.to_string(). L'ordre des bras compte : le premier qui correspond gagne."
    }
  }
];
