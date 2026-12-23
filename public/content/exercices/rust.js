/* Exercices courts du cours Rust : chaque code (complété ou corrigé) est exécuté par minirust et comparé à rustc
   (scripts/validate.mjs). Les exercices « ligne » partent d'un programme que le compilateur refuse. */
const R = String.raw;

export default {
  "rs-01": [
    { type: "sortie", lang: "rust", consigne: "Qu'affiche ce programme ?", code: R`fn main() {
    let x = 5;
    let x = x * 2;
    {
        let x = "dans le bloc";
        println!("{x}");
    }
    println!("{x}");
}`, reponse: "dans le bloc\n10",
      explain: R`Chaque @@let@@ crée une nouvelle variable qui masque la précédente. Celle du bloc disparaît à la fin du bloc : on retrouve @@x = 10@@.` },
    { type: "ligne", lang: "rust", consigne: "Le compilateur refuse ce programme (E0384). Quelle ligne corriger ?", code: R`fn main() {
    let total = 0;
    for prix in [12, 30, 8] {
        total += prix;
    }
    println!("{total}");
}`, ligne: 2, correction: R`    let mut total = 0;`,
      explain: R`Une variable est immuable par défaut : pour l'augmenter dans la boucle, il faut la déclarer avec @@let mut@@.` }
  ],
  "rs-02": [
    { type: "ligne", lang: "rust", consigne: "La fonction devrait renvoyer le carré, mais le compilateur refuse (mismatched types). Quelle ligne corriger ?", code: R`fn carre(x: i32) -> i32 {
    x * x;
}

fn main() {
    println!("{}", carre(7));
}`, ligne: 2, correction: R`    x * x`,
      explain: R`Avec le point-virgule, @@x * x@@ devient une instruction et le corps renvoie @@()@@. Sans lui, c'est la valeur de la fonction.` }
  ],
  "rs-04": [
    { type: "ligne", lang: "rust", consigne: "Erreur E0382 : on veut garder les deux chaînes. Quelle ligne corriger ?", code: R`fn main() {
    let ville = String::from("Dakar");
    let autre = ville;
    println!("{ville} et {autre}");
}`, ligne: 3, correction: R`    let autre = ville.clone();`,
      explain: R`@@let autre = ville;@@ déplace la chaîne : @@ville@@ n'est plus utilisable. @@clone()@@ copie le texte, et chacune a son propriétaire. Si @@autre@@ ne faisait que lire, une référence @@&ville@@ suffirait.` },
    { type: "sortie", lang: "rust", consigne: "Qu'affiche ce programme ?", code: R`fn main() {
    let a = [1, 2, 3];
    let mut b = a;
    b[0] = 99;
    let s = String::from("x");
    let mut t = s.clone();
    t.push('y');
    println!("{} {} {s} {t}", a[0], b[0]);
}`, reponse: "1 99 x xy",
      explain: R`Un tableau d'entiers est Copy : @@b@@ est une copie indépendante. @@clone@@ copie aussi le texte : modifier @@t@@ ne touche pas @@s@@.` }
  ],
  "rs-05": [
    { type: "ligne", lang: "rust", consigne: "Erreur E0502. Quelle ligne déplacer ou corriger pour que le programme compile et affiche 1 puis [1, 2, 3, 4] ?", code: R`fn main() {
    let mut v = vec![1, 2, 3];
    let premier = &v[0];
    v.push(4);
    println!("{premier}");
    println!("{:?}", v);
}`, ligne: 3, correction: R`    let premier = v[0];`,
      explain: R`@@v[0]@@ est un @@i32@@, donc Copy : en le copiant au lieu de l'emprunter, plus aucune référence vers @@v@@ ne gêne @@push@@.` },
    { type: "trous", lang: "rust", consigne: "Complète la signature pour que la fonction modifie le vecteur de l'appelant, et l'appel qui va avec.", code: R`fn doubler(v: ⟦&mut⟧ Vec<i32>) {
    for x in v.iter_mut() {
        *x *= 2;
    }
}

fn main() {
    let mut notes = vec![3, 5];
    doubler(⟦&mut⟧ notes);
    println!("{:?}", notes);
}`, attendu: "[6, 10]",
      explain: R`Pour modifier sans prendre la possession, on emprunte en écriture : @@&mut@@ dans la signature et à l'appel, sur une variable déclarée @@mut@@.` }
  ],
  "rs-08": [
    { type: "trous", lang: "rust", consigne: "Complète le match pour traiter une division qui peut échouer.", code: R`fn diviser(a: i32, b: i32) -> Option<i32> {
    if b == 0 { ⟦None⟧ } else { Some(a / b) }
}

fn main() {
    match diviser(17, 5) {
        ⟦Some⟧(q) => println!("quotient {q}"),
        None => println!("impossible"),
    }
    println!("{}", diviser(1, 0).unwrap_or(-1));
}`, attendu: "quotient 3\n-1",
      explain: R`Une @@Option@@ vaut @@Some(valeur)@@ ou @@None@@ ; @@unwrap_or@@ donne une valeur de secours au lieu de paniquer.` },
    { type: "sortie", lang: "rust", consigne: "Qu'affiche ce programme ?", code: R`fn main() {
    for n in [0, 7, 42, 100] {
        let s = match n {
            0 => "zéro",
            1..=9 => "chiffre",
            x if x % 2 == 0 => "pair",
            _ => "autre",
        };
        print!("{s} ");
    }
    println!();
}`, reponse: "zéro chiffre pair pair",
      explain: R`Les bras sont essayés dans l'ordre : 42 et 100 ne sont pas entre 1 et 9, mais la garde @@x % 2 == 0@@ les attrape.` }
  ],
  "rs-09": [
    { type: "ordre", lang: "rust", consigne: "Remets les lignes dans l'ordre pour compter les mots et afficher le plus fréquent.", avant: "use std::collections::HashMap;\n\nfn main() {", apres: "}", lignes: [
      R`    let texte = "un deux un trois un deux";`,
      R`    let mut compte: HashMap<&str, u32> = HashMap::new();`,
      R`    for mot in texte.split_whitespace() {`,
      R`        *compte.entry(mot).or_insert(0) += 1;`,
      R`    }`,
      R`    let (mot, n) = compte.iter().max_by_key(|(_, &n)| n).unwrap();`,
      R`    println!("{mot} {n}");`
    ], attendu: "un 3",
      explain: R`On crée le dictionnaire, on le remplit avec @@entry(…).or_insert(0)@@ dans la boucle, puis on cherche la paire de plus grand compte.` }
  ],
  "rs-10": [
    { type: "trous", lang: "rust", consigne: "Complète pour propager l'erreur de conversion à l'appelant.", code: R`fn double(s: &str) -> ⟦Result⟧<i32, std::num::ParseIntError> {
    let n: i32 = s.trim().parse()⟦?⟧;
    Ok(n * 2)
}

fn main() {
    println!("{:?}", double(" 21 "));
    println!("{}", double("x").is_err());
}`, attendu: "Ok(42)\ntrue",
      explain: R`La fonction peut échouer : elle renvoie un @@Result@@. L'opérateur @@?@@ donne la valeur sur @@Ok@@, et renvoie l'erreur sur @@Err@@.` }
  ],
  "rs-12": [
    { type: "sortie", lang: "rust", consigne: "Qu'affiche ce programme ?", code: R`fn main() {
    let v = vec![1, 2, 3, 4, 5, 6];
    let r: Vec<i32> = v.iter().filter(|&&x| x % 2 == 0).map(|x| x * x).collect();
    let s: i32 = v.iter().skip(4).sum();
    println!("{:?} {s}", r);
}`, reponse: "[4, 16, 36] 11",
      explain: R`On garde les pairs (2, 4, 6), on les met au carré ; @@skip(4)@@ saute les quatre premiers : 5 + 6 = 11.` }
  ]
};
