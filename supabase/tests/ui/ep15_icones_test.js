/* EP-15 (R00-11, R00-13, ADR-59) : aucun emoji affiché ; chaque dessin des listes existe ; valeur inconnue : dessin par défaut ; jetons {star} traités ; polices et jeu de dessins servis par le site. Sans navigateur visible, sans base. */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../../../app"), SHOTS = process.argv[2] || null;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/json" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(8102);
// Double : chaque requête retient ses filtres « eq » ; le résultat vient de window.__db[table] filtré ; family_members avec la jointure « families ».
const STUB = `const m = (x, f, v) => v && v.in ? v.in.includes(x[f]) : x[f] === v;
window.supabase = { createClient() {
  const sb = { auth: { getSession: async () => ({ data: { session: window.__session } }), onAuthStateChange() {}, signInWithPassword: async () => ({ data: {}, error: null }), updateUser: async () => ({}), signOut: async () => ({}) },
    rpc: async (n, a) => { try { const l = JSON.parse(sessionStorage.getItem("calls") || "[]"); l.push([n, a]); sessionStorage.setItem("calls", JSON.stringify(l)); } catch {} return window.__rpc(n, a); },
    from(table) { const eqs = []; let op = null, rows = null, wantRows = false, one = false; const c = new Proxy({}, { get(_, k) {
      if (k === "eq") return (f, v) => { eqs.push([f, v]); return c; };
      if (k === "in") return (f, vs) => { eqs.push([f, { in: vs }]); return c; };
      if (k === "insert") return r => { op = "insert"; rows = [].concat(r); return c; };
      if (k === "update") return r => { op = "update"; rows = r; return c; };
      if (k === "select") return () => { wantRows = true; return c; };
      if (k === "single") return () => { one = true; return c; };
      if (k === "then") return res => { const db = window.__db; db[table] = db[table] || [];
        const log = (o, r) => { const l = JSON.parse(sessionStorage.getItem("writes") || "[]"); l.push({ table, op: o, rows: r, eqs }); sessionStorage.setItem("writes", JSON.stringify(l)); };
        if (op === "insert") { log("insert", rows); const made = rows.map((r, i) => ({ id: table[0] + Date.now() + "-" + db[table].length + "-" + i, active: true, kind: "regular", created_at: new Date().toISOString(), ...r })); db[table].push(...made); return res({ data: wantRows ? (one ? made[0] : made) : null, error: null }); }
        if (op === "update") { log("update", rows); db[table].filter(x => eqs.every(([f, v]) => m(x, f, v))).forEach(x => Object.assign(x, rows)); return res({ data: null, error: null }); }
        const out = db[table].filter(x => eqs.every(([f, v]) => !(f in x) || m(x, f, v)));
        if (table === "family_members") return res({ data: out.map(m => ({ ...m, families: db.families.find(f => f.id === m.family_id) })), error: null });
        return res({ data: out, error: null }); };
      return () => c; } }); return c; } };
  return sb; } };`;
