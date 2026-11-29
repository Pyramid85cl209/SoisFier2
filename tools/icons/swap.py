"""Remplace les emoji d'une page (guide, vitrine) par le dessin d'EP-15 correspondant (R00-11 CA3).
Le dessin vient de app/img/icons-1.svg, appelé en <use> ; un emoji sans dessin est laissé tel quel et listé.
Usage : python3 tools/icons/swap.py fichier.html préfixe-vers-la-racine-du-site [langue]   (ex. guide/index.html ../ fr)"""
import re, sys

# emoji -> identifiant du dessin (mêmes choix que l'application : ⭐ mk.star, 🏖️ st.holiday, ⏸️ st.pause…)
MAP = {"⭐": "mk.star", "⏸": "st.pause", "🏖": "st.holiday", "🌐": "ui.lang", "🔔": "ui.bell", "🌻": "1f33b", "⏰": "23f0",
       "📷": "ui.scan", "⚠": "ui.alert", "⏳": "st.wait", "✓": "ui.check", "✔": "ui.check", "✕": "ui.close", "💪": "badge.bonus",
       "📋": "tab.routines", "⚖": "ui.balance", "✉": "ui.mail", "🌷": "jardin.13.tulipe-rose", "✅": "ui.check", "🎁": "1f381", "🐷": "1f437", "🤝": "1f91d", "📱": "1f4f1", "📖": "1f4d6"}
STAR = {"fr": "étoile", "en": "star", "ar": "نجمة"}   # nom accessible du dessin de l'étoile (le seul qui porte du sens seul)
EMOJI = re.compile(r"[\U0001F000-\U0001FAFF☀-➿⭐⏰-⏿][️]?")


def svg(e, up, lang):
    i = MAP[e]
    if e == "✅":   # la case cochée de l'enfant : coche dans un rond --success (choix du pilote, Design 29/11/2026)
        return f'<span class="ok-dot" aria-hidden="true"><svg class="ic" aria-hidden="true" focusable="false"><use href="{up}img/icons-1.svg#{i}"/></svg></span>'
    if e == "🌷": return f'<svg class="ic ic-tall" aria-hidden="true" focusable="false"><use href="{up}img/icons-1.svg#{i}"/></svg>'
    label = f' role="img" aria-label="{STAR[lang]}"' if e == "⭐" else ' aria-hidden="true"'
    return f'<svg class="ic"{label} focusable="false"><use href="{up}img/icons-1.svg#{i}"/></svg>'


def swap(text, up, lang="fr"):
    """Texte HTML : remplace les emoji hors des balises ; dans un attribut, retire l'emoji. Renvoie (texte, sans_dessin)."""
    missing = []
    def tag(m):  # emoji dans une balise (attribut) : retiré
        return EMOJI.sub(lambda x: "" if x.group(0)[0] in MAP else (missing.append(x.group(0)) or x.group(0)), m.group(0))
    parts = re.split(r"(<[^>]*>)", text); out = []
    for p in parts:
        if p.startswith("<") and p.endswith(">"): out.append(tag(re.match(r"(?s).*", p)))
        else: out.append(EMOJI.sub(lambda x: svg(x.group(0)[0], up, lang) if x.group(0)[0] in MAP else (missing.append(x.group(0)) or x.group(0)), p))
    return "".join(out), missing


if __name__ == "__main__":
    f, up = sys.argv[1], sys.argv[2]; lang = sys.argv[3] if len(sys.argv) > 3 else "fr"
    s = open(f, encoding="utf-8").read(); s, miss = swap(s, up, lang)
    open(f, "w", encoding="utf-8").write(s); print(f, "sans dessin :", sorted(set(miss)))
