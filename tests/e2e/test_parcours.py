"""Tests de bout en bout : les parcours essentiels d'un élève, dans un vrai navigateur."""
import re
from urllib.parse import parse_qs, urlparse

import pytest
from playwright.sync_api import expect

from conftest import OFFLINE

PY_TIMEOUT = 120_000  # premier démarrage de Pyodide + paquets


def run_atelier(page, code, lang="py", stdin=None):
    page.goto(page.base + "#atelier")
    if lang == "cpp":
        page.click('.seg button[data-lang="cpp"]')
    page.fill("#ed-atelier", code)
    if stdin is not None:
        page.fill("#atelier-stdin", stdin)
    page.click('[data-act="run"]')
    # Attendre un état final : tant qu'un message de progression est affiché (démarrage, chargement
    # ou installation de paquets, exécution), le programme n'a pas fini. Le bouton se réactive à la fin.
    page.wait_for_function(
        """() => {
            const btn = document.querySelector('[data-act="run"]');
            const txt = document.querySelector('.console').innerText;
            return btn && !btn.disabled && !/Démarrage|Chargement|Installation|Exécution|Paquets chargés/.test(txt);
        }""",
        timeout=PY_TIMEOUT,
    )
    return page.locator(".console")


def check_with_solution(page, lesson_id):
    page.goto(page.base + "#" + lesson_id)
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')  # confirmation (½ XP)
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.ok")).to_be_visible(timeout=PY_TIMEOUT)


def test_accueil(page):
    page.goto(page.base)
    expect(page.locator(".hero-main h1")).to_be_visible()
    assert page.locator(".course-card").count() >= 2
    assert page.errors == []


def test_pages_principales_sans_erreur(page):
    for route in ["cours", "python", "data", "git", "cicd", "cpp", "roadmaps", "devops", "installer", "installer-devops", "dk-00", "dk-13", "dk-14", "jenkins", "jk-01", "jk-07", "jk-09", "jk-10", "jk-11", "atelier", "py-01", "np-01", "git-01", "git-12", "ci-01", "ci-20", "ci-22", "linux", "lx-01", "lx-10", "lx-14", "lx-19", "lx-21", "docker", "dk-01", "dk-06", "dk-09", "dk-11", "dk-12", "kubernetes", "k8s-01", "k8s-05", "k8s-07", "k8s-12", "k8s-00", "k8s-13", "k8s-14", "helm", "hm-01", "hm-05", "hm-07", "hm-08", "hm-09", "argocd", "ac-01", "ac-02", "ac-06", "ac-09", "ac-10", "ac-11", "observabilite", "ansible", "an-01", "an-02", "an-05", "an-06", "an-07", "ex-02", "ex-06", "ex-10", "ex-11", "pm-00", "pm-02", "pm-04", "pm-05", "pm-06", "gf-00", "gf-05", "gf-06", "gf-07", "terraform", "tf-02", "tf-05", "tf-08", "tf-11", "aws", "aws-00", "aws-02", "aws-04", "aws-08", "aws-12", "aws-13", "aws-14", "aws-15", "aws-16", "aws-17", "aws-18", "sql", "sql-01", "sql-10", "sql-16", "api", "api-04", "api-09", "api-11", "dl", "dl-05", "dl-09", "dl-10", "dl-13", "dl-15", "dl-16", "dl-20", "dl-21", "dl-22", "dl-23", "dl-24", "dl-25", "dl-26", "dl-27", "dl-28", "dl-29", "dl-30", "dl-31", "dl-32", "dl-33", "dl-34", "dl-35", "dl-36", "dl-37", "dl-38", "electronique", "el-01", "el-07", "el-12", "logique", "ln-01", "ln-08", "ln-10", "embarque", "em-01", "em-07", "em-13", "em-15", "em-17", "iot", "algo", "al-01", "al-08", "al-09", "al-12", "al-19", "al-20", "system-design", "sd-01", "sd-04", "sd-09", "entretiens", "it-02", "it-05", "certifs", "cert-clf", "cert-saa", "cert-entretien-devops", "cert-entretien-ml", "cert-entretien-embarque", "projets", "pj-plateforme", "pj-incidents", "pj-web-ha", "pj-serverless", "pj-ml-api", "pj-vision-mobile", "cloud", "ml", "pj-capteur-iot", "pj-tinyml-gestes", "cpp-10", "ci-23", "ci-24", "pj-site-durci", "pj-fil-rouge", "robotique", "pj-bras-so101", "ros2", "ro-00", "ro-03", "ro-07", "ro-12", "ro-14", "cu-00", "cu-03", "cu-07", "cu-11", "rust", "rs-00", "rs-05", "rs-14", "rs-16", "rs-17", "maths-ml", "ma-01", "ma-05", "ma-09", "machine-learning", "mc-01", "mc-04", "mc-07", "sk-07", "mc-08", "mc-11", "mc-13", "mc-14", "mc-15", "mc-17", "mc-18", "mc-22", "mc-24", "mc-30", "mc-32", "mc-33", "llm", "llm-01", "llm-02", "llm-03", "llm-04", "llm-05", "llm-06", "llm-07", "llm-08", "llm-09", "llm-10", "llm-11", "llm-12", "llm-13", "llm-14", "llm-15", "llm-16", "llm-17", "llm-18", "llm-19", "llm-20", "llm-21", "llm-22", "llm-23", "llm-24", "llm-25", "llm-26", "mlops", "mlops-01", "mlops-02", "mlops-03", "mlops-04", "mlops-05", "mlops-06", "mlops-07", "mlops-08", "mlops-09", "mlops-10", "mlops-11", "mlops-12", "mlops-13"]:
        page.goto(page.base + "#" + route)
        expect(page.locator("#app")).not_to_be_empty()
    assert page.errors == []


def test_projet_jalons_sauvegardes(page):
    """Un jalon coché reste coché après rechargement, et la roadmap renvoie vers ses projets."""
    page.goto(page.base + "#devops")
    page.click("a[href='#pj-plateforme']")
    expect(page.locator("#pj-count")).to_have_text("0 / 5")
    page.locator("[data-jalon=api] label.check").click()
    expect(page.locator("#pj-count")).to_have_text("1 / 5")
    page.reload()
    expect(page.locator("[data-jalon=api] input")).to_be_checked()
    page.goto(page.base + "#projets")
    expect(page.locator("a[href='#pj-plateforme'] .meta-row")).to_contain_text("1 / 5 jalons")
    assert page.errors == []


def test_roadmap_suit_les_lecons(page):
    """Une étape de roadmap se coche d'elle-même quand toutes ses leçons liées sont terminées."""
    page.goto(page.base + "#iot")
    expect(page.locator("#rm-count")).to_have_text("0 / 10")
    page.evaluate("""() => { const s = JSON.parse(localStorage.getItem("boucle-v1") || "{}");
        s.lessons = Object.assign(s.lessons || {}, { "em-16": { quiz: { 0: true, 1: true }, ch: false, sol: false } });
        localStorage.setItem("boucle-v1", JSON.stringify(s)); }""")
    page.reload()
    expect(page.locator("#rm-count")).to_have_text("1 / 10")
    expect(page.locator("#chk-ei-pcb")).to_be_checked()
    expect(page.locator("#chk-ei-pcb")).to_be_disabled()
    expect(page.locator("[data-node=ei-pcb] [data-lecons]")).to_have_text("1 / 1 leçon terminée")
    assert page.errors == []


