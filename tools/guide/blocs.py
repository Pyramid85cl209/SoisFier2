"""Repères des blocs du guide (EP-19, ADR-78) : chaque bloc de texte (titre, paragraphe, élément de liste, légende, cellule) porte data-r="<partie>-<n>",
le même dans les trois pages ; la page de relecture en fait une carte par repère. Un bloc sans équivalent dans une autre langue n'a pas de repère.
Usage : python3 tools/guide/blocs.py   (code de sortie 1 s'il y a une erreur ; joué aussi par check.py)
Ajouter un bloc au guide : lui donner dans les trois pages le même repère, <partie>-<n> avec n supérieur à tous les repères de la partie."""
import os, re, sys
from html.parser import HTMLParser
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
PAGES = {"fr": "guide/index.html", "ar": "guide/ar/index.html", "en": "guide/en/index.html"}
BLOCKS = {"p", "li", "h2", "h3", "h4", "figcaption", "th", "td"}
# Blocs sans équivalent dans les autres langues, sans repère (état du 07/12/2026) : un écart est une erreur à examiner, puis à reporter ici si voulu.
SANS_REPERE = {"fr": 2, "ar": 6, "en": 6}

class Parser(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.parts = []; s.cur = None; s.stack = []; s.skip = 0
    def handle_starttag(s, t, a):
        a = dict(a)
        if t == "section" and "part" in (a.get("class") or "").split():
            s.cur = []; s.parts.append((a.get("id"), s.cur)); return
        if s.cur is None: return
        if t == "span" and a.get("class") == "num": s.skip += 1; return
        if t in BLOCKS:
            b = {"tag": t, "text": "", "r": a.get("data-r")}; s.cur.append(b); s.stack.append(b)
    def handle_endtag(s, t):
        if s.stack and s.stack[-1]["tag"] == t: s.stack.pop()
        if t == "span" and s.skip: s.skip -= 1
    def handle_data(s, d):
        if s.cur is not None and not s.skip and s.stack: s.stack[-1]["text"] += d

def load(lang):
    p = Parser(); p.feed(open(os.path.join(ROOT, PAGES[lang]), encoding="utf-8").read())
    for _, bl in p.parts:
        for b in bl: b["text"] = re.sub(r"\s+", " ", b["text"]).strip()
    return p.parts

def main():
    errs = []; sets = {}
    for lg in PAGES:
        parts = load(lg); seen = []; sans = 0
        for pid, bl in parts:
            for b in bl:
                if not b["r"]: sans += 1; continue
                if not re.fullmatch(re.escape(pid) + r"-[1-9]\d*", b["r"]): errs.append(f"{lg} : repère « {b['r']} » hors de la partie {pid}")
                seen.append(b["r"])
        dup = {r for r in seen if seen.count(r) > 1}
        if dup: errs.append(f"{lg} : repères en double : {sorted(dup)}")
        if sans != SANS_REPERE[lg]: errs.append(f"{lg} : {sans} blocs sans repère, {SANS_REPERE[lg]} attendus (SANS_REPERE)")
        sets[lg] = set(seen)
    for lg in ("ar", "en"):
        if sets[lg] != sets["fr"]:
            errs.append(f"{lg} ≠ fr : seulement en {lg} {sorted(sets[lg] - sets['fr'])} ; seulement en fr {sorted(sets['fr'] - sets[lg])}")
    print(f"repères : {len(sets['fr'])} par page ; blocs sans repère : {SANS_REPERE}")
    for e in errs: print("ERREUR", e)
    return 1 if errs else 0

if __name__ == "__main__":
    sys.exit(main())
