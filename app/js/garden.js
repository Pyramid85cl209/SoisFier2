"use strict";
/* SoisFier : Jardin : dessins (SVG) */
/* ================= Jardin : dessins ================= */
const GC = { leaf: "var(--ill-leaf)", leafD: "var(--ill-line)", stem: "var(--ill-leaf)", soil: "var(--ill-wood)", soilD: "var(--ill-shade)", yel: "var(--ill-gold)", yelD: "var(--ill-shade)", ctr: "var(--ill-wood)", ctrD: "var(--ill-line)", cheek: "var(--ill-pink)", ink: "var(--on-kid)" };
const SP = {   // DEC-26 : une teinte de pétale par espèce, volume par --ill-shade (pd = même teinte)
  "tournesol": { k: "sun", pe: "var(--ill-gold)", pd: "var(--ill-gold)", ct: "var(--ill-wood)" },
  "marguerite": { k: "sun", pe: "var(--ill-paper)", pd: "var(--ill-paper)", ct: "var(--ill-gold)", np: 14 },
  "cosmos-rose": { k: "cosmos", pe: "var(--ill-pink)", pd: "var(--ill-pink)" },
  "cosmos-orange": { k: "cosmos", pe: "var(--ill-orange)", pd: "var(--ill-orange)" },
  "cosmos-rouge": { k: "cosmos", pe: "var(--ill-warm)", pd: "var(--ill-warm)" },
  "tulipe-rose": { k: "tulip", pe: "var(--ill-pink)", pd: "var(--ill-line)" },
  "tulipe-jaune": { k: "tulip", pe: "var(--ill-gold)", pd: "var(--ill-line)" },
  "tulipe-violette": { k: "tulip", pe: "var(--ill-violet)", pd: "var(--ill-line)" },
  "tulipe-rouge": { k: "tulip", pe: "var(--ill-warm)", pd: "var(--ill-line)" },
  "hellebore": { k: "hell", pe: "var(--ill-paper)", pd: "var(--ill-paper)" }
};
const SEASON_SP = { printemps: ["tulipe-rose", "marguerite", "tulipe-jaune", "tulipe-violette"], ete: ["tournesol", "cosmos-rose", "marguerite", "tournesol"],
  automne: ["cosmos-orange", "tournesol", "cosmos-rouge", "marguerite"], hiver: ["hellebore", "tulipe-rouge", "hellebore", "marguerite"] };