def test_revision_espacee(page):
    """Une question de quiz ratée revient dans les révisions, et en sort après trois bonnes réponses."""
    page.goto(page.base + "#sql-01")
    quiz = page.locator(".quiz").first
    bonne = page.evaluate("() => import('./content/index.js').then(m => m.COURSES.find(c => c.id === 'sql').lessons[0].quiz[0].answer)")
    mauvaise = 1 if bonne == 0 else 0
    quiz.locator(f".opt[data-oi='{mauvaise}']").click()
    expect(quiz.locator(".explain.no")).to_contain_text("reviendra demain")
    # On avance l'horloge de l'élève : l'échéance passe à hier, puis on révise trois fois.
    for tour in range(3):
        page.evaluate("""() => { const s = JSON.parse(localStorage.getItem("boucle-v1"));
            for (const k in s.revision) s.revision[k].due = "2000-01-01";
            localStorage.setItem("boucle-v1", JSON.stringify(s)); }""")
        page.goto(page.base + "#home")
        page.reload()
        expect(page.locator("[data-revision-carte]")).to_contain_text("1 question de quiz")
        page.click("[data-revision-carte] a")
        page.locator(f"[data-rev] .opt[data-oi='{bonne}']").click()
        expect(page.locator("[data-rev] .explain")).to_contain_text("maîtrisée" if tour == 2 else "Prochaine révision")
    page.click("[data-rev-suivante]")
    expect(page.locator("[data-revision-fin]")).to_contain_text("Aucune question")
    assert page.errors == []


def test_indices_progressifs(page):
    """L'indice se révèle phrase par phrase, du plus général au plus précis."""
    page.goto(page.base + "#al-08")
    bouton = page.locator('[data-act="hint"]')
    expect(bouton).to_contain_text("Indice (1 / ")
    bouton.click()
    expect(page.locator('[data-slot="hint"] .hint-box p')).to_have_count(1)
    expect(bouton).to_contain_text("Indice suivant (2 / ")
    bouton.click()
    expect(page.locator('[data-slot="hint"] .hint-box p')).to_have_count(2)
    assert page.errors == []


def test_exporter_importer_progression(page, tmp_path):
    """La progression s'exporte en JSON et se réimporte ; un fichier invalide est refusé sans rien casser."""
    page.goto(page.base + "#devops")
    page.locator("[data-node=do-git] label.check").click()
    with page.expect_download() as dl:
        page.click("#export")
    chemin = tmp_path / "sauvegarde.json"
    dl.value.save_as(chemin)
    assert '"format": "boucle-progression"' in chemin.read_text(encoding="utf-8")
    page.click("#wipe")
    page.click("#wipe")
    page.goto(page.base + "#devops")
    expect(page.locator("#chk-do-git")).not_to_be_checked()
    mauvais = tmp_path / "mauvais.json"
    mauvais.write_text('{"format": "autre"}', encoding="utf-8")
    page.set_input_files("#import-fichier", str(mauvais))
    expect(page.locator("#toast")).to_contain_text("pas une sauvegarde")
    page.set_input_files("#import-fichier", str(chemin))
    expect(page.locator("#toast")).to_contain_text("Progression importée")
    expect(page.locator("#chk-do-git")).to_be_checked()
    assert page.errors == []


def test_examen_blanc_court(page):
    """Entraînement par domaine, puis examen blanc court : réponses, marque, fin, résultat par domaine."""
    page.goto(page.base + "#cert-clf")
    page.click("[data-practice=facturation]")
    page.locator(".opt").first.click()
    if page.locator("[data-valid]").is_visible():  # question à plusieurs réponses (tirage aléatoire) : il faut valider
        page.click("[data-valid]")
    expect(page.locator(".explain")).to_be_visible()
    page.goto(page.base + "#home")
    page.goto(page.base + "#cert-clf")
    page.click("[data-exam='20']")
    expect(page.locator("[data-timer]")).to_have_text(re.compile(r"^\d\d:\d\d$"))
    for i in range(20):
        page.locator(".opt").first.click()
        if i < 19:
            page.click("[data-next]")
    page.click("[data-flag]")
    expect(page.locator(".exam-grid .cell.flag")).to_have_count(1)
    page.click("[data-finish]")
    page.click("[data-yes]")
    expect(page.locator(".exam-res h2")).to_contain_text("/ 1000")
    assert page.locator(".exam-res .cert-dom").count() == 4
    page.goto(page.base + "#home")
    page.goto(page.base + "#cert-clf")
    expect(page.locator(".cert-hist li")).to_have_count(1)
    assert page.errors == []


def test_defi_python_reussi(page):
    check_with_solution(page, "py-04")
    expect(page.locator("#xp")).not_to_have_text("0 XP")


def test_defi_python_echoue_avec_code_de_depart(page):
    page.goto(page.base + "#py-09")
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.no")).to_be_visible(timeout=PY_TIMEOUT)


def test_defi_cpp_reussi(page):
    check_with_solution(page, "cpp-06")


def test_jeu_de_donnees_lisible(page):
    console = run_atelier(page, 'import csv\nwith open("data/exemple-notes.csv") as f:\n    print(len(list(csv.DictReader(f))), "lignes")\n')
    expect(console).to_contain_text("6 lignes")


def test_boucle_infinie_interrompue(page):
    console = run_atelier(page, "while True:\n    pass\n")
    expect(console).to_contain_text("Arrêt après", timeout=45_000)


@pytest.mark.skipif(OFFLINE, reason="les paquets Pyodide viennent du CDN")
def test_numpy_et_figure(page):
    console = run_atelier(page, "import numpy as np\nimport matplotlib.pyplot as plt\nprint(np.arange(4) ** 2)\nplt.plot([1, 2, 3])\n")
    expect(console).to_contain_text("[0 1 4 9]")
    expect(console.locator("img.fig")).to_have_count(1)


