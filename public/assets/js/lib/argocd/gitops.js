/* git dans le terminal simulé, réduit à ce qu'il faut pour le GitOps : un dépôt local (branche main) relié à un
   dépôt distant que lit Argo CD. init, clone, status, add, rm, commit, push, pull, log, diff, revert, remote.
   Le dépôt distant vit dans sh.gitsrv[url] : { head, commits } ; les commits sont des instantanés complets.
   Sorties au format de git 2.43. Testé dans tests/unit/argocd.test.mjs. */
import { COMMANDS, EXTRA_CHECKS, SETUP_HOOKS } from "../shell/commands.js";

class GitErr extends Error { constructor(msg, code = 1) { super(msg); this.code = code; } }

function fnv(str, seed) { let h = (0x811c9dc5 ^ seed) >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); }
const sha = (s) => [1, 2, 3, 4, 5].map((k) => fnv(s, k * 7919)).join("");
export const short = (id) => id.slice(0, 7);
const lines = (s) => (s === undefined || s === "" ? [] : s.replace(/\n$/, "").split("\n"));
const sameTree = (a, b) => { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every((k) => k in b && a[k] === b[k]); };

/** Opérations de diff (plus longue sous-séquence commune) : [" x", "-y", "+z"]. */
export function diffOps(a, b) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { ops.push(" " + a[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push("-" + a[i++]); else ops.push("+" + b[j++]); }
  while (i < n) ops.push("-" + a[i++]);
  while (j < m) ops.push("+" + b[j++]);
  return ops;
}

/* ------------------------------------------------------------------ état */
function st(sh) {
  if (!sh.git) sh.git = { repos: {}, objs: {}, clock: 0 };
  if (!sh.gitsrv) sh.gitsrv = {};
  return sh.git;
}
function newCommit(sh, parent, msg, tree) {
  const g = st(sh); g.clock += 1;
  const id = sha(JSON.stringify([parent, msg, tree, g.clock]));
  g.objs[id] = { id, parent, msg, tree: { ...tree }, at: g.clock };
  return g.objs[id];
}
const obj = (sh, id) => (id ? st(sh).objs[id] : null);
/** Le commit de tête du dépôt distant (branche main), ou null. */
export function remoteHead(sh, url) { const r = (sh.gitsrv || {})[url]; return r && r.head ? obj(sh, r.head) : null; }
/** Résout HEAD, main, une branche distante ou un préfixe de commit sur le dépôt distant. */
export function resolveRemote(sh, url, rev) {
  const r = (sh.gitsrv || {})[url]; if (!r) return null;
  if (!rev || rev === "HEAD" || rev === "main") return obj(sh, r.head);
  if (/^[0-9a-f]{4,40}$/.test(rev)) { let c = obj(sh, r.head); while (c) { if (c.id.startsWith(rev)) return c; c = obj(sh, c.parent); } }
  return null;
}
function ancestors(sh, id) { const out = []; for (let c = obj(sh, id); c; c = obj(sh, c.parent)) out.push(c.id); return out; }

function findRepo(sh) {
  const g = st(sh);
  for (let d = sh.cwd; ; d = d.slice(0, d.lastIndexOf("/")) || "/") { if (g.repos[d]) return { dir: d, repo: g.repos[d] }; if (d === "/") break; }
  throw new GitErr("fatal: not a git repository (or any of the parent directories): .git", 128);
}

/** Fichiers de la copie de travail (chemins relatifs), sans .git. */
function worktree(sh, dir) {
  const out = {};
  const walk = (d, rel) => {
    let node; try { node = sh.fs.stat(d, sh.user); } catch { return; }
    for (const n of Object.keys(node.children || {}).sort()) {
      if (n === ".git") continue;
      const p = d + "/" + n; const s = sh.fs.stat(p, sh.user);
      if (s.t === "d") walk(p, rel + n + "/"); else if (s.t === "f") out[rel + n] = sh.fs.read(p, sh.user);
    }
  };
  walk(dir, ""); return out;
}
function writeTree(sh, dir, from, to) {
  for (const p of Object.keys(from)) if (!(p in to)) { try { sh.fs.remove(dir + "/" + p, sh.user); } catch { /* déjà supprimé */ } }
  for (const [p, t] of Object.entries(to)) {
    const full = dir + "/" + p; const parent = full.slice(0, full.lastIndexOf("/"));
    if (!sh.fs.exists(parent)) sh.fs.mkdir(parent, sh.user, { parents: true });
    sh.fs.write(full, t, sh.user);
  }
}
const headTree = (sh, repo) => { const c = obj(sh, repo.head); return c ? c.tree : {}; };

/** Crée un dépôt local (et son dépôt distant s'il est donné) avec une suite de commits déjà poussés. */
export function seedRepo(sh, { dir, url, commits = [], pushed = true }) {
  const g = st(sh);
  sh.fs.mkdir(dir + "/.git", sh.user, { parents: true });
  const repo = g.repos[dir] = { head: null, index: {}, origin: url || null, upstream: null };
  let tree = {};
  for (const c of commits) {
    tree = { ...tree, ...(c.files || {}) };
    for (const p of c.remove || []) delete tree[p];
    repo.head = newCommit(sh, repo.head, c.msg, tree).id;
  }
  repo.index = { ...tree };
  writeTree(sh, dir, {}, tree);
  if (url) { sh.gitsrv[url] = sh.gitsrv[url] || { head: null }; if (pushed) { sh.gitsrv[url].head = repo.head; repo.upstream = repo.head; } }
  return repo;
}

/* ------------------------------------------------------------------ commandes */
function relPaths(sh, dir, args) {
  return args.map((a) => { const p = sh.abs(a); if (p !== dir && !p.startsWith(dir + "/")) throw new GitErr("fatal: " + a + ": '" + a + "' is outside repository at '" + dir + "'", 128); return p === dir ? "" : p.slice(dir.length + 1); });
}
const under = (p, rel) => rel === "" || p === rel || p.startsWith(rel.replace(/\/$/, "") + "/");

function status(sh, dir, repo, shortFmt) {
  const head = headTree(sh, repo); const wt = worktree(sh, dir); const idx = repo.index;
  const staged = [], unstaged = [], untracked = [];
  for (const p of [...new Set([...Object.keys(head), ...Object.keys(idx)])].sort()) {
    if (!(p in head)) staged.push(["new file", p]); else if (!(p in idx)) staged.push(["deleted", p]); else if (head[p] !== idx[p]) staged.push(["modified", p]);
  }
  for (const p of Object.keys(idx).sort()) { if (!(p in wt)) unstaged.push(["deleted", p]); else if (wt[p] !== idx[p]) unstaged.push(["modified", p]); }
  for (const p of Object.keys(wt).sort()) if (!(p in idx)) untracked.push(p);
  if (shortFmt) {
    const code = { "new file": "A", modified: "M", deleted: "D" };
    const all = new Map();
    for (const [k, p] of staged) all.set(p, code[k] + " ");
    for (const [k, p] of unstaged) all.set(p, (all.get(p) || " ")[0] + code[k]);
    return [...[...all.entries()].sort().map(([p, c]) => c + " " + p), ...untracked.map((p) => "?? " + p)].join("\n") + (all.size || untracked.length ? "\n" : "");
  }
  let out = "On branch main\n";
  if (repo.origin) {
    const ahead = repo.upstream === repo.head ? 0 : ancestors(sh, repo.head).indexOf(repo.upstream);
    out += !repo.upstream ? "" : ahead > 0 ? "Your branch is ahead of 'origin/main' by " + ahead + " commit" + (ahead > 1 ? "s" : "") + ".\n  (use \"git push\" to publish your local commits)\n" : "Your branch is up to date with 'origin/main'.\n";
  }
  if (!repo.head && !staged.length && !untracked.length) return out + "\nNo commits yet\n\nnothing to commit (create/copy files and use \"git add\" to track)\n";
  if (!repo.head) out += "\nNo commits yet\n";
  if (staged.length) out += "\nChanges to be committed:\n  (use \"git restore --staged <file>...\" to unstage)\n" + staged.map(([k, p]) => "\t" + (k + ":").padEnd(12) + p + "\n").join("");
  if (unstaged.length) out += "\nChanges not staged for commit:\n  (use \"git add <file>...\" to update what will be committed)\n  (use \"git restore <file>...\" to discard changes in working directory)\n" + unstaged.map(([k, p]) => "\t" + (k + ":").padEnd(12) + p + "\n").join("");
  if (untracked.length) out += "\nUntracked files:\n  (use \"git add <file>...\" to include in what will be committed)\n" + untracked.map((p) => "\t" + p + "\n").join("");
  if (!staged.length && !unstaged.length && !untracked.length) out += "\nnothing to commit, working tree clean\n";
  else if (!staged.length) out += "\nno changes added to commit (use \"git add\" and/or \"git commit -a\")\n";
  return out;
}

function stats(a, b) {
  let files = 0, ins = 0, del = 0;
  for (const p of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[p] === b[p]) continue; files++;
    for (const op of diffOps(lines(a[p]), lines(b[p]))) { if (op[0] === "+") ins++; else if (op[0] === "-") del++; }
  }
  return " " + files + " file" + (files > 1 ? "s" : "") + " changed" + (ins ? ", " + ins + " insertion" + (ins > 1 ? "s" : "") + "(+)" : "") + (del ? ", " + del + " deletion" + (del > 1 ? "s" : "") + "(-)" : "") + "\n";
}