const spName = k => t("garden.species." + k);
const SEASON_NAME = new Proxy({}, { get: (_, k) => t("garden.seasonOf." + String(k)) });   // « du printemps », « de l'été »…
const GRADE_NAME = new Proxy([], { get: (_, i) => /^\d+$/.test(String(i)) ? t("garden.grade")[+i] : undefined });
const STAGE_NAME = new Proxy([], { get: (_, i) => /^\d+$/.test(String(i)) ? t("garden.stage")[+i] : undefined });
const leafG = (x, y, a, s = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0 C 8 -12, 27 -13, 36 0 C 27 11, 8 12, 0 0 Z" fill="${GC.leaf}" stroke="${GC.leafD}" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 0 Q 18 -1.5 31 0" stroke="${GC.leafD}" stroke-width="1.3" fill="none" stroke-linecap="round"/></g>`;
const sparkG = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -10 Q2 -2 10 0 Q2 2 0 10 Q-2 2 -10 0 Q-2 -2 0 -10 Z" fill="${GC.yel}"/>`;
const beeG = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="-3" cy="-9" rx="6" ry="4" fill="var(--sunken)" stroke="var(--ill-water)"/><ellipse cx="4" cy="-9" rx="6" ry="4" fill="var(--sunken)" stroke="var(--ill-water)"/><ellipse rx="9" ry="7" fill="${GC.yel}"/><path d="M-3 -6 L-3 6 M2 -6.5 L2 6.5" stroke="var(--ill-line)" stroke-width="2.4"/><circle cx="8" cy="-1" r="1.4" fill="var(--ill-line)"/></g>`;
function headG(key, cx, cy, r, open = 1, smile = false) {
  const sp = SP[key] || SP.tournesol; let p = "";
  if (sp.k === "sun") {
    const n = sp.np || 16;
    for (let k = 0; k < n; k++) p += `<ellipse cx="${cx}" cy="${(cy - r * (.6 + .85 * open)).toFixed(1)}" rx="${(r * .38).toFixed(1)}" ry="${(r * .85 * open).toFixed(1)}" fill="${k % 2 ? sp.pd : sp.pe}" ${sp.pe === "var(--ill-paper)" ? 'stroke="var(--sunken)" stroke-width=".8"' : ""} transform="rotate(${k * 360 / n} ${cx} ${cy})"/>`;
    p += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${sp.ct}"/>`;
    if (sp.ct !== GC.yel) p += `<circle cx="${cx}" cy="${cy}" r="${(r * .72).toFixed(1)}" fill="none" stroke="${GC.ctrD}" stroke-width="1.4" stroke-dasharray="2 3"/>`;
  } else if (sp.k === "cosmos" || sp.k === "hell") {
    const n = sp.k === "cosmos" ? 8 : 5, rx = sp.k === "cosmos" ? r * .62 : r * .82;
    for (let k = 0; k < n; k++) p += `<ellipse cx="${cx}" cy="${(cy - r * (.45 + .75 * open)).toFixed(1)}" rx="${rx.toFixed(1)}" ry="${(r * .95 * open).toFixed(1)}" fill="${k % 2 ? sp.pd : sp.pe}" ${sp.k === "hell" ? 'stroke="var(--sunken)" stroke-width="1"' : ""} transform="rotate(${k * 360 / n} ${cx} ${cy})"/>`;
    p += sp.k === "hell" ? `<circle cx="${cx}" cy="${cy}" r="${(r * .5).toFixed(1)}" fill="var(--ill-leaf)"/><circle cx="${cx}" cy="${cy}" r="${(r * .25).toFixed(1)}" fill="${GC.yel}"/>` : `<circle cx="${cx}" cy="${cy}" r="${(r * .5).toFixed(1)}" fill="${GC.yel}"/>`;
  } else {
    const s = r / 11, w = 11 * s * (.55 + .45 * open);
    p += `<path d="M${cx - w} ${cy - 14 * s} Q${cx - w} ${cy + 10 * s} ${cx} ${cy + 12 * s} Q${cx + w} ${cy + 10 * s} ${cx + w} ${cy - 14 * s} L${cx + w * .45} ${cy - 6 * s} L${cx} ${cy - 18 * s} L${cx - w * .45} ${cy - 6 * s} Z" fill="${sp.pe}" stroke="${sp.pd}" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  if (smile) p += `<ellipse cx="${cx - r * .35}" cy="${cy - r * .15}" rx="2.4" ry="3.2" fill="var(--ill-line)"/><ellipse cx="${cx + r * .35}" cy="${cy - r * .15}" rx="2.4" ry="3.2" fill="var(--ill-line)"/><path d="M${cx - r * .35} ${cy + r * .25} q${r * .35} ${r * .4} ${r * .7} 0" stroke="var(--ill-line)" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  return p;
}
const budG = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${GC.leaf}" stroke="${GC.leafD}" stroke-width="1.7"/><path d="M${x - rx * .7} ${y - ry * .3} L${x} ${y + ry * .7} L${x + rx * .7} ${y - ry * .3}" stroke="${GC.leafD}" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`;
function tipsG(key, x, y, s) { const c = (SP[key] || SP.tournesol).pe; let g = ""; for (let k = -2; k <= 2; k++) g += `<ellipse cx="${x + k * 6 * s}" cy="${y - 14 * s}" rx="${4 * s}" ry="${9 * s}" fill="${c}" stroke="${c === "var(--ill-paper)" ? "var(--sunken)" : "none"}" transform="rotate(${k * 18} ${x} ${y})"/>`; return g + budG(x, y, 13 * s, 12 * s); }
/* Plante en pot : une étape (0 à 13) tracée par le générateur de Design (série A2 figée, EP-15 ; source design/ep-15/sources/jardin-etapes.js). Étapes 0 à 9 communes, 10 à 13 par espèce ; logo L2 dans le pot à l'étape 3 ; couleurs : 4 jetons --ill-* au plus, pot = couleur de l'enfant. */
const JARDIN = (() => {
  const SPT = {
    "tournesol": { k: "sun", pe: "gold", ct: "wood", n: 14 }, "marguerite": { k: "sun", pe: "paper", ct: "gold", n: 14 },
    "cosmos-rose": { k: "cosmos", pe: "pink", ct: "gold" }, "cosmos-orange": { k: "cosmos", pe: "orange", ct: "gold" }, "cosmos-rouge": { k: "cosmos", pe: "warm", ct: "gold" },
    "tulipe-rose": { k: "tulip", pe: "pink" }, "tulipe-jaune": { k: "tulip", pe: "gold" }, "tulipe-violette": { k: "tulip", pe: "violet" }, "tulipe-rouge": { k: "tulip", pe: "warm" },
    "hellebore": { k: "hell", pe: "paper", ct: "leaf-soft" } };
  const LN = "var(--ill-line)", SW = 4.5, tk = n => `var(--ill-${n})`;
  const faceT = (cx, y, k, ink) => `<g transform="translate(${cx} ${y}) scale(${k})"><path d="M-24 0 q8 -9 16 0 M8 0 q8 -9 16 0" stroke="${ink}" stroke-width="3.6" fill="none" stroke-linecap="round"/><ellipse cx="-30" cy="16" rx="8" ry="5" fill="${ink}" opacity=".22"/><ellipse cx="30" cy="16" rx="8" ry="5" fill="${ink}" opacity=".22"/><path d="M-8 15 q8 8 16 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/></g>`;
  const pot = c => `<path d="M58 152 H142 C142 190 124 214 100 214 C76 214 58 190 58 152Z" fill="${c}" stroke="${LN}" stroke-width="${SW}" stroke-linejoin="round"/><path d="M142 152 C142 190 124 214 100 214 C118 206 132 186 134 152Z" fill="var(--ill-shade)"/><rect x="50" y="142" width="100" height="16" rx="8" fill="${c}" stroke="${LN}" stroke-width="${SW}"/><ellipse cx="100" cy="146" rx="40" ry="3.5" fill="var(--ill-shade)"/>${faceT(100, 180, .62, "var(--on-kid)")}`;
  const lf = (x, y, a, s = 1, f = tk("leaf")) => `<path transform="translate(${x} ${y}) rotate(${a}) scale(${s})" d="M0 0 C10 -14 30 -14 38 0 C30 12 10 12 0 0Z" fill="${f}" stroke="${LN}" stroke-width="${(SW / s).toFixed(2)}" stroke-linejoin="round"/>`;
  const stem = d => `<path d="${d}" stroke="${LN}" stroke-width="10" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${tk("leaf")}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const glow = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="${tk("gold")}" opacity=".22"/><circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="${tk("gold")}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="${tk("gold")}" stroke="${LN}" stroke-width="3"/>`;
  const spark = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -8 Q1.6 -1.6 8 0 Q1.6 1.6 0 8 Q-1.6 1.6 -8 0 Q-1.6 -1.6 0 -8Z" fill="${tk("gold")}"/>`;
  const zz = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0h8l-8 9h8" stroke="${tk("violet")}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const seedPath = "M100 102 C148 102 158 132 156 156 C154 184 130 202 100 202 C70 202 46 184 44 156 C42 132 52 102 100 102Z";
  const soil = `<ellipse cx="100" cy="146" rx="36" ry="5" fill="var(--ill-shade)"/>`;
  const leaves = (h, n) => { let g = ""; const s = Math.min(1.05, .6 + h / 260), at = [.22, .26, .48, .52, .72, .75];
    for (let i = 0; i < n; i++) { const y = 146 - h * at[i], left = i % 2 === 0; g += lf(100, y, left ? 205 : -25, s * (1 - i * .06)); } return g; };
  const vineA = (h, curl) => stem(`M100 146 C96 ${146 - h * .35} 106 ${146 - h * .65} 100 ${146 - h}${curl ? ` C96 ${146 - h - 12} 108 ${146 - h - 22} 116 ${146 - h - 14}` : ""}`);
  const branch = h => stem(`M100 ${146 - h * .58} Q80 ${146 - h * .6} 66 ${146 - h * .78}`);
  // Tête de fleur d'une espèce : (x, y) centre, r rayon du cœur, o ouverture (0,1 fermée, 0,35 mi-ouverte, 1 grande)
  const head = (key, x, y, r, o = 1) => { const sp = SPT[key], pe = tk(sp.pe); let p = "";
    if (sp.k === "tulip") { const R = r * 1.9, W = R * (.55 + .45 * o), f = R * .9 * o;
      return `<path d="M${x - W} ${y - R * .9 - f * .3} L${x - W * .45} ${y - R * .45} L${x} ${y - R * 1.1} L${x + W * .45} ${y - R * .45} L${x + W} ${y - R * .9 - f * .3} L${x + W} ${y} C${x + W} ${y + R * .7} ${x + W * .5} ${y + R} ${x} ${y + R} C${x - W * .5} ${y + R} ${x - W} ${y + R * .7} ${x - W} ${y}Z" fill="${pe}" stroke="${LN}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${x + W} ${y - R * .2} C${x + W} ${y + R * .7} ${x + W * .5} ${y + R} ${x} ${y + R} C${x + W * .4} ${y + R * .6} ${x + W * .55} ${y + R * .1} ${x + W * .5} ${y - R * .4}Z" fill="var(--ill-shade)"/>`.replace(/(\d+\.\d{2})\d+/g, "$1"); }
    const n = sp.k === "sun" ? sp.n : sp.k === "cosmos" ? 8 : 5, rx = sp.k === "sun" ? r * .36 : sp.k === "cosmos" ? r * .72 : r * .95;
    const ry = sp.k === "sun" ? r * (.35 + .65 * o) : r * (.45 + .75 * o), d = sp.k === "sun" ? r + ry * .85 : r * .55 + ry * .85;
    for (let k = 0; k < n; k++) p += `<ellipse cx="${x}" cy="${(y - d).toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${pe}" stroke="${LN}" stroke-width="3.5" transform="rotate(${(k * 360 / n + 90 / n).toFixed(1)} ${x} ${y})"/>`;
    const rc = sp.k === "sun" ? r : r * .8;
    return p + `<circle cx="${x}" cy="${y}" r="${+rc.toFixed(1)}" fill="${tk(sp.ct)}" stroke="${LN}" stroke-width="3.5"/><path d="M${+(x + rc * .1).toFixed(1)} ${+(y + rc).toFixed(1)} A${+rc.toFixed(1)} ${+rc.toFixed(1)} 0 0 0 ${+(x + rc).toFixed(1)} ${+(y + rc * .1).toFixed(1)} A${+(rc * 1.15).toFixed(2)} ${+(rc * 1.15).toFixed(2)} 0 0 1 ${+(x + rc * .1).toFixed(1)} ${+(y + rc).toFixed(1)}Z" fill="var(--ill-shade)"/>`; };
  // Bouton-lanterne : s taille ; tips = teinte des pointes de pétales (éclosion) ; lit = lueur dorée
  const lantern = (x, y, s, tips = null, lit = true) => { let g = lit ? `<circle cx="${x}" cy="${y}" r="${24 * s}" fill="${tk("gold")}" opacity=".2"/>` : "";
    for (let k = -2; k <= 2 && tips; k++) g += `<ellipse cx="${x + k * 6 * s}" cy="${y - 20 * s}" rx="${4.5 * s}" ry="${10 * s}" fill="${tk(tips)}" stroke="${LN}" stroke-width="3.5" transform="rotate(${k * 16} ${x} ${y})"/>`;
    g += `<path d="M${x} ${y - 22 * s} C${x + 14 * s} ${y - 14 * s} ${x + 18 * s} ${y - 2 * s} ${x + 16 * s} ${y + 8 * s} C${x + 14 * s} ${y + 18 * s} ${x + 8 * s} ${y + 22 * s} ${x} ${y + 22 * s} C${x - 8 * s} ${y + 22 * s} ${x - 14 * s} ${y + 18 * s} ${x - 16 * s} ${y + 8 * s} C${x - 18 * s} ${y - 2 * s} ${x - 14 * s} ${y - 14 * s} ${x} ${y - 22 * s}Z" fill="${tk("violet")}" stroke="${LN}" stroke-width="3.5" stroke-linejoin="round"/>`;
    return g + (lit ? glow(x, y + 3 * s, 6 * s) : ""); };
  // Bourgeon fermé (seconde fleur à l'étape 11) : calice --ill-leaf, pointe à la teinte de l'espèce
  const bud = (x, y, s, pe) => `<path d="M${x - 5 * s} ${y - 12 * s} C${x - 4 * s} ${y - 24 * s} ${x + 4 * s} ${y - 24 * s} ${x + 5 * s} ${y - 12 * s}Z" fill="${tk(pe)}" stroke="${LN}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${x} ${y + 16 * s} C${x - 14 * s} ${y + 14 * s} ${x - 16 * s} ${y} ${x - 9 * s} ${y - 14 * s} L${x - 3 * s} ${y - 6 * s} L${x} ${y - 16 * s} L${x + 3 * s} ${y - 6 * s} L${x + 9 * s} ${y - 14 * s} C${x + 16 * s} ${y} ${x + 14 * s} ${y + 14 * s} ${x} ${y + 16 * s}Z" fill="${tk("leaf")}" stroke="${LN}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${x + 9 * s} ${y - 10 * s} C${x + 15 * s} ${y + 2 * s} ${x + 12 * s} ${y + 13 * s} ${x} ${y + 16 * s} C${x + 8 * s} ${y + 8 * s} ${x + 10 * s} ${y} ${x + 9 * s} ${y - 10 * s}Z" fill="var(--ill-shade)"/>`;
  // Logo L2 dans le pot (silhouette de la mascotte, art.js) : graine à mi-taille posée sur la terre
  const K = .5, TX = 100 - 100 * K, TY = 147 - 202 * K, w = v => (v / K).toFixed(1);
  const g0 = inner => `<g transform="translate(${TX.toFixed(1)} ${TY.toFixed(1)}) scale(${K})">${inner}</g>`;
  const seedL = dy => `<g transform="translate(0 ${dy})"><path d="${seedPath}" fill="${tk("wood")}" stroke="${LN}" stroke-width="${w(SW)}"/><path d="M156 156 C154 184 130 202 100 202 C124 192 140 176 142 150 C142 132 136 118 128 110 C146 118 157 134 156 156Z" fill="var(--ill-shade)"/>${faceT(100, 152, 1, LN)}</g>`;
  const cotyl = dy => `<g transform="translate(0 ${dy})"><path d="M100 106 C84 102 68 90 66 74 C84 74 98 88 100 106Z" fill="${tk("leaf")}" stroke="${LN}" stroke-width="${w(SW * .8)}" stroke-linejoin="round"/><path d="M100 106 C112 92 128 86 142 90 C134 104 116 110 100 106Z" fill="${tk("leaf")}" stroke="${LN}" stroke-width="${w(SW * .8)}" stroke-linejoin="round"/><path d="M100 106 C112 92 128 86 142 90 C134 104 116 110 100 106Z" fill="var(--ill-shade)"/></g>`;
  const vineL = "M100 104 C98 80 104 62 120 52 C136 42 138 24 126 18 C116 14 108 24 116 30", hookL = "M100 104 C96 80 106 64 122 68";
  const glowL = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="${tk("gold")}" opacity=".22"/><circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="${tk("gold")}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="${tk("gold")}" stroke="${LN}" stroke-width="${w(3)}"/>`;
  const sparkL = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -8 Q1.6 -1.6 8 0 Q1.6 1.6 0 8 Q-1.6 1.6 -8 0 Q-1.6 -1.6 0 -8Z" fill="${tk("gold")}"/>`;
  const vineDraw = d => `<path d="${d}" stroke="${LN}" stroke-width="${w(10)}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${tk("leaf")}" stroke-width="${w(4)}" fill="none" stroke-linecap="round"/>`;
  const LOGO = g0(vineDraw(vineL) + cotyl(0) + glowL(138, 40, 7) + sparkL(162, 18, .7) + sparkL(106, 44, .5) + seedL(0));
  const base = sink => g0(cotyl(sink) + (sink < 90 ? seedL(sink) : ""));
  const after = (h, nl, sink) => vineA(h, true) + base(sink) + leaves(h, nl) + glow(116, 146 - h - 14, 3 + nl * .4);
  const HT = [0, 0, 0, 0, 0, 0, 0, 130, 134, 136, 138, 139, 140, 141];
  const late = (st, key, o) => { const h = HT[st], pe = SPT[key].pe; let g = vineA(h, false) + base(99) + leaves(h, 6); if (st >= 8) g += branch(h);
    const sx = 66, sy = 146 - h * .78, ty = 146 - h;
    if (st === 7) g += lantern(100, ty - 12, .75);
    if (st === 8) g += lantern(100, ty - 14, .85) + lantern(sx, sy - 8, .55);
    if (st === 9) g += lantern(100, ty - 20, 1.15) + lantern(sx, sy - 10, .75);
    if (st === 10) g += lantern(100, ty - 20, 1.2, pe, o.lit) + lantern(sx, sy - 10, .8, null, o.lit);
    if (st === 11) g += head(key, 100, ty - 16, 13, .35) + bud(sx, sy - 10, .8, pe);   // retouche du pilote (29/11) : la seconde fleur reste un bourgeon, elle s'ouvre à 12
    if (st === 12) g += head(key, 100, ty - 18, 15, .85) + head(key, sx, sy - 8, 7, .45);
    if (st === 13) g += head(key, 100, ty - 20, 17, 1) + head(key, sx, sy - 9, 9, 1) + (o.spark ? spark(152, ty - 34, .9) + spark(46, ty + 6, .6) : "");
    return g; };
  const draw = (st, key, o) => [soil + glow(122, 96, 3.5), soil + g0(seedL(0)) + zz(126, 108, 1.3) + zz(142, 92, .9), soil + g0(vineDraw(hookL) + seedL(0)), LOGO,
    after(106, 2, 44), after(116, 4, 99), after(124, 6, 99)][st] ?? late(st, key, o);
  const toks = s => new Set([...s.matchAll(/var\(--(ill-[a-z-]+)\)/g)].map(m => m[1]).filter(x => x !== "ill-shade").map(x => x === "ill-line-in" ? "ill-line" : x.replace(/-alt$/, "")));
  const has = (s, t) => s.includes(`var(--${t})`);
  const darkRule = (s, force) => (force || has(s, "ill-violet") || has(s, "ill-violet-soft")) && (has(s, "ill-gold") || has(s, "ill-gold-soft")) ? s.replace(/var\(--ill-violet\)/g, "var(--ill-violet-alt)").replace(/var\(--ill-violet-soft\)/g, "var(--ill-violet-soft-alt)") : s;
  const POT = "__POT__";
  const cache = {};
  const plant = (st, key) => { const id = jardinKey(st, key); if (cache[id]) return cache[id];
    let s = draw(st, key, { lit: true, spark: true });
    if (toks(s).size > 4) s = draw(st, key, { lit: false, spark: true });
    if (toks(s).size > 4) s = draw(st, key, { lit: false, spark: false });
    return (cache[id] = darkRule(s + pot(POT), st === 10)); };   // étape 10 : la lanterne garde en sombre le violet des étapes 7 à 9 (-alt), même sans lueur
  function jardinKey(st, key = "tournesol") { st = Math.max(0, Math.min(13, st | 0)); return st < 10 ? `jardin.${st}` : `jardin.${st}.${SPT[key] ? key : "tournesol"}`; }
  function jardinArt(st, key = "tournesol", color = "var(--kid-1)") { st = Math.max(0, Math.min(13, st | 0)); key = SPT[key] ? key : "tournesol"; return plant(st, key).split(POT).join(color); }
  function jardinSVG(st, key, color, label) { return `<svg viewBox="0 -44 200 264" ${label ? `role="img" aria-label="${String(label).replace(/[<&"]/g, c => ({ "<": "&lt;", "&": "&amp;", '"': "&quot;" })[c])}"` : 'aria-hidden="true"'}>${jardinArt(st, key, color)}</svg>`; }
  const jardinStageForGrade = (grade) => grade === 0 ? 10 : 13;   // R08-05 : « Un joli bouton » reste en bouton qui s'ouvre
  return { jardinArt, jardinKey, jardinStageForGrade };
})();
const { jardinArt, jardinKey, jardinStageForGrade } = JARDIN;
const stageArt = (st, key = "tournesol", color = "var(--kid-1)", final = null) => jardinArt(final === 0 && st === 13 ? jardinStageForGrade(0) : st, key, color);
const stageSVG = (st, key, color, label, final) => `<svg viewBox="0 -44 200 264" role="img" aria-label="${esc(label || STAGE_NAME[Math.max(0, Math.min(13, st | 0))])}"><g class="sway">${stageArt(st, key, color, final)}</g></svg>`;
/* Compatibilité : petites illustrations des écrans d'accueil */
function plantSVG(level, color = "var(--kid-1)", label) { return stageSVG([0, 2, 5, 7, 12, 13][Math.max(0, Math.min(5, level | 0))], "tournesol", color, label || t("garden.plant")); }
const miniLogo = () => `<svg viewBox="0 -44 200 264" aria-hidden="true">${stageArt(13, "tournesol", "var(--kid-2)")}</svg>`;