def test_mobile_sans_debordement_horizontal(browser, base_url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", service_workers="block")
    context.route("**/fonts.g*/**", lambda r: r.abort())
    pg = context.new_page()
    for route in ["home", "py-09", "cpp-07", "ml", "installer", "atelier"]:
        pg.goto(base_url + "#" + route)
        pg.wait_for_selector("#app > *")
        width = pg.evaluate("document.documentElement.scrollWidth")
        assert width <= 390, f"#{route} déborde : {width}px"
    context.close()


def test_installer_libelles_des_blocs(page):
    page.goto(page.base + "#installer")
    labels = page.locator(".snippet-bar .lbl").all_inner_texts()
    assert "powershell" in labels and "terminal" in labels
    assert "c++" not in labels
    expect(page.locator(".snippet .run")).to_have_count(0)  # rien d'exécutable sur cette page


def test_installer_outils_devops(page):
    """Le guide des outils DevOps : lié depuis l'accueil et l'autre guide, blocs étiquetés, rien d'exécutable."""
    page.goto(page.base)
    page.locator("a[href='#installer-devops']").first.click()
    expect(page.locator("h1")).to_have_text("Installer les outils DevOps")
    expect(page.locator(".block-h h2")).to_have_count(10)
    labels = page.locator(".snippet-bar .lbl").all_inner_texts()
    assert "powershell" in labels and "terminal" in labels and "yaml" in labels
    expect(page.locator(".snippet .run")).to_have_count(0)
    page.locator("a[href='#installer']").last.click()
    expect(page.locator("h1")).to_have_text("Installer ton environnement")
    expect(page.locator("a[href='#installer-devops']").last).to_be_visible()
    assert page.errors == []


def test_parite_navigateur_toutes_les_solutions(page):
    """Chaque solution validée en CI (CPython 64 bits, g++) doit aussi passer dans le navigateur
    (Pyodide 32 bits, JSCPP). Hors ligne, on saute les cours qui ont besoin de paquets du CDN."""
    page.goto(page.base)
    lessons = page.evaluate("""import('./content/index.js').then(m => m.COURSES.flatMap(c =>
        c.lessons.filter(l => l.challenge).map(l => ({ id: l.id, course: c.id, lang: l.lang || c.lang,
            term: (l.lang || c.lang) === "git" || ((l.lang || c.lang) === "sh" && l.challenge.kind !== "script"),
            solution: Array.isArray(l.challenge.solution) ? l.challenge.solution : null,
            defis: (l.defis || []).length }))))""")
    if OFFLINE:
        lessons = [l for l in lessons if l["course"] not in ("data", "maths", "apprentissage", "sql", "api", "dl", "embarque")]  # paquets numpy, sqlite3, fastapi, pycparser… du CDN
        lessons = [l for l in lessons if l["lang"] != "cuda"]  # minicuda repose sur pycparser, paquet du CDN
        lessons = [l for l in lessons if not (l["course"] == "ros" and l["lang"] == "py" and l["id"] not in ("ro-05", "ro-06"))]  # graphiques : numpy, matplotlib
    assert lessons, "aucun défi trouvé"
    echecs = []
    for lesson in lessons:
        page.goto(page.base + "#" + lesson["id"])
        if lesson["term"]:
            for cmd in lesson["solution"]:
                page.fill(".gterm-in", cmd)
                page.press(".gterm-in", "Enter")
        else:
            page.click('[data-act="sol"]')
            page.click('[data-act="sol"]')
        page.click('[data-act="check"]')
        verdict = page.locator('[data-slot="verdict"] .verdict')
        try:
            verdict.wait_for(timeout=PY_TIMEOUT)
        except Exception:
            echecs.append(lesson["id"] + " : aucun verdict affiché")
            continue
        if "ok" not in (verdict.get_attribute("class") or ""):
            echecs.append(lesson["id"] + " : " + page.locator(".console").inner_text()[:200])
        for k in range(1, lesson["defis"] + 1):  # défis gradués, un onglet chacun
            page.click(f'[data-defi="{k}"]')
            page.click('[data-act="sol"]')
            page.click('[data-act="sol"]')
            page.click('[data-act="check"]')
            try:
                verdict.wait_for(timeout=PY_TIMEOUT)
            except Exception:
                echecs.append(f"{lesson['id']} défi {k} : aucun verdict affiché")
                continue
            if "ok" not in (verdict.get_attribute("class") or ""):
                echecs.append(f"{lesson['id']} défi {k} : " + page.locator(".console").inner_text()[:200])
    assert not echecs, "Solutions refusées dans le navigateur :\n" + "\n".join(echecs)


@pytest.mark.skipif(OFFLINE, reason="minicuda repose sur pycparser, paquet Pyodide servi par le CDN")
def test_cuda_dans_le_navigateur(page):
    """Section CUDA du cours C++ : le défi de réduction échoue avec le code de départ (course critique signalée par
    l'émulateur) et réussit avec la solution."""
    page.goto(page.base + "#cu-05")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible(timeout=PY_TIMEOUT)
    expect(page.locator(".console")).to_contain_text("course critique")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible(timeout=PY_TIMEOUT)
    assert page.errors == []


def test_rust_dans_le_navigateur(page):
    """Cours Rust : un extrait refusé par le compilateur affiche l'erreur au format de rustc ; le code de départ d'un
    défi est refusé (la fonction prend la possession) avec une piste en français, la solution est acceptée."""
    page.goto(page.base + "#rs-04")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("error[E0382]: borrow of moved value: `s1`", timeout=PY_TIMEOUT)
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible(timeout=PY_TIMEOUT)
    expect(page.locator(".console")).to_contain_text("error[E0308]")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible(timeout=PY_TIMEOUT)
    page.goto(page.base + "#cours")
    expect(page.locator("a[href='#rust']")).to_be_visible()
    assert page.errors == []


def test_section_cuda(page):
    """La section CUDA apparaît dans le cours C++, avec son titre de section et l'étiquette de langage des extraits."""
    page.goto(page.base + "#cpp")
    expect(page.locator("li.sec h2", has_text="CUDA : programmer le GPU")).to_be_visible()
    page.goto(page.base + "#cu-01")
    expect(page.locator("body")).to_contain_text("cuda")
    expect(page.locator("body")).to_contain_text("blockIdx.x * blockDim.x + threadIdx.x")
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="sqlite3 est un paquet Pyodide servi par le CDN")
def test_sql_reel(page):
    """Un extrait SQL s'exécute dans SQLite (Pyodide), une erreur SQLite est expliquée, un défi est vérifié."""
    page.goto(page.base + "#sql-07")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("(1 ligne)", timeout=PY_TIMEOUT)
    page.fill("#ed-sql-07", "SELECT categorie, COUNT(*) FROM produit;")
    page.click('[data-act="run"]')
    expect(page.locator(".console")).to_contain_text("no such table: produit", timeout=PY_TIMEOUT)
    expect(page.locator(".console")).to_contain_text("Table inconnue")
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.no")).to_be_visible(timeout=PY_TIMEOUT)
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="fastapi et pytest sont des paquets Pyodide servis par le CDN")
def test_api_et_pytest_reels(page):
    """Un extrait FastAPI s'exécute (client de test sans threads), et « Exécuter » lance le vrai pytest sur les tests de l'élève."""
    page.goto(page.base + "#api-03")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("Ville introuvable", timeout=PY_TIMEOUT)
    page.goto(page.base + "#api-07")
    page.click('[data-act="run"]')
    expect(page.locator(".console")).to_contain_text("2 passed", timeout=PY_TIMEOUT)
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.no")).to_contain_text("NON détectée", timeout=PY_TIMEOUT)
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="numpy est un paquet Pyodide servi par le CDN")
def test_keras_dans_le_navigateur(page):
    """Le code Keras de la théorie tourne dans le navigateur avec minikeras (TensorFlow n'existe pas dans Pyodide)."""
    page.goto(page.base + "#dl-10")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("Total params: 65", timeout=PY_TIMEOUT)
    expect(page.locator(".snippet .res").first).to_contain_text("exactitude finale")
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="pydantic est un paquet Pyodide servi par le CDN")
def test_llm_factice_dans_le_navigateur(page):
    """boucle_llm est chargé par le worker Python : l'extraction validée par pydantic de la leçon llm-18 tourne."""
    page.goto(page.base + "#llm-18")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("montant=24900.0", timeout=PY_TIMEOUT)
    expect(page.locator(".snippet .res").first).to_contain_text("3 champs invalides")
    assert page.errors == []


def test_tests_du_service_de_credit_dans_le_navigateur(page):
    """mlops-05 : entraîne deux modèles, sert l'API avec FastAPI et lance la suite de tests, dans le temps imparti."""
    page.goto(page.base + "#mlops-05")
    page.locator(".snippet .run").first.click()
    res = page.locator(".snippet .res").first
    expect(res).to_contain_text("telephone : 10% des décisions changent", timeout=PY_TIMEOUT)
    expect(res).to_contain_text("9 réussis, 0 échoué(s)", timeout=PY_TIMEOUT)
    assert page.errors == []


# Leçons dont un extrait de théorie dépasse 2 s de calcul avec CPython : les plus proches de la limite de 20 s.
LECONS_LOURDES = ["mc-15", "mc-17", "mc-26", "mc-27", "mc-32", "sk-06", "dl-25", "dl-26", "dl-27", "dl-30"]


