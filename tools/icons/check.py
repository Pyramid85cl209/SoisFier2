"""Contrôle des dessins (R00-11 CA2, -solution §5.8) : 5 jetons --ill-* au plus par dessin (contour compris, ombre exclue), aucune couleur écrite.
Les dessins de l'étape de pot du jardin (pot = couleur de l'enfant) sont contrôlés par supabase/tests/ui/ep15_jardin_test.js.
Usage : python3 tools/icons/check.py   (code de sortie 1 si un dessin échoue)"""
import os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
svg = open(os.path.join(ROOT, "app", "img", "icons-1.svg"), encoding="utf-8").read()
syms = re.findall(r'<symbol id="([^"]+)"[^>]*>(.*?)</symbol>', svg, re.S)
bad = []
for i, body in syms:
    toks = {re.sub(r"-alt$", "", m) for m in re.findall(r"var\(--(ill-[a-z-]+)\)", body) if m != "ill-shade"}
    toks = {"ill-line" if t == "ill-line-in" else t for t in toks}
    if len(toks) > 5: bad.append(f"{i} : {len(toks)} jetons")
    if re.search(r"#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(", body): bad.append(f"{i} : couleur écrite")
    if "currentColor" in body and i != "ui.check": bad.append(f"{i} : currentColor (réservé à ui.check)")
print(len(syms), "dessins,", len(bad), "écart(s)")
for b in bad: print(" ", b)
sys.exit(1 if bad else 0)