/* Fleur plantée dans un parterre */
function bedFlower(x, y, f) {
  const gr = f.grade, h = [70, 95, 118, 140][gr], sc = [1, 1.15, 1.45, 1.75][gr], t = y - h;
  let g = `<path d="M${x} ${y} C ${x - 4} ${y - h * .4}, ${x + 4} ${y - h * .7}, ${x} ${t}" stroke="${GC.stem}" stroke-width="${gr ? 5 : 4}" fill="none" stroke-linecap="round"/>` + leafG(x, y - h * .3, 203, gr ? .95 : .75) + leafG(x, y - h * .45, -25, gr ? .95 : .75);
  g += gr === 0 ? `<g transform="translate(${x} ${t}) scale(.75) translate(${-x} ${-t})">${tipsG(f.species, x, t - 2, 1)}</g>` : headG(f.species, x, t - 4, 7 * sc);
  if (gr === 3) g += sparkG(x + 22, t - 28, .5);
  return g;
}
const SCENE = {
  printemps: { sky: "var(--sunken)", grass: "var(--ill-leaf)", grassD: "var(--ill-leaf)", border: "var(--border)",
    deco: () => { const fly = (x, y, c) => `<g transform="translate(${x} ${y})"><ellipse cx="-6" cy="-3" rx="7" ry="9" fill="${c}" transform="rotate(-25 -6 -3)"/><ellipse cx="6" cy="-3" rx="7" ry="9" fill="${c}" transform="rotate(25 6 -3)"/><ellipse cx="-5" cy="7" rx="4.5" ry="5" fill="${c}"/><ellipse cx="5" cy="7" rx="4.5" ry="5" fill="${c}"/><rect x="-1.5" y="-8" width="3" height="18" rx="1.5" fill="var(--ill-wood)"/></g>`; return fly(60, 40, "var(--ill-water)") + fly(470, 36, "var(--ill-pink)") + fly(552, 92, "var(--ill-gold)"); } },
  ete: { sky: "var(--sunken)", grass: "var(--ill-leaf)", grassD: "var(--ill-leaf)", border: "var(--border)",
    deco: () => `<circle cx="540" cy="58" r="28" fill="${GC.yel}"/>` + Array.from({ length: 10 }, (_, k) => `<rect x="538" y="8" width="4" height="13" rx="2" fill="${GC.yel}" transform="rotate(${k * 36} 540 58)"/>`).join("") + beeG(50, 40) + beeG(330, 34, .8) },
  automne: { sky: "var(--sunken)", grass: "var(--ill-leaf)", grassD: "var(--ill-leaf)", border: "var(--ill-wood)",
    deco: () => { const lf = (x, y, a, c) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 -12 C 9 -8 9 6 0 12 C -9 6 -9 -8 0 -12 Z" fill="${c}"/><path d="M0 -12 L0 12" stroke="var(--ill-wood)" stroke-width="1"/></g>`; return lf(60, 50, 30, "var(--ill-orange)") + lf(150, 90, -40, "var(--ill-warm)") + lf(470, 60, 60, "var(--ill-gold)") + lf(552, 110, -20, "var(--ill-orange)") + lf(360, 34, 15, "var(--ill-warm)") + `<g transform="translate(566 268)"><rect x="-4" y="-10" width="8" height="12" rx="3" fill="var(--ill-gold-soft)"/><path d="M-14 -8 Q0 -26 14 -8 Z" fill="var(--ill-warm)"/><circle cx="-5" cy="-14" r="2" fill="var(--sunken)"/><circle cx="5" cy="-12" r="1.6" fill="var(--sunken)"/></g>`; } },
  hiver: { sky: "var(--sunken)", grass: "var(--sunken)", grassD: "var(--sunken)", border: "var(--border)", snow: true,
    deco: () => { const fl = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--ill-water)" stroke-width="2.4" stroke-linecap="round"><path d="M0 -10 L0 10 M-8.7 -5 L8.7 5 M-8.7 5 L8.7 -5"/></g>`; return fl(60, 50, 1) + fl(160, 100, .7) + fl(460, 40, 1.1) + fl(550, 110, .8) + fl(330, 30, .7) + fl(250, 70, .6); } }
};
function parterreArt(season, flowers, growing) {
  const s = SCENE[season] || SCENE.ete; let g = `<rect width="600" height="330" fill="${s.sky}"/>${s.deco()}<rect y="190" width="600" height="140" fill="${s.grass}"/><rect y="190" width="600" height="6" fill="${s.grassD}"/><rect x="50" y="222" width="500" height="76" rx="38" fill="${GC.soil}"/>`;
  const list = flowers.slice(0, 8), n = Math.max(6, list.length + (growing ? 1 : 0)), step = 440 / Math.max(1, n - 1);
  const slots = list.map((f, i) => ({ f, i })).concat(growing ? [{ grow: true, i: list.length }] : []);
  const order = slots.slice().sort((a, b) => (a.i % 2) - (b.i % 2));
  order.forEach(o => { const x = 80 + o.i * step, y = o.i % 2 ? 286 : 262;
    if (o.grow) g += `<g transform="translate(${x} ${y - 8})"><ellipse rx="16" ry="6" fill="${GC.soilD}"/><path d="M0 -2 q-2 -14 6 -18" stroke="${GC.leaf}" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="7" cy="-19" rx="6" ry="3.5" fill="${GC.leaf}" transform="rotate(-30 7 -19)"/></g>`;
    else g += bedFlower(x, y, o.f); });
  for (let k = 0; k < 16; k++) { const x = 56 + k * 32.5; g += `<ellipse cx="${x}" cy="${k % 2 ? 300 : 298}" rx="15" ry="8" fill="${s.border}"/>`; if (s.snow) g += `<ellipse cx="${x}" cy="${k % 2 ? 294 : 292}" rx="12" ry="4.5" fill="var(--ill-paper)"/>`; }
  return g;
}
const parterreSVG = (season, flowers, growing, label) => `<svg viewBox="0 0 600 330" role="img" aria-label="${esc(label || t("garden.bed"))}">${parterreArt(season, flowers, growing)}</svg>`;
const YEAR_ORDER = ["automne", "hiver", "printemps", "ete"];
function gardenSVG(name, year, flowers, cur) {
  let g = `<rect width="1300" height="900" fill="var(--ill-leaf-soft)"/><rect width="1300" height="120" fill="var(--sunken)"/>`;
  for (let k = 0; k < 27; k++) { const x = 10 + k * 48; g += `<path d="M${x} 150 L${x} 108 L${x + 12} 96 L${x + 24} 108 L${x + 24} 150 Z" fill="var(--ill-gold-soft)" stroke="var(--ill-wood)" stroke-width="2"/>`; }
  g += `<rect y="118" width="1300" height="10" fill="var(--ill-wood)"/><rect y="138" width="1300" height="10" fill="var(--ill-wood)"/><rect x="610" y="150" width="80" height="750" fill="var(--ill-gold-soft)"/><rect y="505" width="1300" height="60" fill="var(--ill-gold-soft)"/>`;
  YEAR_ORDER.forEach((se, i) => { const x = i % 2 ? 710 : 20, y = i < 2 ? 165 : 580, fl = flowers.filter(f => f.season === se);
    g += `<g transform="translate(${x},${y}) scale(.95)"><clipPath id="gy${year}${i}"><rect width="600" height="330" rx="28"/></clipPath><g clip-path="url(#gy${year}${i})">${fl.length || (cur && cur.season === se) ? parterreArt(se, fl, cur && cur.season === se) : `<rect width="600" height="330" fill="var(--ill-leaf-soft)"/><text x="300" y="175" text-anchor="middle" font-family="sans-serif" font-size="30" fill="var(--ill-leaf)">${esc(t("garden.bedOf", { season: SEASON_NAME[se] }))}</text>`}</g></g>`; });
  g += `<g transform="translate(650 42)"><rect x="-290" y="-30" width="580" height="64" rx="14" fill="var(--ill-wood)"/><rect x="-282" y="-23" width="564" height="50" rx="10" fill="var(--ill-wood)"/><text x="0" y="12" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="bold" fill="var(--sunken)">${esc(t("garden.gardenOfYear", { name, year }))}</text></g>`;
  return `<svg viewBox="0 0 1300 900" role="img" aria-label="${esc(t("garden.gardenYear", { year }))}">${g}</svg>`;
}
/* Quinzaine en cours */
function gardenNow(gd) {
  if (!gd) return null;
  const t = gd.today, days = gd.days || [], good = days.filter(d => d.good).length;
  const dayIdx = Math.round((parseISO(t) - parseISO(gd.period_start)) / 864e5) + 1;
  const pausedToday = (gd.pauses || []).some(p => p.start_day <= t && p.end_day >= t);
  const prior = (gd.flowers || []).filter(f => f.season === seasonOfISO(gd.period_end) && f.garden_year === gardenYearOfISO(gd.period_end)).length;
  const list = SEASON_SP[seasonOfISO(gd.period_end)], species = list[prior % list.length];
  const len = gd.period_len || 14;
  // Croissance adaptée à la durée : une première fleur plus courte pousse plus vite
  return { good, dayIdx, len, stage: Math.min(12, Math.floor(good * 14 / len)), species, pausedToday, end: gd.period_end, days, waiting: dayIdx < 1, start: gd.period_start };
}
function seasonOfISO(s) { const md = s.slice(5, 7) + s.slice(8, 10); return md >= "0320" && md < "0621" ? "printemps" : md >= "0621" && md < "0923" ? "ete" : md >= "0923" && md < "1221" ? "automne" : "hiver"; }
function gardenYearOfISO(s) { const y = +s.slice(0, 4), md = s.slice(5, 7) + s.slice(8, 10); return md >= "0923" ? `${y}-${y + 1}` : `${y - 1}-${y}`; }
function dots14(gd) {
  const map = Object.fromEntries((gd.days || []).map(d => [d.day, d])); let h = "";
  for (let i = 0; i < (gd.period_len || 14); i++) { const day = addDays(gd.period_start, i), d = map[day];
    const cls = day > gd.today ? "future" : !d ? "future" : (d.paused || d.due === 0) ? "neutral" : d.good ? "good" : day === gd.today ? "today" : "miss";
    h += `<span class="d14 ${cls} ${day === gd.today ? "today" : ""}" title="${fmtDay(day)}"></span>`; }
  return `<div class="days14" aria-label="${t("garden.fortnightDays")}">${h}</div>`;
}
const fmtLong = s => parseISO(s).toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" });