@pytest.mark.skipif(OFFLINE, reason="numpy, paquet Pyodide servi par le CDN")
def test_keras_seul_charge_numpy(page):
    """Un programme qui n'importe que keras : minikeras a besoin de NumPy, que le code ne nomme pas (dl-25)."""
    console = run_atelier(page, "import keras\nprint(keras.layers.Dense(3).name)\n")
    expect(console).to_contain_text("dense")
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="numpy et scikit-learn, paquets Pyodide servis par le CDN")
def test_extraits_lourds_sous_la_limite_du_navigateur(page, capsys):
    """La validation tourne avec CPython ; le site, lui, arrête un programme au bout de 20 s dans Pyodide. Chaque extrait des leçons les plus lourdes doit finir à temps. Le temps varie du
    simple au double selon la machine de CI : la marge à 15 s couvre une machine lente."""
    page.goto(page.base)
    durees = page.evaluate("""async (ids) => {
        const { COURSES } = await import('./content/index.js'), { runPy } = await import('./assets/js/lib/engines.js');
        const res = [];
        for (const l of COURSES.flatMap(c => c.lessons).filter(l => ids.includes(l.id))) {
            const extraits = [...l.theory.matchAll(/~~~py([^\\n]*)\\n([\\s\\S]*?)\\n~~~/g)].filter(m => !/norun|\\btf\\b/.test(m[1]));
            for (const [i, m] of extraits.entries()) {
                let debut = performance.now();
                const r = await runPy(m[2], "", (t) => { if (t === "Exécution…") debut = performance.now(); });
                res.push([l.id + " extrait " + (i + 1), Math.round((performance.now() - debut) / 100) / 10, r.err]);
            }
        }
        return res;
    }""", LECONS_LOURDES)
    with capsys.disabled():
        print("\nextraits les plus lents dans le navigateur (s) :", sorted(((d, n) for n, d, _ in durees), reverse=True)[:8])
    assert len(durees) >= len(LECONS_LOURDES)
    assert [d for d in durees if d[2] or d[1] > 15] == []


def test_jalon_j4_dans_le_navigateur(page):
    """mlops-13 : entraînement, miniflow, API FastAPI, dérive simulée et fiche du modèle, dans le temps imparti."""
    page.goto(page.base + "#mlops-13")
    page.locator(".snippet .run").first.click()
    res = page.locator(".snippet .res").first
    expect(res).to_contain_text("✓ modèle enregistré, alias champion", timeout=PY_TIMEOUT)
    expect(res).to_contain_text("✓ fiche du modèle complète", timeout=PY_TIMEOUT)
    assert page.errors == []


def test_miniflow_dans_le_navigateur(page):
    """miniflow remplace mlflow dans le worker : l'extrait des courbes de la leçon mlops-02 tourne."""
    page.goto(page.base + "#mlops-02")
    page.locator(".snippet .run").nth(1).click()
    res = page.locator(".snippet .res").first
    expect(res).to_contain_text("refusé : Changing param values is not allowed", timeout=PY_TIMEOUT)
    expect(res).to_contain_text("(4, 0.2)")
    assert page.errors == []


@pytest.mark.skipif(OFFLINE, reason="seaborn s'installe depuis PyPI avec micropip")
def test_seaborn_installe_a_la_demande(page):
    console = run_atelier(page, "import seaborn as sns\nimport pandas as pd\nprint(sns.__version__)\nsns.histplot(pd.read_csv('data/penguins.csv'), x='body_mass_g')\n")
    expect(console).to_contain_text("0.13.2")
    expect(console.locator("img.fig")).to_have_count(1)


def test_schemas_des_lecons(page):
    """Chaque schéma s'affiche dans sa leçon, tient dans un écran de téléphone, et se lit sans l'image."""
    page.set_viewport_size({"width": 360, "height": 740})
    for lecon, texte in [("cpp-08", "0x7010"), ("git-05", "trois voies"), ("el-06", "95 %"), ("em-05", "BSRR"),
                         ("k8s-08", "Service api"), ("dl-31", "29,8")]:
        page.goto(page.base + "#" + lecon)
        figure = page.locator("figure.sch")
        expect(figure).to_have_count(1)
        expect(figure).to_contain_text(texte)
        expect(figure.locator("svg").first).to_have_attribute("aria-hidden", "true")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), lecon
    page.goto(page.base + "#lx-16")                     # plusieurs schémas dans une même leçon
    expect(page.locator("figure.sch")).to_have_count(3)
    assert page.errors == []


def test_terminal_git(page):
    page.goto(page.base + "#git-01")
    term = page.locator(".gterm-in")
    for cmd in ["git status", "git init", "git add README.md", 'git commit -m "docs: ajouter le README"']:
        term.fill(cmd)
        term.press("Enter")
    out = page.locator(".gterm-out")
    expect(out).to_contain_text("fatal: not a git repository")
    expect(out).to_contain_text("Initialized empty Git repository")
    expect(out).to_contain_text("(root-commit)")
    expect(page.locator(".g-node")).to_have_count(1)
    expect(page.locator(".gterm-files")).to_contain_text("non suivi")  # app.py n'est pas encore ajouté
    term.press("ArrowUp")
    assert term.input_value().startswith("git commit")
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.no")).to_be_visible()  # il manque le second commit
    term.fill("git add app.py")
    term.press("Enter")
    term.fill('git commit -m "feat: premier script"')
    term.press("Enter")
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.ok")).to_be_visible()
    page.reload()  # l'historique tapé est rejoué au rechargement
    expect(page.locator(".g-node")).to_have_count(2)
    for cmd in ["git log --oneline | wc -l", "mkdir notes && cd notes"]:  # le shell est celui du terminal Linux
        term.fill(cmd)
        term.press("Enter")
    expect(out).to_contain_text("| wc -l\n2")
    expect(page.locator(".gterm-ps1")).to_have_text("eleve@boucle:~/projet/notes$")
    assert page.errors == []


def test_workflow_yaml(page):
    """Défi GitHub Actions : erreurs en direct avec leur ligne, simulation d'événements, verdict."""
    page.goto(page.base + "#ci-05")
    live = page.locator(".wf-live")
    expect(live).to_contain_text("ligne 7")
    expect(live).to_contain_text("runs-on")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    expect(live).to_contain_text("Aucune erreur de structure")
    expect(live.locator(".wf-job")).to_have_count(2)
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    # Simulation d'un échec : deploy est sauté
    page.goto(page.base + "#ci-04")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.locator(".wf-tabs button", has_text="en échec").click()
    expect(live.locator(".wf-job.skipped")).to_contain_text("build")
    expect(live.locator(".wf-job.failure")).to_contain_text("tests")


def test_cours_ansible_et_observabilite(page):
    """L'ancien cours Exploitation est scindé : l'ancienne adresse mène à Observabilité, Ansible a son cours,
    et la progression des leçons déplacées est conservée (mêmes identifiants)."""
    page.goto(page.base + "#ex-09")
    page.goto(page.base + "#exploitation")
    expect(page).to_have_url(re.compile("#observabilite$"))
    expect(page.locator("h1")).to_have_text("Observabilité et SRE")
    page.goto(page.base + "#ansible")
    titres = page.locator("a[href^='#an-'], a[href^='#ex-']").all_inner_texts()
    assert "À quoi sert Ansible ?" in titres[0]
    assert any("Playbooks" in t for t in titres)
    page.goto(page.base + "#an-03")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    assert page.errors == []