function unified(path, a, b) {
  const ops = diffOps(lines(a), lines(b)); if (!ops.some((o) => o[0] !== " ")) return "";
  let out = "diff --git a/" + path + " b/" + path + "\n" + (a === undefined ? "new file mode 100644\n" : b === undefined ? "deleted file mode 100644\n" : "") + "--- " + (a === undefined ? "/dev/null" : "a/" + path) + "\n+++ " + (b === undefined ? "/dev/null" : "b/" + path) + "\n";
  // Un seul bloc, avec trois lignes de contexte autour des changements.
  const ch = ops.map((o, i) => (o[0] !== " " ? i : -1)).filter((i) => i >= 0);
  const from = Math.max(0, ch[0] - 3), to = Math.min(ops.length, ch[ch.length - 1] + 4);
  const before = ops.slice(0, from).filter((o) => o[0] !== "+").length, beforeB = ops.slice(0, from).filter((o) => o[0] !== "-").length;
  const seg = ops.slice(from, to);
  out += "@@ -" + (before + 1) + "," + seg.filter((o) => o[0] !== "+").length + " +" + (beforeB + 1) + "," + seg.filter((o) => o[0] !== "-").length + " @@\n" + seg.join("\n") + "\n";
  return out;
}

function revParse(sh, repo, ref) {
  if (!ref || ref === "HEAD" || ref === "main") { if (!repo.head) throw new GitErr("fatal: ambiguous argument 'HEAD': unknown revision or path not in the working tree.", 128); return obj(sh, repo.head); }
  const m = /^HEAD~(\d+)$/.exec(ref) || (ref === "HEAD^" ? [0, "1"] : null);
  if (m) { let c = obj(sh, repo.head); for (let i = 0; i < +m[1] && c; i++) c = obj(sh, c.parent); if (!c) throw new GitErr("fatal: ambiguous argument '" + ref + "': unknown revision or path not in the working tree.", 128); return c; }
  if (ref === "origin/main" && repo.upstream) return obj(sh, repo.upstream);
  const c = ancestors(sh, repo.head).map((id) => obj(sh, id)).find((x) => ref.length >= 4 && x.id.startsWith(ref));
  if (!c) throw new GitErr("fatal: bad revision '" + ref + "'", 128);
  return c;
}