const U = "u1";
const FAM = (id, plan) => ({ id, name: "Famille " + id, created_by: "u1", plan, week_start: 1, weekend_days: [6, 7], timezone: "Europe/Paris", auto_validate: false });
const MEM = id => ({ family_id: id, user_id: U, display_name: "Parent Test", role: "parent", created_at: "2026-11-01T10:00:00Z" });
const NAMES = ["Enfant Un", "Enfant Deux", "Enfant Trois", "Enfant Quatre", "Enfant Cinq"], EMO = ["🐻", "🦊", "🐼", "🦁", "🐸"], COL = ["#2E9E5B", "#E8484F", "#3A6FD8", "#B8650B", "#8E44AD"];
const KIDS = NAMES.map((name, i) => ({ id: "k" + (i + 1), family_id: "fA", name, emoji: EMO[i], color: COL[i], position: i }));
let browser, fails = 0;
const ok = (n, c, extra = "") => { if (!c) fails++; console.log((c ? "OK  " : "KO  ") + n + (extra ? "  [" + extra + "]" : "")); };
const ss = (p, k) => p.evaluate(k => JSON.parse(sessionStorage.getItem(k) || "[]"), k);
const calls = async (p, n) => (await ss(p, "calls")).filter(c => c[0] === n).map(c => c[1]);
const writes = async (p, table) => (await ss(p, "writes")).filter(w => w.table === table && w.op === "insert");
async function open(o = {}) {
  const ctx = await browser.newContext({ locale: o.locale || "fr-FR", viewport: { width: o.w || 390, height: 844 }, colorScheme: o.dark ? "dark" : "light" });
  await ctx.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(ROOT + "/js/config.js", "utf8").replace("__SUPABASE_URL__", "https://x.test").replace("__SUPABASE_KEY__", "k") }));
  await ctx.route("**/supabase.min.js", r => r.fulfill({ contentType: "text/javascript", body: STUB }));
  await ctx.route("**/sw.js", r => r.abort());
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(([o, fam, mem, kids]) => {
    window.__session = { user: { id: "u1", email: "parent.test@example.invalid", user_metadata: { display_name: "Parent Test", ...(o.seen ? { intro_seen: true } : {}) } } };
    window.__db = { families: [fam], family_members: [mem], children: kids.slice(0, o.kids || 1), routines: (o.routines || []).map((r, i) => ({ id: "r" + i, family_id: "fA", active: true, kind: "regular", days: [1, 2, 3, 4, 5, 6, 7], stars: 1, moment: "matin", emoji: "⭐", ...r })), rewards: [], completions: (o.pend || []).map((c, i) => ({ family_id: "fA", day: new Date().toISOString().slice(0, 10), stars: 1, validated_at: null, created_by: null, source: "child", ...c })), devices: [], child_devices: [], child_device_children: [] };
    window.__rpc = async (n, a) => {
      if (n === "child_pair_here") return { data: { token: "tok-new", child_id: "k1", child_ids: ["k1"] }, error: null };
      return { data: null, error: null };
    };
    if (o.push) {
      const sub = { endpoint: "https://push.test/e1", toJSON() { return { endpoint: "https://push.test/e1", keys: { p256dh: "pk", auth: "ak" } }; } };
      const reg = { pushManager: { getSubscription: async () => sub } };
      Object.defineProperty(navigator, "serviceWorker", { value: { ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener() {}, register: async () => reg, controller: null }, configurable: true });
      Notification.requestPermission = async () => "granted";
    }
    if (!sessionStorage.getItem("seeded")) for (const k in (o.ls || {})) localStorage.setItem(k, o.ls[k]);
    sessionStorage.setItem("seeded", "1");
  }, [o, FAM("fA", o.plan || "founder"), MEM("fA"), KIDS]);
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
  await page.goto("http://localhost:8102/index.html" + (o.q || "")); await page.waitForTimeout(900);
  await page.evaluate(t => { S.tab = t; render(); }, o.tab || "today");
  return { page, ctx, errs };
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B50\u2705\u2713\u2715\u23F0-\u23FF]/u;
(async () => {
  browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  for (const lang of ["fr", "ar", "en"]) for (const dark of [false, true]) {
    const { page, ctx, errs } = await open({ q: "?lang=" + lang, locale: lang === "ar" ? "ar" : lang, dark, kids: 2, seen: true, plan: "founder", routines: [
      { child_id: "k1", title: "R1", emoji: "🪥", remind_at: "17:30", place: "bathroom" }, { child_id: "k1", title: "R2", emoji: "🛸", place: "Salon" }, { child_id: "k1", title: "R3", emoji: "🔤", moment: "soir" }], tab: "today" });
    const tag = lang + (dark ? " sombre" : " clair");
    const shown = async n => { const t = await page.evaluate(() => (document.querySelector("dialog[open]") || document.body).innerText); ok(tag + " " + n + " : aucun emoji affiché", !EMOJI.test(t), (t.match(EMOJI) || [""])[0]); };
    await shown("Aujourd'hui");
    for (const tab of ["routines", "rewards", "history", "family"]) { await page.evaluate(t => { S.tab = t; render(); }, tab); await shown(tab); }
    const fam = await page.evaluate(() => { S.tab = "family"; render(); return document.body.innerHTML; });
    ok(tag + " titres Famille : membres, réglages, compte avec leur dessin", ["ui.members", "ui.settings", "ui.account"].every(k => fam.includes('href="#' + k + '"')), "");
    const seven = await page.evaluate(() => ["ui.settings", "ui.account", "ui.members", "ui.tip", "ui.place", "ui.alert", "ui.print", "badge.bonus"].filter(k => !ICONS.has(k)));
    ok(tag + " les 7 dessins du lot 1 bis et badge.bonus existent", seven.length === 0, seven.join(","));
    await page.evaluate(() => { S.tab = "routines"; render(); A.newRoutine({ dataset: {} }); }); await page.waitForTimeout(150);
    const g = await page.evaluate(() => ({ btn: document.querySelectorAll(".emo-box .emo").length, named: [...document.querySelectorAll(".emo-box .emo")].every(b => (b.getAttribute("aria-label") || "").length > 1 && (b.getAttribute("aria-label") !== t("icon.generic") || /1f3a8/.test(b.innerHTML))), input: !!document.querySelector("input.emo-in"), hidden: document.querySelector("#f-emoji").type }));
    ok(tag + " grille des routines : 108 dessins nommés, aucun champ de saisie d'emoji", g.btn === 108 && g.named && !g.input && g.hidden === "hidden", JSON.stringify(g));
    await shown("formulaire de routine"); await page.evaluate(() => closeSheet());
    ok(tag + " aucune erreur de script", errs.length === 0, errs.join(";"));
    if (!dark) {
      const r = await page.evaluate(() => ({
        inconnu: iconId("routine", "🛸"), defR: iconId("routine", ""), defW: iconId("reward", "🛸"), defC: iconId("child", "x"), defP: iconId("penalty", "x"),
        panier: [iconId("reward", "🧺"), iconId("routine", "🧺")], lettres: (() => { const ar = I18N.lang === "ar"; return ic("1f524").includes(ar ? "#ar.1f524" : "#1f524"); })(),
        listes: [...EMO_R, ...EMO_W].flatMap(([, l]) => l).concat(EMO_K).filter(e => !ICONS.has(iconId("reward", e)) && !ICONS.has(cpId(e))).length,
        modeles: [...TPL_R, ...TPL_W, ...TPL_P, ...TPL_X].filter(x => !ICONS.has(iconId("routine", x.e)) && !ICONS.has(iconId("reward", x.e)) && !ICONS.has(cpId(x.e))).map(x => x.e),
        badges: buildBadges().filter(b => !ICONS.has(badgeIcon(b)) || badgeIcon(b) === "mk.star" && b.k !== "s25").map(b => b.k),
        kid: KID_IMGS.filter(k => !ICONS.has(k)), dessins: ICONS.size,
        star: tp("kid.stillNeed", { n: 3 }), starHtml: t("kid.stillNeed", { n: 3 }), qpsLeft: /\{(star|party|timer|check)\}/.test(t("kid.allDone")),
        place: [placeLabel("bathroom"), placeLabel("Salon")], couleur: [kidVar("#2E9E5B"), kidVar("#E8484F")] }));
      ok(tag + " R00-13 : valeur inconnue = dessin par défaut du type", r.inconnu === "2b50" && r.defR === "2b50" && r.defW === "1f381" && r.defC === "1f9d2" && r.defP === "1f494", JSON.stringify(r));
      ok(tag + " « 🧺 » : pique-nique (récompense), panier de linge (routine) ; lettres arabes en arabe seulement", r.panier[0] === "w.1f9fa" && r.panier[1] === "1f9fa" && r.lettres === true, JSON.stringify(r.panier));
      ok(tag + " 296 dessins ; listes, modèles, badges et images du code ont leur dessin", r.dessins === 296 && r.listes === 0 && r.modeles.length === 0 && r.badges.length === 0 && r.kid.length === 0, JSON.stringify([r.dessins, r.listes, r.modeles, r.badges, r.kid]));
      ok(tag + " jeton {star} : mot en texte seul, dessin et nom masqué en HTML ; aucun jeton restant", !/\{|⭐/.test(r.star) && /<svg/.test(r.starHtml) && /vh/.test(r.starHtml) && !r.qpsLeft, r.star + " | " + r.starHtml);
      ok(tag + " lieu : clé traduite, texte ancien tel quel ; couleur inconnue = kid-1", r.place[1] === "Salon" && r.place[0] !== "bathroom" && r.couleur[0] === "var(--kid-1)" && r.couleur[1] === "var(--kid-2)", JSON.stringify([r.place, r.couleur]));
    }
    await ctx.close();
  }
  // KO-1 (R00-11 CA1) : aucun « .emoji » ni « .e » collé à un texte hors icFor, iconId, iconField (fenêtres et annonces en texte seul)
  const bad = [];
  for (const f of fs.readdirSync(ROOT + "/js").filter(x => x.endsWith(".js"))) fs.readFileSync(ROOT + "/js/" + f, "utf8").split("\n").forEach((l, i) => {
    if (/icFor\(|iconId\(|iconField\(|emoPicker\(/.test(l)) l = l.replace(/\$\{emoPicker\([^}]*\}/g, ""); if (/icFor\(|iconId\(|iconField\(/.test(l)) return;
    l = l.replace(/value="\$\{esc\(\w+\.(emoji|e)\)\}"/g, "");   // champ caché de la grille : valeur, jamais affichée
    if (/\$\{[^}]*\b\w+\.(emoji|e)\b[^}]*\}|\+\s*\w+\.(emoji|e)\b(?!\w)|\b\w+\.(emoji|e)\s*\+/.test(l)) bad.push(f + ":" + (i + 1));
  });
  ok("aucun emoji (.emoji, .e) concaténé à un texte hors icFor, iconId, iconField", bad.length === 0, bad.join(" "));
  // KO-2 : le formulaire de l'enfant écrit toujours un des 6 codes
  { const { page, ctx } = await open({ kids: 1, seen: true, tab: "family" });
    const cc = await page.evaluate(() => { childForm({ id: "k1", name: "X", emoji: "🐻", color: "#2E9E5B" }); const a = S.form.color; closeSheet(); childForm({ name: "", emoji: "🧒", color: "#123456" }); const b = S.form.color; closeSheet(); return [a, b, COLORS.includes(a), COLORS.includes(b)]; });
    ok("couleur ancienne ou inconnue : S.form.color est un des 6 codes", cc[2] && cc[3] && cc[0] === "#2E8B57", JSON.stringify(cc)); await ctx.close(); }
  // KO-3 (DT05-08, R00-01 CA1) : cache parent d'une famille dans un autre fuseau : « aujourd'hui » suit ce fuseau (pas « Hier »)
  { const { page, ctx } = await open({ kids: 1, seen: true });
    const r = await page.evaluate(() => { const paris = todayISO(); const tz = ["Pacific/Kiritimati", "Pacific/Pago_Pago"].find(z => isoInTz(new Date()) !== new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
      WEEK.tz = "Europe/Paris"; S.day = S.lastToday = todayISO(); useParentCache({ uid: "u1", week: { start: 1, weekend: [6, 7], tz } });
      return { paris, tz, day: S.day, last: S.lastToday, now: todayISO(), lbl: fmtDay(S.day), y: t("day.yesterday") }; });
    ok("cache parent dans un autre fuseau : jour affiché = aujourd'hui de la famille, pas « Hier »", r.day === r.now && r.last === r.now && r.now !== r.paris && r.lbl !== r.y, JSON.stringify(r)); await ctx.close(); }
  // Polices et dessins servis par le site, aucun appel à Google (ST-04, C-09)
  const { page, ctx } = await open({ kids: 1, seen: true }); const reqs = [];
  page.on("request", q => reqs.push(q.url())); await page.reload(); await page.waitForTimeout(900);
  const f = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(x => x.status === "loaded").map(x => x.family + " " + x.weight); });
  ok("polices F1 chargées depuis le site", f.some(x => /Baloo 2/.test(x)) && f.some(x => /Atkinson/.test(x)), f.join(", "));
  ok("aucun appel à Google Fonts", !reqs.some(u => /google/.test(u)), reqs.filter(u => /google/.test(u)).join(" "));
  await ctx.close();
  await browser.close(); srv.close(); console.log(fails ? fails + " cas en échec" : "Tout OK"); process.exit(fails ? 1 : 0);
})();
