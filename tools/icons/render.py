"""Pré-rend les dessins des routines en PNG 192 x 192 pour les notifications (EP-15, ADR-63).
Un fichier par identifiant de routine (EMO_R, TPL_R, TPL_X) et le dessin arabe ar.1f524, sur fond --surface du thème clair.
Les couleurs sont lues dans tokens.css par Chromium (jamais recopiées) ; l'empreinte de icons-1.svg et tokens.css est écrite dans app/img/notif/source.txt.
Usage : python3 tools/icons/render.py   (Playwright pour Python, Chrome sans fenêtre)"""
import hashlib, os, re, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
APP = os.path.join(ROOT, "app")
OUT = os.path.join(APP, "img", "notif")
CHROME = "/usr/bin/google-chrome"


def block(path, name):
    s = open(path, encoding="utf-8").read(); j = s.index("const " + name + " = ") + len("const " + name + " = "); d = 0
    for k in range(j, len(s)):
        if s[k] == "[": d += 1
        elif s[k] == "]":
            d -= 1
            if d == 0: return s[j:k + 1]


def cp(e): return "-".join(f"{ord(c):x}" for c in e if ord(c) != 0xFE0F)


def ids():
    sym = set(re.findall(r'<symbol id="([^"]+)"', open(os.path.join(APP, "img", "icons-1.svg"), encoding="utf-8").read()))
    out = set()
    for path, name in [("js/core.js", "EMO_R"), ("js/rules.js", "TPL_R"), ("js/rules.js", "TPL_X")]:
        for m in re.findall(r'"([^"\\]+)"', block(os.path.join(APP, path), name)):
            if all(ord(c) >= 0x2000 or ord(c) == 0x200D for c in m) and cp(m) in sym: out.add(cp(m))
    ar = sorted(i for i in sym if i.startswith("ar.") and i[3:] in out)   # dessins arabes des identifiants de routine
    return sorted(out) + ar


def fingerprint():
    h = hashlib.sha256()
    for f in ("img/icons-1.svg", "css/tokens.css"): h.update(open(os.path.join(APP, f), "rb").read())
    return h.hexdigest()


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    L = ids()
    svg = open(os.path.join(APP, "img", "icons-1.svg"), encoding="utf-8").read()
    html = f'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="file://{APP}/css/tokens.css"><style>body{{margin:0;background:var(--surface)}}#c{{width:192px;height:192px;display:grid;place-items:center;background:var(--surface)}}</style>{svg}<div id="c"><svg id="s" width="128" height="128"><use id="u"/></svg></div>'
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": 192, "height": 192}, device_scale_factor=1, color_scheme="light")
        tmp = os.path.join(tempfile.mkdtemp(), "page.html"); open(tmp, "w", encoding="utf-8").write(html)
        pg.goto("file://" + tmp); pg.wait_for_timeout(300)
        for i in L:
            pg.evaluate("i => document.getElementById('u').setAttribute('href', '#' + i)", i)
            pg.locator("#c").screenshot(path=os.path.join(OUT, i + ".png"))
        b.close()
    for f in os.listdir(OUT):
        if f.endswith(".png") and f[:-4] not in L: os.remove(os.path.join(OUT, f))
    open(os.path.join(OUT, "source.txt"), "w", encoding="utf-8").write(f"{fingerprint()}\n{len(L)} fichiers\n")
    print(len(L), "fichiers")
