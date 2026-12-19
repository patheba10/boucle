/* minirust : l'interpréteur Rust du navigateur. Les vérifications du compilateur enseignées dans le cours (possession,
   emprunts, mutabilité, durées de vie, types, match exhaustif), l'exécution (formatage, collections, traits,
   itérateurs, erreurs) et les paniques, au format de rustc. La parité complète avec rustc est vérifiée par
   scripts/validate.mjs sur tout le contenu du cours. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { rustProgram } from "../../public/assets/js/lib/engines.js";

const RUNNER = fileURLToPath(new URL("../../scripts/run_py.py", import.meta.url));
const rust = (code, stdin = "") => JSON.parse(spawnSync("python3", [RUNNER], { input: JSON.stringify({ code: rustProgram(code), stdin }), encoding: "utf8" }).stdout);
const refus = (code, codeErreur) => {
  const r = rust(code);
  assert.equal(r.out, "", "rien ne s'exécute quand la compilation échoue");
  assert.match(r.err, new RegExp("^CompilationEchouee: error\\[" + codeErreur + "\\]"));
  return r.err;
};

test("programme complet : structures, traits, collections, itérateurs, formatage", () => {
  const r = rust(`use std::collections::HashMap;
use std::fmt;
#[derive(Debug, Clone, PartialEq)]
struct P { x: i32, y: i32 }
impl fmt::Display for P { fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result { write!(f, "({}, {})", self.x, self.y) } }
fn main() {
    let p = P { x: 1, y: -2 };
    println!("{p} {:?} {}", p, p == p.clone());
    let mut m: HashMap<&str, i32> = HashMap::new();
    for w in "a b a c a".split(' ') { *m.entry(w).or_insert(0) += 1; }
    let mut v: Vec<_> = m.into_iter().collect();
    v.sort();
    println!("{:?}", v);
    let pairs: Vec<i32> = (1..=6).filter(|x| x % 2 == 0).map(|x| x * x).collect();
    println!("{:?} {} {:>5}|{:<4}|{:.3}", pairs, pairs.iter().sum::<i32>(), "ab", 7, 2.0f64.sqrt());
}`);
  assert.equal(r.err, null);
  assert.equal(r.out, "(1, -2) P { x: 1, y: -2 } true\n[(\"a\", 3), (\"b\", 1), (\"c\", 1)]\n[4, 16, 36] 56    ab|7   |1.414\n");
});

test("possession : utilisation après déplacement (E0382), y compris dans une boucle et par un for", () => {
  const e = refus(`fn main() { let s = String::from("a"); let t = s; println!("{s}"); }`, "E0382");
  assert.match(e, /borrow of moved value: `s`/);
  assert.match(e, /has type `String`, which does not implement the `Copy` trait/);
  refus(`fn prendre(s: String) {}
fn main() { let s = String::from("a"); for _ in 0..2 { prendre(s); } }`, "E0382");
  assert.match(refus(`fn main() { let v = vec![1]; for x in v {} println!("{}", v.len()); }`, "E0382"), /into_iter/);
  assert.equal(rust(`fn main() { let a = 5; let b = a; let s = String::from("x"); let t = s.clone(); println!("{a}{b}{s}{t}"); }`).out, "55xx\n");
});

test("emprunts : E0502, E0499, E0505, et un emprunt qui s'arrête à sa dernière utilisation", () => {
  refus(`fn main() { let mut v = vec![1]; let p = &v[0]; v.push(2); println!("{p}"); }`, "E0502");
  refus(`fn main() { let mut s = String::new(); let a = &mut s; let b = &mut s; a.push('x'); b.push('y'); }`, "E0499");
  refus(`fn main() { let s = String::from("a"); let r = &s; let t = s; println!("{r}"); }`, "E0505");
  refus(`fn main() { let mut v = vec![1, 2]; for x in &v { if *x == 1 { v.push(3); } } }`, "E0502");
  const r = rust(`fn main() { let mut v = vec![1, 2]; let p = &v[0]; println!("{p}"); v.push(3); println!("{:?}", v); }`);
  assert.equal(r.err, null); assert.equal(r.out, "1\n[1, 2, 3]\n");
});

test("mutabilité : E0384, E0596 (variable et référence partagée), E0594", () => {
  assert.match(refus(`fn main() { let x = 1; x = 2; }`, "E0384"), /help: consider making this binding mutable: `mut x`/);
  refus(`fn main() { let v = Vec::new(); v.push(1); }`, "E0596");
  assert.match(refus(`fn f(v: &Vec<i32>) { v.push(1); }
fn main() { let mut v = vec![]; f(&v); }`, "E0596"), /behind a `&` reference/);
  refus(`struct P { x: i32 }
fn main() { let p = P { x: 1 }; p.x = 2; }`, "E0594");
});

test("durées de vie et références pendantes : E0106, E0597, E0515", () => {
  refus(`fn f(a: &str, b: &str) -> &str { a }
fn main() {}`, "E0106");
  refus(`fn main() { let r; { let x = 5; r = &x; } println!("{r}"); }`, "E0597");
  refus(`fn f(x: &i32) -> &String { let s = String::new(); &s }
fn main() {}`, "E0515");
  assert.equal(rust(`fn f<'a>(a: &'a str, b: &'a str) -> &'a str { if a.len() > b.len() { a } else { b } }
fn main() { println!("{}", f("ab", "c")); }`).out, "ab\n");
});

test("types et contrôle : point-virgule de trop, mélange de types, match non exhaustif, nom inconnu", () => {
  assert.match(refus(`fn c(x: i32) -> i32 { x * x; }
fn main() {}`, "E0308"), /remove this semicolon/);
  refus(`fn main() { let a: i32 = 1; let b: usize = 2; let c = a + b; }`, "E0308");
  refus(`fn main() { let v = vec![1]; let i: i32 = 0; println!("{}", v[i]); }`, "E0277");
  assert.match(refus(`enum F { A, B, C }
fn main() { let f = F::A; match f { F::A => {}, F::B => {} } }`, "E0004"), /`F::C` not covered/);
  assert.match(refus(`fn main() { let total = 1; println!("{}", totl); }`, "E0425"), /a local variable with a similar name exists: `total`/);
});

test("paniques : indice, dépassement, unwrap, division, chaîne coupée ; la sortie déjà produite est conservée", () => {
  const p = (code) => { const r = rust(code); assert.match(r.err, /^ProgrammePanique: thread 'main' panicked at src\/main\.rs:\d+:\d+:\n/); return r; };
  const r = p(`fn main() { println!("avant"); let v: Vec<i32> = vec![1]; let i = 3; println!("{}", v[i]); }`);
  assert.equal(r.out, "avant\n"); assert.match(r.err, /index out of bounds: the len is 1 but the index is 3/);
  assert.match(p(`fn main() { let mut x: u8 = 255; x += 1; }`).err, /attempt to add with overflow/);
  assert.match(p(`fn main() { let o: Option<i32> = None; o.unwrap(); }`).err, /called `Option::unwrap\(\)` on a `None` value/);
  assert.match(p(`fn main() { let s = "été"; println!("{}", &s[0..1]); }`).err, /not a char boundary; it is inside 'é' \(bytes 0..2\)/);
  assert.match(p(`fn main() { todo!() }`).err, /not yet implemented/);
});

test("erreurs : Result, opérateur ?, type d'erreur à soi avec Display", () => {
  const r = rust(`use std::fmt;
#[derive(Debug)]
enum E { Vide, Mauvais(String) }
impl fmt::Display for E { fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result { match self { E::Vide => write!(f, "vide"), E::Mauvais(s) => write!(f, "mauvais : {s}") } } }
fn lire(s: &str) -> Result<i32, E> { if s.is_empty() { return Err(E::Vide); } s.parse::<i32>().map_err(|_| E::Mauvais(s.to_string())) }
fn somme(a: &str, b: &str) -> Result<i32, E> { Ok(lire(a)? + lire(b)?) }
fn main() { println!("{:?}", somme("2", "40")); if let Err(e) = somme("2", "x") { println!("{e}"); } println!("{:?}", somme("", "1")); println!("{:?}", "12a".parse::<u8>()); }`);
  assert.equal(r.err, null);
  assert.equal(r.out, "Ok(42)\nmauvais : x\nErr(Vide)\nErr(ParseIntError { kind: InvalidDigit })\n");
});

test("modules, génériques, objets trait, surcharge d'opérateur, closures qui capturent", () => {
  const r = rust(`use std::ops::Add;
mod m { pub fn f() -> i32 { g() + 1 } fn g() -> i32 { 41 } pub mod n { pub fn h() -> &'static str { "h" } } }
trait T { fn nom(&self) -> String; fn dire(&self) -> String { format!("je suis {}", self.nom()) } }
struct A; struct B;
impl T for A { fn nom(&self) -> String { "A".into() } }
impl T for B { fn nom(&self) -> String { "B".into() } fn dire(&self) -> String { "B !".into() } }
#[derive(Debug, Clone, Copy)] struct V(i32, i32);
impl Add for V { type Output = V; fn add(self, o: V) -> V { V(self.0 + o.0, self.1 + o.1) } }
fn max<T: PartialOrd + Copy>(v: &[T]) -> T { let mut m = v[0]; for &x in v { if x > m { m = x; } } m }
fn main() {
    let xs: Vec<Box<dyn T>> = vec![Box::new(A), Box::new(B)];
    for x in &xs { println!("{}", x.dire()); }
    println!("{} {} {:?} {} {}", m::f(), m::n::h(), V(1, 2) + V(3, 4), max(&[3, 9, 2]), max(&['a', 'z']));
    let mut n = 0; let mut inc = || n += 2; inc(); inc(); println!("{n}");
}`);
  assert.equal(r.err, null);
  assert.equal(r.out, "je suis A\nB !\n42 h V(4, 6) 9 z\n4\n");
});

test("entrée standard : read_line et lines", () => {
  const r = rust(`use std::io;
fn main() { let mut s = String::new(); io::stdin().read_line(&mut s).unwrap(); let n: i32 = s.trim().parse().unwrap(); println!("{}", n * 2); }`, "21\n");
  assert.equal(r.err, null); assert.equal(r.out, "42\n");
});
