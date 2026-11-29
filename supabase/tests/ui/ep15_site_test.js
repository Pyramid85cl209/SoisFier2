/* EP-15 (R00-11 CA3, DT00-38, ADR-60) : guide et vitrine sans emoji (hors la liste des dessins manquants), sans appel à Google, palette par les jetons, polices du site, nom et accroche de la langue. Lecture des fichiers, sans navigateur. */
const fs = require("fs"), path = require("path"), R = path.join(__dirname, "../../..");
let fails = 0; const ok = (n, c, d = "") => { console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  [" + d + "]")); if (!c) fails++; };
const EMOJI = /[\u{1F000}-\u{1FAFF}☀-➿⭐⏰-⏿]️?/gu;
const SANS_DESSIN = new Set(["☐", "☰"]);   // seuls caractères de texte (case vide et menu du guide), pas des emoji ; aucun emoji toléré
const NAME = { fr: "Graine de Calme", en: "Gentle Seed", ar: "بذرة الهدوء" }, TAG = { fr: "Moins de crises, plus de fleurs", en: "Fewer meltdowns, more flowers", ar: "أزمات أقل، وزهور أكثر" };
const pages = { guide: { fr: "guide/index.html", en: "guide/en/index.html", ar: "guide/ar/index.html" }, vitrine: { fr: "vitrine/index.html", en: "vitrine/en/index.html", ar: "vitrine/ar/index.html" } };
for (const [kind, L] of Object.entries(pages)) for (const [lg, f] of Object.entries(L)) {
  const s = fs.readFileSync(path.join(R, f), "utf8"), vis = s.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>/g, " ");
  const left = (s.match(EMOJI) || []).filter(e => !SANS_DESSIN.has(e));
  ok(`${kind} ${lg} : aucun emoji sans exception (hors ☐ et ☰, caractères de texte)`, !left.length, left.join(" "));
  ok(`${kind} ${lg} : pas d'appel à Google`, !/googleapis|gstatic/.test(s));
  ok(`${kind} ${lg} : nom de la langue, accroche en haut, « SoisFier » seulement dans #rename`, s.includes(NAME[lg]) && s.includes(TAG[lg]) && (kind === "vitrine" ? !/SoisFier/.test(vis) : (vis.match(/SoisFier(?!2)/g) || []).length === 1), (vis.match(/.{20}SoisFier(?!2).{20}/g) || []).slice(0, 2).join("|"));
  ok(`${kind} ${lg} : jetons et logo`, /css\/tokens\.css/.test(s) && /icons\/app\.svg/.test(s));
}
for (const f of ["guide/guide.css", "tools/vitrine/style.css"]) { const c = fs.readFileSync(path.join(R, f), "utf8"); ok(f + " : aucune couleur écrite, un seul thème (prefers-color-scheme des jetons)", !/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(c) && !/data-theme/.test(c) && !/Fredoka|Atkinson Hyperlegible[",]/.test(c)); }
process.exit(fails ? 1 : 0);
