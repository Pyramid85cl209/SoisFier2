/* EP-15 (jardin, DT00-38 hors sujet) : chaque étape de chaque espèce est identique au SVG de référence de Design ; 4 jetons --ill-* au plus ; aucune couleur écrite. Sans navigateur ni base.
   Référence : design/ep-15/sources/jardin-fige.json du dépôt de documentation (variable JARDIN_REF, sinon ../SoisFier-Doc). */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ref = process.env.JARDIN_REF || ["/home/claude/soisfier-doc/design/ep-15/sources/jardin-fige.json", path.join(__dirname, "../../../../soisfier-doc/design/ep-15/sources/jardin-fige.json")].find(fs.existsSync);
let fails = 0; const ok = (n, c, d = "") => { console.log((c ? "OK  " : "KO  ") + n + (c ? "" : "  [" + d + "]")); if (!c) fails++; };
if (!ref) { console.log("SKIP : référence de Design introuvable (JARDIN_REF)"); process.exit(0); }
const src = fs.readFileSync(path.join(__dirname, "../../../app/js/garden.js"), "utf8");
const a = src.indexOf("const JARDIN = (() => {"), b = src.indexOf("const { jardinArt", a);
const ctx = {}; vm.createContext(ctx); vm.runInContext(src.slice(a, b) + "; this.J = JARDIN;", ctx);
const J = ctx.J, R = JSON.parse(fs.readFileSync(ref, "utf8")).dessins;
ok("50 dessins de référence", R.length === 50, R.length);
let diff = [], tok = [], col = [];
for (const d of R) {
  const st = +d.etape, sp = d.espece && d.espece !== "None" ? d.espece : "tournesol";
  const s = J.jardinArt(st, sp, "var(--pot)");
  if (s !== d.svg) diff.push(d.id);
  if (J.jardinKey(st, sp) !== d.id) diff.push("clé " + d.id);
  const t = new Set([...s.matchAll(/var\(--(ill-[a-z-]+)\)/g)].map(m => m[1]).filter(x => x !== "ill-shade").map(x => x === "ill-line-in" ? "ill-line" : x.replace(/-alt$/, "")));
  if (t.size > 4) tok.push(d.id + ":" + t.size);
  if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/.test(s)) col.push(d.id);
}
ok("chaque étape de chaque espèce identique au SVG de référence", !diff.length, diff.slice(0, 5).join(" "));
ok("4 jetons --ill-* au plus par dessin", !tok.length, tok.join(" "));
ok("aucune couleur écrite", !col.length, col.join(" "));
ok("clé inconnue : tournesol ; étape bornée", J.jardinArt(99, "x", "red") === J.jardinArt(13, "tournesol", "red") && J.jardinArt(-3, "x", "red") === J.jardinArt(0, "tournesol", "red"));
ok("grade 0 : étape 10", J.jardinStageForGrade(0) === 10 && J.jardinStageForGrade(3) === 13);
process.exit(fails ? 1 : 0);