function git(sh, args, io) {
  const g = st(sh);
  if (args[0] === "-C") { const save = sh.cwd; sh.cwd = sh.abs(args[1]); try { return git(sh, args.slice(2), io); } finally { sh.cwd = save; } }
  const [sub, ...rest] = args;
  if (!sub || sub === "help" || sub === "--help") { io.out("usage: git [-C <path>] <command> [<args>]\n\nCommandes simulées : init, clone, status, add, rm, commit, push, pull, log, diff, revert, remote\n"); return 0; }
  if (sub === "--version" || sub === "version") { io.out("git version 2.43.0\n"); return 0; }
  if (sub === "config") return 0;
  if (sub === "init") {
    const dir = sh.abs(rest.find((a) => !a.startsWith("-")) || ".");
    const again = !!g.repos[dir];
    if (!sh.fs.exists(dir)) sh.fs.mkdir(dir, sh.user, { parents: true });
    if (!again) { sh.fs.mkdir(dir + "/.git", sh.user, { parents: true }); g.repos[dir] = { head: null, index: {}, origin: null, upstream: null }; }
    io.out((again ? "Reinitialized existing" : "Initialized empty") + " Git repository in " + dir + "/.git/\n"); return 0;
  }
  if (sub === "clone") {
    const [url, d] = rest.filter((a) => !a.startsWith("-"));
    if (!url) throw new GitErr("fatal: You must specify a repository to clone.", 129);
    const name = d || url.replace(/\/$/, "").split("/").pop().replace(/\.git$/, "");
    const dir = sh.abs(name);
    if (sh.fs.exists(dir) && Object.keys(sh.fs.stat(dir, sh.user).children || {}).length) throw new GitErr("fatal: destination path '" + name + "' already exists and is not an empty directory.", 128);
    const srv = sh.gitsrv[url];
    io.err("Cloning into '" + name + "'...\n");
    if (!srv) throw new GitErr("remote: Repository not found.\nfatal: repository '" + url + "' not found", 128);
    sh.fs.mkdir(dir + "/.git", sh.user, { parents: true });
    const tree = srv.head ? obj(sh, srv.head).tree : {};
    g.repos[dir] = { head: srv.head, index: { ...tree }, origin: url, upstream: srv.head };
    writeTree(sh, dir, {}, tree);
    if (!srv.head) io.err("warning: You appear to have cloned an empty repository.\n");
    return 0;
  }
  const { dir, repo } = findRepo(sh);
  switch (sub) {
    case "status": io.out(status(sh, dir, repo, rest.includes("-s") || rest.includes("--short"))); return 0;
    case "add": {
      const all = rest.includes("-A") || rest.includes("--all");
      const paths = rest.filter((a) => !a.startsWith("-"));
      if (!all && !paths.length) { io.err("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?\n"); return 0; }
      const rels = all ? [""] : relPaths(sh, dir, paths);
      const wt = worktree(sh, dir);
      for (const rel of rels) {
        const hit = Object.keys(wt).filter((p) => under(p, rel)).concat(Object.keys(repo.index).filter((p) => under(p, rel)));
        if (!hit.length) throw new GitErr("fatal: pathspec '" + (paths[rels.indexOf(rel)] || rel) + "' did not match any files", 128);
        for (const p of hit) { if (p in wt) repo.index[p] = wt[p]; else delete repo.index[p]; }
      }
      return 0;
    }
    case "rm": {
      const cached = rest.includes("--cached"); const rec = rest.includes("-r");
      for (const rel of relPaths(sh, dir, rest.filter((a) => !a.startsWith("-")))) {
        const hit = Object.keys(repo.index).filter((p) => (rec ? under(p, rel) : p === rel));
        if (!hit.length) throw new GitErr("fatal: pathspec '" + rel + "' did not match any files", 128);
        for (const p of hit) { delete repo.index[p]; if (!cached) { try { sh.fs.remove(dir + "/" + p, sh.user); } catch { /* absent */ } } io.out("rm '" + p + "'\n"); }
      }
      return 0;
    }
    case "commit": {
      let msg = null; const all = rest.some((a) => /^-[a-z]*a[a-z]*$/.test(a) && a !== "--amend");
      for (let i = 0; i < rest.length; i++) { if (rest[i] === "-m" || /^-[a-z]*m$/.test(rest[i])) msg = rest[++i]; else if (rest[i].startsWith("--message=")) msg = rest[i].slice(10); }
      if (all) { const wt = worktree(sh, dir); for (const p of Object.keys(repo.index)) { if (p in wt) repo.index[p] = wt[p]; else delete repo.index[p]; } }
      if (msg === null) throw new GitErr("Boucle : écris le message avec -m, par exemple git commit -m \"Passe la boutique en 1.1\" (l'éditeur de texte n'est pas simulé).");
      if (!msg.trim()) throw new GitErr("Aborting commit due to empty commit message.");
      const head = headTree(sh, repo);
      if (sameTree(head, repo.index)) { io.out(status(sh, dir, repo, false).replace(/^On branch main\n/, "On branch main\n")); return 1; }
      const first = !repo.head;
      const c = newCommit(sh, repo.head, msg, repo.index);
      repo.head = c.id;
      io.out("[main " + (first ? "(root-commit) " : "") + short(c.id) + "] " + msg.split("\n")[0] + "\n" + stats(head, c.tree));
      return 0;
    }
    case "push": {
      if (!repo.origin) throw new GitErr("fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>", 128);
      const pos = rest.filter((a) => !a.startsWith("-"));
      if (pos[0] && pos[0] !== "origin") throw new GitErr("fatal: '" + pos[0] + "' does not appear to be a git repository\nfatal: Could not read from remote repository.", 128);
      if (pos[1] && pos[1] !== "main" && pos[1] !== "HEAD") throw new GitErr("error: src refspec " + pos[1] + " does not match any\nerror: failed to push some refs to '" + repo.origin + "'");
      if (!repo.head) throw new GitErr("error: src refspec main does not match any\nerror: failed to push some refs to '" + repo.origin + "'");
      const srv = sh.gitsrv[repo.origin] = sh.gitsrv[repo.origin] || { head: null };
      if (srv.head === repo.head) { io.err("Everything up-to-date\n"); repo.upstream = repo.head; return 0; }
      if (srv.head && !ancestors(sh, repo.head).includes(srv.head)) throw new GitErr("To " + repo.origin + "\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs to '" + repo.origin + "'\nhint: Updates were rejected because the remote contains work that you do not\nhint: have locally. Integrate the remote changes (e.g. 'git pull') before pushing again.");
      const old = srv.head; srv.head = repo.head; repo.upstream = repo.head;
      io.err("To " + repo.origin + "\n" + (old ? "   " + short(old) + ".." + short(repo.head) + "  main -> main\n" : " * [new branch]      main -> main\n") + (rest.includes("-u") || rest.includes("--set-upstream") ? "branch 'main' set up to track 'origin/main'.\n" : ""));
      return 0;
    }
    case "pull": case "fetch": {
      const srv = repo.origin && sh.gitsrv[repo.origin];
      if (!srv) throw new GitErr("fatal: 'origin' does not appear to be a git repository", 128);
      if (!srv.head || srv.head === repo.head || ancestors(sh, repo.head).includes(srv.head)) { if (sub === "pull") io.out("Already up to date.\n"); return 0; }
      if (sub === "fetch") { io.err("From " + repo.origin + "\n   " + short(repo.upstream || repo.head || "0000000") + ".." + short(srv.head) + "  main       -> origin/main\n"); return 0; }
      if (repo.head && !ancestors(sh, srv.head).includes(repo.head)) throw new GitErr("Boucle : les historiques ont divergé ; ce cas (merge ou rebase) est traité dans le cours Git.");
      const from = headTree(sh, repo); const to = obj(sh, srv.head).tree;
      io.out("Updating " + short(repo.head || srv.head) + ".." + short(srv.head) + "\nFast-forward\n" + stats(from, to));
      writeTree(sh, dir, from, to); repo.head = srv.head; repo.upstream = srv.head; repo.index = { ...to };
      return 0;
    }
    case "log": {
      const oneline = rest.includes("--oneline"); let n = Infinity;
      for (let i = 0; i < rest.length; i++) { if (rest[i] === "-n") n = +rest[++i]; else if (/^-\d+$/.test(rest[i])) n = +rest[i].slice(1); else if (rest[i].startsWith("--max-count=")) n = +rest[i].slice(12); }
      if (!repo.head) throw new GitErr("fatal: your current branch 'main' does not have any commits yet", 128);
      const out = [];
      for (const id of ancestors(sh, repo.head).slice(0, n)) {
        const c = obj(sh, id);
        const deco = [id === repo.head ? "HEAD -> main" : "", id === repo.upstream ? "origin/main" : ""].filter(Boolean).join(", ");
        if (oneline) out.push(short(id) + (deco ? " (" + deco + ")" : "") + " " + c.msg.split("\n")[0]);
        else out.push("commit " + id + (deco ? " (" + deco + ")" : "") + "\nAuthor: Élève <eleve@boucle.dev>\nDate:   " + new Date(Date.UTC(2026, 10, 12, 9, 30) + c.at * 60000).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/, "$1 $3 $2 $5 $4 +0000") + "\n\n    " + c.msg.split("\n").join("\n    ") + "\n");
      }
      io.out(out.join(oneline ? "\n" : "\n") + "\n"); return 0;
    }
    case "diff": {
      const staged = rest.includes("--staged") || rest.includes("--cached");
      const a = staged ? headTree(sh, repo) : repo.index; const b = staged ? repo.index : Object.fromEntries(Object.entries(worktree(sh, dir)).filter(([p]) => p in repo.index));
      if (!staged) for (const p of Object.keys(repo.index)) if (!(p in b)) b[p] = undefined;
      io.out([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((p) => unified(p, a[p], b[p])).join("")); return 0;
    }
    case "revert": {
      const ref = rest.find((a) => !a.startsWith("-"));
      if (!ref) throw new GitErr("usage: git revert [--[no-]edit] [-n] <commit>...", 129);
      const wt = worktree(sh, dir);
      if (!sameTree(headTree(sh, repo), repo.index) || !sameTree(repo.index, wt)) throw new GitErr("error: your local changes would be overwritten by revert.\nhint: commit your changes or stash them to proceed.\nfatal: revert failed", 128);
      const c = revParse(sh, repo, ref); const parent = obj(sh, c.parent);
      if (!parent) throw new GitErr("Boucle : annuler le tout premier commit n'est pas simulé.");
      const before = parent.tree; const tree = { ...headTree(sh, repo) };
      for (const p of new Set([...Object.keys(before), ...Object.keys(c.tree)])) {
        if (before[p] === c.tree[p]) continue;
        if (tree[p] !== c.tree[p]) throw new GitErr("error: could not revert " + short(c.id) + "... " + c.msg.split("\n")[0] + "\nhint: after resolving the conflicts, mark the corrected paths\nCONFLICT (content): Merge conflict in " + p);
        if (p in before) tree[p] = before[p]; else delete tree[p];
      }
      const from = headTree(sh, repo);
      const msg = 'Revert "' + c.msg.split("\n")[0] + '"\n\nThis reverts commit ' + c.id + ".";
      const nc = newCommit(sh, repo.head, msg, tree);
      writeTree(sh, dir, from, tree); repo.head = nc.id; repo.index = { ...tree };
      io.out("[main " + short(nc.id) + "] " + msg.split("\n")[0] + "\n" + stats(from, tree)); return 0;
    }
    case "remote": {
      if (rest[0] === "add") { if (repo.origin) throw new GitErr("error: remote origin already exists.", 3); repo.origin = rest[2]; sh.gitsrv[rest[2]] = sh.gitsrv[rest[2]] || { head: null }; return 0; }
      if (rest[0] === "-v") { io.out(repo.origin ? "origin\t" + repo.origin + " (fetch)\norigin\t" + repo.origin + " (push)\n" : ""); return 0; }
      if (rest[0] === "get-url") { if (!repo.origin) throw new GitErr("error: No such remote 'origin'", 2); io.out(repo.origin + "\n"); return 0; }
      io.out(repo.origin ? "origin\n" : ""); return 0;
    }
    case "show": { const c = revParse(sh, repo, rest.find((a) => !a.startsWith("-"))); const p = obj(sh, c.parent); io.out("commit " + c.id + "\nAuthor: Élève <eleve@boucle.dev>\n\n    " + c.msg + "\n\n" + [...new Set([...Object.keys(p ? p.tree : {}), ...Object.keys(c.tree)])].sort().map((f) => unified(f, p ? p.tree[f] : undefined, c.tree[f])).join("")); return 0; }
    case "branch": io.out("* main\n"); return 0;
    case "switch": case "checkout": case "merge": case "rebase": case "reset": case "stash": case "tag":
      throw new GitErr("Boucle : dans le dépôt GitOps, seule la branche main est simulée (git " + sub + " est traité dans le cours Git). Pour annuler un changement déjà poussé, utilise git revert.");
    default: throw new GitErr("git: '" + sub + "' is not a git command. See 'git --help'.");
  }
}