def test_cours_helm(page):
    """Cours Helm : défi de gabarit validé par helm dans le terminal simulé ; exercice « ligne fautive »
    sur le piège des versions lues comme des nombres ; RBAC seul dans Kubernetes."""
    page.goto(page.base + "#helm")
    titres = page.locator("a[href^='#hm-']").all_inner_texts()
    assert "À quoi sert Helm ?" in titres[0]
    page.goto(page.base + "#hm-03")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#hm-06")
    ex = page.locator("#exercices [data-ex]").nth(0)
    ex.locator("[data-ligne='3']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".ex-corr")).to_contain_text('tag: "1.10"')
    page.goto(page.base + "#k8s-11")
    expect(page.locator("h1")).to_have_text("Droits (RBAC)")
    expect(page.locator("a[href='#helm']").first).to_be_visible()
    assert page.errors == []


def test_cours_argocd(page):
    """Cours Argo CD : défi d'Application déclarative vérifié par le contrôleur simulé ; exercice « ligne
    fautive » sur le namespace des Applications ; défi terminal par git et argocd."""
    page.goto(page.base + "#argocd")
    titres = page.locator("a[href^='#ac-']").all_inner_texts()
    assert "À quoi sert Argo CD ?" in titres[0]
    page.goto(page.base + "#ac-04")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    ex = page.locator("#exercices [data-ex]").nth(0)
    ex.locator("[data-ligne='5']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".ex-corr")).to_contain_text("namespace: argocd")
    page.goto(page.base + "#ac-05")
    for cmd in ["sed -i 's/boutique-api:1.0/boutique-api:1.1/' apps/boutique/deployment.yaml", 'git commit -am "Boutique 1.1"', "git push", "argocd app get boutique"]:
        page.fill(".gterm-in", cmd)
        page.press(".gterm-in", "Enter")
    expect(page.locator(".gterm-out")).to_contain_text("Synced to HEAD")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    assert page.errors == []


def test_module_prometheus(page):
    """Module Prometheus du cours Observabilité : « À quoi ça sert » en tête, défi Alertmanager vérifié par le
    routage simulé, exercice « ligne fautive » sur une cible mal écrite."""
    page.goto(page.base + "#observabilite")
    titres = page.locator("a[href^='#pm-'], a[href^='#ex-']").all_inner_texts()
    assert "À quoi sert Prometheus ?" in titres[0]
    assert any("Alertmanager" in t for t in titres)
    page.goto(page.base + "#pm-03")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#pm-01")
    ex = page.locator("#exercices [data-ex]").nth(1)
    ex.locator("[data-ligne='4']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".ex-corr")).to_contain_text('targets: ["localhost:9100"]')
    assert page.errors == []


def test_module_grafana(page):
    """Module Grafana : l'aperçu du tableau de bord suit l'éditeur (erreurs, puis panneaux calculés), le défi est
    vérifié par le critère dashboard ; défi terminal de provisionnement couvert par la parité des solutions."""
    page.goto(page.base + "#gf-01")
    expect(page.locator(".gf-live .gf-err")).to_contain_text("expr vide")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    expect(page.locator(".gf-live .gf-panel")).to_have_count(2)
    expect(page.locator(".gf-live .gf-ts svg").first).to_be_visible()
    assert page.locator(".gf-live polyline").count() == 3
    expect(page.locator(".gf-live .gf-stat b")).to_contain_text("%")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#gf-03")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    expect(page.locator(".gf-live .gf-gauge")).to_have_count(2)
    assert page.errors == []


def test_module_aws(page):
    """Compléments AWS : « À quoi sert AWS ? » en tête, Lambda invoquée dans le terminal (réponse calculée par le
    handler Python), budget vérifié par le critère awsCosts."""
    page.goto(page.base + "#aws")
    titres = page.locator("a[href^='#aws-']").all_inner_texts()
    assert "À quoi sert AWS ?" in titres[0]
    assert any("EKS" in t for t in titres)
    page.goto(page.base + "#aws-13")
    for cmd in ["cd prix", "zip function.zip app.py", "aws lambda create-function --function-name prix-ttc --runtime python3.12 --handler app.handler --role arn:aws:iam::123456789012:role/lambda-boutique-exec --zip-file fileb://function.zip", "aws lambda invoke --function-name prix-ttc --cli-binary-format raw-in-base64-out --payload file://commande.json reponse.json", "cat reponse.json", "aws logs tail /aws/lambda/prix-ttc"]:
        page.fill(".gterm-in", cmd)
        page.press(".gterm-in", "Enter")
    expect(page.locator(".gterm-out")).to_contain_text("70.13")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#aws-14")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    assert page.errors == []


def test_projet_fil_rouge(page):
    """Projet fil rouge : dernier nœud de la roadmap DevOps, carte en tête des projets DevOps, jalons cochables."""
    page.goto(page.base + "#devops")
    expect(page.locator("body")).to_contain_text("La chaîne complète")
    expect(page.locator("a.rm-card[href='#pj-fil-rouge']")).to_be_visible()
    page.goto(page.base + "#pj-fil-rouge")
    expect(page.locator("body")).to_contain_text("EKS (optionnel, payant)")
    expect(page.locator("a.int[href='#ac-05']")).to_be_visible()
    assert page.errors == []


def test_onglet_robotique(page):
    """Onglet Robotique : six mois en paliers, blocs du guide (budget, matériel, sécurité, prompt copiable),
    étape cochable, projet du bras SO-101 en bas de page, onglet actif dans la navigation."""
    page.goto(page.base + "#home")
    page.click(".nav a[href='#robotique']")
    expect(page.locator(".nav a[href='#robotique']")).to_have_attribute("aria-current", "page")
    assert page.locator(".nav a[href='#roadmaps']").get_attribute("aria-current") is None
    expect(page.locator(".stage")).to_have_count(6)
    expect(page.locator(".rm-budget > div")).to_have_count(3)
    expect(page.locator(".rm-table tbody tr")).to_have_count(7)
    expect(page.locator(".rm-prompt code")).to_contain_text("binôme de laboratoire")
    expect(page.locator("body")).to_contain_text("micro-ROS")
    page.locator("[data-node='rb-so101'] label.check").click()
    expect(page.locator("[data-node='rb-so101']")).to_have_class(re.compile("done"))
    expect(page.locator("a.rm-card[href='#pj-bras-so101']")).to_be_visible()
    page.goto(page.base + "#roadmaps")
    expect(page.locator("a.rm-card[href='#robotique']")).to_be_visible()
    assert page.errors == []


def test_cours_ros2(page):
    """Cours Robotique et ROS 2 : ROS 2 simulé dans le terminal (environnement à charger, turtlesim), nœud rclpy
    simulé dans Pyodide (capteur de température, paramètre, avertissement), et théorie rclpy exécutable."""
    page.goto(page.base + "#ros2")
    titres = page.locator("a[href^='#ro-']").all_inner_texts()
    assert "À quoi sert ROS 2 ?" in titres[0]
    page.goto(page.base + "#ro-01")
    for cmd in ["ros2 node list", "source /opt/ros/jazzy/setup.bash", "ros2 node list",
                'ros2 topic pub -t 2 /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {x: 2.0}, angular: {z: 0.8}}"']:
        page.fill(".gterm-in", cmd)
        page.press(".gterm-in", "Enter")
    expect(page.locator(".gterm-out")).to_contain_text("ros2: command not found")
    expect(page.locator(".gterm-out")).to_contain_text("/turtlesim")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#ro-05")
    page.locator(".snippet .run").first.click()
    expect(page.locator(".snippet .res").first).to_contain_text("[bavard]: Publié : Bonjour 0", timeout=PY_TIMEOUT)
    page.goto(page.base + "#ro-06")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible(timeout=PY_TIMEOUT)
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible(timeout=PY_TIMEOUT)
    expect(page.locator(".console")).to_contain_text("[WARN]")
    assert page.errors == []


def test_defi_jenkins(page):
    """Défi Jenkinsfile : erreurs de Jenkins en direct, builds simulés, verdict ; secret masqué dans la console."""
    page.goto(page.base + "#jk-02")
    live = page.locator(".wf-live")
    expect(live).to_contain_text('Missing required section "agent"')
    expect(live).to_contain_text("MultipleCompilationErrorsException")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"]')).to_contain_text("erreurs à corriger")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    expect(live).to_contain_text("Aucune erreur de structure")
    expect(live.locator(".wf-job")).to_have_count(3)
    live.locator(".wf-tabs button", has_text="Tests en échec").click()
    expect(live.locator(".wf-job.failure")).to_contain_text("Tests")
    expect(live.locator(".wf-job.skipped")).to_contain_text("Paquet")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.ok')).to_be_visible()
    page.goto(page.base + "#jk-04")
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    live.locator(".jk-console summary").click()
    expect(live.locator(".jk-console pre")).to_contain_text("docker login ghcr.io -u ****")
    assert page.errors == []


def test_extrait_yaml_analyse(page):
    page.goto(page.base + "#ci-03")
    page.locator(".snippet .run").first.click()
    res = page.locator(".snippet .wf-res").first
    expect(res).to_contain_text("Aucune erreur de structure")
    res.locator(".wf-tabs button", has_text="un push sur feature").click()
    expect(res).to_contain_text("ne démarre pas")


def test_terminal_linux(page):
    """Terminal Linux : messages GNU, droits, commandes sur plusieurs lignes, verdict."""
    page.goto(page.base + "#lx-05")
    term = page.locator(".gterm-in")
    for cmd in ["cd ~/deploiement", "./deploy.sh", "chmod 700 deploy.sh", "./deploy.sh"]:
        term.fill(cmd)
        term.press("Enter")
    out = page.locator(".gterm-out")
    expect(out).to_contain_text("bash: ./deploy.sh: Permission denied")
    expect(out).to_contain_text("deploiement")
    expect(page.locator(".sh-cwd")).to_have_text("/home/eleve/deploiement")
    expect(page.locator(".sh-ls")).to_contain_text("-rwx------")
    # Une boucle tapée sur plusieurs lignes, comme dans bash (invite « > »)
    for line in ["for f in a b; do", "echo fichier-$f", "done"]:
        term.fill(line)
        term.press("Enter")
    expect(out).to_contain_text("fichier-b")
    page.click('[data-act="check"]')
    expect(page.locator('[data-slot="verdict"] .verdict.no')).to_be_visible()
    expect(page.locator('[data-slot="verdict"] .crit li.ok', has_text="deploy.sh a les droits 700")).to_have_count(1)
    expect(page.locator('[data-slot="verdict"] .crit li.no')).to_have_count(3)


def test_exercices_courts(page):
    """Les trois formats d'exercice : erreur signalée, puis réussite enregistrée et conservée au rechargement."""
    page.goto(page.base + "#py-03")
    blocs = page.locator("#exercices [data-ex]")
    expect(blocs).to_have_count(3)
    sortie, trous, ordre = blocs.nth(0), blocs.nth(1), blocs.nth(2)
    sortie.locator("textarea").fill("ou\n12")
    sortie.locator("[data-ex-verif]").click()
    expect(sortie.locator(".explain.no")).to_contain_text("ligne 1 n'est pas juste")
    sortie.locator("textarea").fill("OU L\n12")
    sortie.locator("[data-ex-verif]").click()
    expect(sortie.locator(".explain.no")).to_contain_text("majuscules et minuscules")
    sortie.locator("textarea").fill("ou l\n12\n")
    sortie.locator("[data-ex-verif]").click()
    expect(sortie.locator(".explain b")).to_have_text("Exact.")
    champs = trous.locator("input.trou")
    champs.nth(0).fill("f")
    champs.nth(1).fill("upper")
    trous.locator("[data-ex-verif]").click()
    expect(champs.nth(1)).to_have_class(re.compile("faux"))
    expect(trous.locator(".explain.no")).to_contain_text("1 trou à revoir")
    champs.nth(1).fill("title")
    trous.locator("[data-ex-verif]").click()
    expect(trous.locator(".explain b")).to_have_text("Exact.")
    ordre.locator("[data-ex-verif]").click()
    expect(ordre.locator(".explain.no")).to_contain_text("sur 4")
    # Remonte chaque ligne à sa place, comme le ferait l'élève avec les flèches.
    attendu = ['prenom = "grace"', "initiale = prenom[0].upper()", 'message = f"Initiale : {initiale}"', "print(message)"]
    for cible, texte in enumerate(attendu):
        while True:
            lignes = ordre.locator("li code").all_inner_texts()
            k = lignes.index(texte)
            if k == cible:
                break
            ordre.locator("li").nth(k).locator("[data-monter]").click()
    ordre.locator("[data-ex-verif]").click()
    expect(ordre.locator(".explain b")).to_have_text("Exact.")
    expect(page.locator("[data-ex-chip]")).to_contain_text("Réussis")
    page.reload()
    expect(page.locator("#exercices .ex.fait")).to_have_count(3)
    assert page.errors == []


def test_indices_exercice(page):
    """Le bouton Indice révèle les indices un par un, puis se désactive ; il disparaît une fois l'exercice réussi."""
    page.goto(page.base + "#py-01")
    sortie = page.locator("#exercices [data-ex]").nth(0)
    bouton = sortie.locator("[data-ex-indice]")
    expect(bouton).to_contain_text("Indice (1 / 4)")
    bouton.click()
    expect(sortie.locator(".hint-box p")).to_have_count(1)
    expect(sortie.locator(".hint-box")).to_contain_text("commentaire")
    for _ in range(3):
        bouton.click()
    expect(sortie.locator(".hint-box p")).to_have_count(4)
    expect(sortie.locator(".hint-box")).to_contain_text("Boucle 1")
    expect(bouton).to_be_disabled()
    sortie.locator("textarea").fill('Boucle 1\na b c\nIl dit “oui”')
    sortie.locator("[data-ex-verif]").click()
    expect(sortie.locator(".explain b")).to_have_text("Exact.")
    expect(bouton).to_have_count(0)
    assert page.errors == []


def test_voir_reponse_exercice(page):
    """Voir la réponse : un clic prévient, le second remplit la réponse ; l'exercice compte comme fait, sans XP."""
    page.goto(page.base + "#py-03")
    blocs = page.locator("#exercices [data-ex]")
    trous, ordre = blocs.nth(1), blocs.nth(2)
    trous.locator("[data-ex-reponse]").click()
    expect(trous.locator(".explain")).to_contain_text("sans XP")
    trous.locator("[data-ex-reponse]").click()
    expect(trous.locator("input.trou").nth(0)).to_have_value("f")
    expect(trous.locator("input.trou").nth(1)).to_have_value("capitalize")
    expect(trous.locator(".explain b")).to_have_text("Réponse.")
    expect(trous.locator("[data-ex-reponse]")).to_have_count(0)
    ordre.locator("[data-ex-reponse]").click()
    ordre.locator("[data-ex-reponse]").click()
    expect(ordre.locator("li code").first).to_have_text('prenom = "grace"')
    expect(page.locator("[data-ex-chip]")).to_have_text("2 / 3")
    expect(page.locator("#xp")).to_have_text("0 XP")
    page.reload()
    expect(page.locator("#exercices .ex.fait")).to_have_count(2)
    expect(page.locator("#exercices [data-ex]").nth(1).locator("[data-ex-verif]")).to_have_text("Réponse vue")
    assert page.errors == []


def test_exercice_ligne_fautive(page):
    """Trouver la ligne fautive d'un Dockerfile : diagnostic, réussite, correction affichée, état conservé."""
    page.goto(page.base + "#dk-04")
    ex = page.locator("#exercices [data-ex]").nth(1)
    expect(ex.locator(".quiz-q")).to_contain_text("Trouve la ligne fautive")
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".explain.no")).to_contain_text("Clique sur la ligne")
    ex.locator("[data-ligne='3']").click()
    expect(ex.locator("[data-ligne='3']")).to_have_attribute("aria-pressed", "true")
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".explain.no")).to_contain_text("plus bas")
    ex.locator("[data-ligne='7']").click()
    expect(ex.locator("[data-ligne='3']")).to_have_attribute("aria-pressed", "false")
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".explain b")).to_have_text("Exact.")
    expect(ex.locator(".ex-corr")).to_contain_text("0.0.0.0")
    page.reload()
    ex = page.locator("#exercices [data-ex]").nth(1)
    expect(ex).to_have_class(re.compile("fait"))
    expect(ex.locator(".ex-ligne.choisie")).to_have_attribute("data-ligne", "7")
    assert page.errors == []


def test_module_docker(page):
    """Gabarit de module sur Docker : « À quoi ça sert » en tête du cours, pièges, mini-projet avant l'entretien."""
    page.goto(page.base + "#docker")
    titres = page.locator("a[href^='#dk-']").all_inner_texts()
    assert "À quoi sert Docker ?" in titres[0]
    page.goto(page.base + "#dk-13")
    ex = page.locator("#exercices [data-ex]").nth(0)
    ex.locator("[data-ligne='1']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".explain b")).to_have_text("Exact.")
    expect(ex.locator(".ex-corr")).to_contain_text("python:3.12-slim")
    page.goto(page.base + "#dk-14")
    expect(page.locator("h1")).to_contain_text("Mini-projet")
    assert page.errors == []


def test_jenkinsfile_analyse(page):
    """Un extrait Jenkinsfile s'analyse dans le navigateur : graphe des stages, builds simulés, console."""
    page.goto(page.base + "#ci-20")
    sn = page.locator(".snippet[data-lang='groovy']")
    expect(sn.locator(".snippet-bar .lbl")).to_have_text("jenkinsfile")
    sn.locator(".run").click()
    expect(sn.locator(".wf-ok")).to_be_visible()
    expect(sn.locator(".jk-res")).to_contain_text("Réussi")
    expect(sn.locator(".wf-job")).to_have_count(2)
    sn.locator("[data-ev='1']").click()
    expect(sn.locator(".wf-job.skipped")).to_have_count(1)
    sn.locator(".jk-console summary").click()
    expect(sn.locator(".jk-console pre")).to_contain_text("Stage \"Déployer\" skipped due to when conditional")
    assert page.errors == []


def test_module_kubernetes(page):
    """Gabarit de module sur Kubernetes : « À quoi ça sert » en tête, exercice sur un vrai manifeste, mini-projet."""
    page.goto(page.base + "#kubernetes")
    titres = page.locator("a[href^='#k8s-']").all_inner_texts()
    assert "À quoi sert Kubernetes ?" in titres[0]
    page.goto(page.base + "#k8s-02")
    ex = page.locator("#exercices [data-ex]").nth(0)
    ex.locator("[data-ligne='9']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".explain.no")).to_contain_text("plus bas")
    ex.locator("[data-ligne='13']").click()
    ex.locator("[data-ex-verif]").click()
    expect(ex.locator(".ex-corr")).to_contain_text("app: api")
    page.goto(page.base + "#k8s-14")
    expect(page.locator("h1")).to_contain_text("Mini-projet")
    assert page.errors == []


def test_defis_gradues(page):
    """Un défi gradué a son onglet, son code et sa progression, séparés du défi principal."""
    page.goto(page.base + "#al-13")
    onglets = page.locator("[data-defi]")
    expect(onglets).to_have_count(2)
    expect(onglets.nth(0)).to_have_attribute("aria-selected", "true")
    onglets.nth(1).click()
    expect(page.locator("#defi h2")).to_contain_text("Entretien")
    page.click('[data-act="check"]')  # le code de départ (min) fait trop de lectures
    expect(page.locator(".verdict.no")).to_be_visible(timeout=PY_TIMEOUT)
    page.click('[data-act="sol"]')
    page.click('[data-act="sol"]')
    page.click('[data-act="check"]')
    expect(page.locator(".verdict.ok")).to_be_visible(timeout=PY_TIMEOUT)
    expect(page.locator('[data-defi="1"]')).to_have_class(re.compile("fait"))
    expect(page.locator("#xp")).to_have_text("15 XP")
    page.locator('[data-defi="0"]').click()
    expect(page.locator("#defi h2")).to_have_text("Défi")
    expect(page.locator('[data-defi="0"]')).not_to_have_class(re.compile("fait"))
    page.reload()
    expect(page.locator('[data-defi="1"]')).to_have_class(re.compile("fait"))
    assert page.errors == []


def test_hors_ligne(page_hors_ligne):
    """Après une première visite, le service worker sert le site sans réseau, y compris une page jamais ouverte."""
    page = page_hors_ligne
    page.goto(page.base + "#home")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=30_000)  # clients.claim()
    page.contexte.set_offline(True)
    page.goto(page.base + "#al-13")
    page.reload()
    expect(page.locator("#defi h2")).to_have_text("Défi")
    assert page.evaluate("navigator.onLine") is False
    page.goto(page.base + "#projets")
    expect(page.locator("a[href='#pj-plateforme']")).to_be_visible()
    page.contexte.set_offline(False)
    assert page.errors == []


def test_python_hors_ligne(page_hors_ligne):
    """Pyodide, une fois utilisé, est gardé par le service worker : Python s'exécute ensuite sans réseau."""
    page = page_hors_ligne
    page.goto(page.base + "#home")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=30_000)
    expect(run_atelier(page, "print(6 * 7)\n")).to_contain_text("42")
    page.contexte.unroute("**")  # hors CI, la copie locale de Pyodide ne doit plus répondre : seul le cache compte
    page.contexte.set_offline(True)
    page.reload()
    expect(run_atelier(page, "print(6 * 8)\n")).to_contain_text("48")
    page.contexte.set_offline(False)