COMMANDS.git = (sh, args, io) => {
  try { return git(sh, args, io); }
  catch (e) { if (e instanceof GitErr) { io.err(e.message.replace(/\n?$/, "\n")); return e.code; } throw e; }
};

/* ----- mise en place : setup.gitops = { dir, url, commits: [{ msg, files, remove }], pushed } ----- */
SETUP_HOOKS.push((sh, setup) => {
  for (const r of [].concat(setup.gitops || [])) seedRepo(sh, { ...r, dir: sh.abs(r.dir) });
});

/* ----- critères : { dir, pushed, clean, minCommits, remoteFiles: { chemin: { contains, lacks } }, lastMessage } ----- */
EXTRA_CHECKS.git = (sh, v, push) => {
  const g = st(sh); const dir = sh.abs(v.dir || "~/gitops"); const repo = g.repos[dir];
  push(!!repo, "Le dépôt Git " + dir + " existe"); if (!repo) return;
  if (v.clean) { const wt = worktree(sh, dir); push(sameTree(headTree(sh, repo), repo.index) && sameTree(repo.index, wt), "Toutes les modifications sont commitées (copie de travail propre)"); }
  if (v.pushed) push(!!repo.origin && !!sh.gitsrv[repo.origin] && sh.gitsrv[repo.origin].head === repo.head, "Les commits sont poussés sur le dépôt distant");
  if (v.minCommits) push(ancestors(sh, repo.head).length >= v.minCommits, "L'historique compte au moins " + v.minCommits + " commits");
  if (v.lastMessage) { const c = obj(sh, repo.head); push(!!c && new RegExp(v.lastMessage, "i").test(c.msg), "Le dernier commit correspond à « " + v.lastMessage + " »"); }
  if (v.reverted) { const c = obj(sh, repo.head); push(!!c && /^Revert "/.test(c.msg), "Le dernier commit annule un commit précédent (git revert)"); }
  const remote = repo.origin && remoteHead(sh, repo.origin);
  for (const [p, spec] of Object.entries(v.remoteFiles || {})) {
    const t = remote ? remote.tree[p] : undefined;
    if (spec === null) { push(t === undefined, "Le fichier " + p + " n'est plus dans le dépôt distant"); continue; }
    push(t !== undefined, "Le fichier " + p + " est dans le dépôt distant"); if (t === undefined) continue;
    for (const s of [].concat(spec.contains || [])) push(t.includes(s), p + " contient « " + s + " » sur le dépôt distant");
    for (const s of [].concat(spec.lacks || [])) push(!t.includes(s), p + " ne contient plus « " + s + " » sur le dépôt distant");
  }
};