def test_content_security_policy(page):
    """La page refuse les scripts inline et ceux venus d'ailleurs ; Python et C++, dans leurs workers, tournent quand même."""
    page.goto(page.base + "#home")
    csp = page.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute("content")
    assert "script-src 'self';" in csp and "object-src 'none'" in csp and "unsafe-eval" not in csp
    # Un script inline injecté (ce que ferait une faille XSS) ne s'exécute pas.
    page.evaluate("""() => { const s = document.createElement("script"); s.textContent = "window.__xss = 1"; document.head.appendChild(s); }""")
    assert page.evaluate("window.__xss === undefined")
    bloque = page.evaluate("""() => new Promise((ok) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js";
        s.onload = () => ok("chargé"); s.onerror = () => ok("bloqué");
        document.head.appendChild(s); })""")
    assert bloque == "bloqué"
    page.errors.clear()  # les violations ci-dessus étaient voulues
    expect(run_atelier(page, 'print("python", 6 * 7)\n')).to_contain_text("python 42")
    expect(run_atelier(page, '#include <iostream>\nusing namespace std;\nint main() {\n    cout << "c++ " << 6 * 7 << "\\n";\n    return 0;\n}\n', lang="cpp")).to_contain_text("c++ 42")
    assert page.errors == []


def test_cpp_boucle_infinie_interrompue(page):
    """Le C++ tourne dans un worker : une boucle infinie est coupée, et la page reste réactive pendant ce temps."""
    page.goto(page.base + "#atelier")
    page.click('.seg button[data-lang="cpp"]')
    page.fill("#ed-atelier", "int main() {\n    while (true) {}\n    return 0;\n}\n")
    page.click('[data-act="run"]')
    expect(page.locator(".console")).to_contain_text("Exécution")
    assert page.evaluate("new Promise((ok) => setTimeout(() => ok(true), 50))")  # le fil principal répond
    expect(page.locator(".console")).to_contain_text("Arrêt après", timeout=45_000)
    assert page.errors == []


def test_comptes_desactives_sans_configuration(page):
    """config.js vide (celui du dépôt) : pas de lien Connexion, et la page l'explique."""
    page.goto(page.base + "#home")
    expect(page.locator("#compte-lien")).to_be_hidden()
    page.goto(page.base + "#connexion")
    expect(page.locator(".auth")).to_contain_text("pas encore activés")
    assert page.errors == []


def test_connexion_par_email(page_comptes):
    page = page_comptes
    page.goto(page.base + "#home")
    lien = page.locator("#compte-lien")
    expect(lien).to_have_text("Connexion")
    lien.click()
    expect(page.locator(".auth h1")).to_have_text("Se connecter")
    page.fill('input[name="email"]', "ada@exemple.org")
    page.fill('input[name="mdp"]', "mauvais-mdp1")
    page.click('button[type="submit"]')
    expect(page.locator(".auth-err")).to_have_text("Adresse e-mail ou mot de passe incorrect.")
    page.fill('input[name="mdp"]', "analytique42")
    page.click('button[type="submit"]')
    expect(page).to_have_url(re.compile("#compte$"))
    expect(lien).to_contain_text("Ada Lovelace")
    expect(page.locator(".compte-id")).to_contain_text("ada@exemple.org")
    page.reload()  # la session survit au rechargement
    expect(page.locator("#compte-lien")).to_contain_text("Ada Lovelace")
    page.click("[data-deconnexion]")
    expect(page.locator("#compte-lien")).to_have_text("Connexion")
    expect(page).to_have_url(re.compile("#home$"))
    assert page.errors == []


def test_inscription_et_mot_de_passe_oublie(page_comptes):
    page = page_comptes
    page.goto(page.base + "#inscription")
    page.fill('input[name="email"]', "grace@exemple.org")
    page.fill('input[name="mdp"]', "court")
    page.click('button[type="submit"]')
    expect(page.locator(".auth-err")).to_contain_text("10 caractères")
    assert not any(a[1] == "/auth/v1/signup" for a in page.supabase.appels)  # vérifié avant l'envoi
    page.fill('input[name="email"]', "ada@exemple.org")
    page.fill('input[name="mdp"]', "analytique42")
    page.click('button[type="submit"]')
    expect(page.locator(".auth-err")).to_contain_text("existe déjà")
    page.fill('input[name="nom"]', "Grace")
    page.fill('input[name="email"]', "grace@exemple.org")
    page.click('button[type="submit"]')
    expect(page).to_have_url(re.compile("#compte$"))
    expect(page.locator("#compte-lien")).to_contain_text("Grace")
    page.click("[data-deconnexion]")
    expect(page).to_have_url(re.compile("#home$"))
    page.goto(page.base + "#mot-de-passe-oublie")
    page.fill('input[name="email"]', "ada@exemple.org")
    page.click('button[type="submit"]')
    expect(page.locator(".auth-ok")).to_contain_text("lien vient d'y être envoyé")
    assert any(a[1] == "/auth/v1/recover" and a[3].get("email") == "ada@exemple.org" for a in page.supabase.appels)
    assert page.errors == []


def test_connexion_github_redirige_vers_le_fournisseur(page_comptes):
    page = page_comptes
    page.goto(page.base + "#connexion")
    expect(page.locator('[data-fournisseur="google"]')).to_have_count(0)  # désactivé dans le projet : pas de bouton
    page.click('[data-fournisseur="github"]')
    page.wait_for_url(re.compile(r"test\.supabase\.co/auth/v1/authorize"))
    q = parse_qs(urlparse(page.url).query)
    assert q["provider"] == ["github"]
    assert q["redirect_to"] == [page.base.rstrip("#").split("#")[0]]
    assert q.get("code_challenge_method") == ["s256"]  # PKCE


def test_progression_synchronisee(page_comptes):
    """À la connexion, la progression du navigateur et celle du compte se rejoignent ; un conflit avec un autre
    appareil est résolu par fusion, sans rien perdre."""
    page = page_comptes
    fs = page.supabase
    fs.progression = {"donnees": {"xp": 80, "lessons": {"al-01": {"quiz": {}, "ch": True, "sol": False}}, "maj": 1, "compte": "11111111-1111-1111-1111-111111111111"}, "revision": 3}
    page.add_init_script("""if (!sessionStorage.getItem("init")) { sessionStorage.setItem("init", "1");
        localStorage.setItem("boucle-v1", JSON.stringify({ xp: 50, lessons: { "py-01": { quiz: {}, ch: true, sol: false } }, maj: 2, days: [] })); }""")
    page.goto(page.base + "#connexion")
    page.fill('input[name="email"]', "ada@exemple.org")
    page.fill('input[name="mdp"]', "analytique42")
    page.click('button[type="submit"]')
    expect(page.locator("#synchro")).to_have_text("Ta progression est synchronisée avec ton compte.")
    expect(page.locator("#xp")).to_have_text("80 XP")
    assert fs.progression["revision"] == 4
    lecons = fs.progression["donnees"]["lessons"]
    assert lecons["py-01"]["ch"] and lecons["al-01"]["ch"], "le compte a les leçons des deux côtés"
    # Un autre appareil écrit juste avant nous : conflit, relecture, fusion, nouvel envoi.
    def autre_appareil(f):
        d = dict(f.progression["donnees"])
        d["lessons"] = {**d["lessons"], "sql-01": {"quiz": {}, "ch": True, "sol": False}}
        f.progression = {"donnees": d, "revision": f.progression["revision"] + 1}
    fs.avant_ecriture = autre_appareil
    page.goto(page.base + "#devops")
    page.locator('article.rnode[data-node="do-net"] label.check').click()
    page.wait_for_function("() => document.querySelector('#synchro') && /synchronisée/.test(document.querySelector('#synchro').textContent)")
    page.wait_for_timeout(2600)  # envoi groupé après 2 s
    expect(page.locator("#synchro")).to_have_text("Ta progression est synchronisée avec ton compte.")
    d = fs.progression["donnees"]
    assert fs.progression["revision"] == 6
    assert d["roadmap"]["do-net"] is True and d["lessons"]["sql-01"]["ch"] and d["lessons"]["py-01"]["ch"]
    assert page.evaluate("JSON.parse(localStorage.getItem('boucle-v1')).lessons['sql-01'].ch") is True
    assert page.errors == []


def test_espace_personnel(page_comptes):
    """Mon compte : chiffres, profil modifiable, roadmap suivie au tableau de bord, suppression confirmée."""
    page = page_comptes
    fs = page.supabase
    fs.progression = {"donnees": {"xp": 230, "roadmap": {"ml-python": True}, "days": [], "maj": 1, "compte": "11111111-1111-1111-1111-111111111111"}, "revision": 2}
    page.goto(page.base + "#connexion")
    page.fill('input[name="email"]', "ada@exemple.org")
    page.fill('input[name="mdp"]', "analytique42")
    page.click('button[type="submit"]')
    expect(page.locator(".compte-id h1")).to_have_text("Ada Lovelace")
    expect(page.locator(".compte-chiffres")).to_contain_text("230")
    expect(page.locator(".compte-chiffres")).to_contain_text("niveau 2")
    expect(page.locator(".espace")).to_contain_text("Choisis une roadmap")
    page.fill('form[data-form="profil"] input[name="nom"]', "Ada L.")
    page.select_option('select[name="objectif"]', "ml")
    page.select_option('select[name="roadmap"]', "ml")
    page.click('form[data-form="profil"] button[type="submit"]')
    expect(page.locator('form[data-form="profil"] .auth-ok')).to_have_text("Profil enregistré.")
    expect(page.locator("#compte-lien")).to_contain_text("Ada L.")
    assert fs.utilisateurs["ada@exemple.org"]["objectif"] == "ml"
    page.reload()
    expect(page.locator(".tdb-rm")).to_contain_text("Roadmap ML")
    expect(page.locator('select[name="objectif"]')).to_have_value("ml")
    bouton = page.locator('form[data-form="suppression"] button[type="submit"]')
    expect(bouton).to_be_disabled()
    page.fill('form[data-form="suppression"] input[name="conf"]', "SUPPRIMER")
    bouton.click()
    expect(page).to_have_url(re.compile("#home$"))
    expect(page.locator("#compte-lien")).to_have_text("Connexion")
    assert fs.supprimes == ["11111111-1111-1111-1111-111111111111"]
    assert page.evaluate("JSON.parse(localStorage.getItem('boucle-v1')).xp") == 0
    assert page.errors == []
