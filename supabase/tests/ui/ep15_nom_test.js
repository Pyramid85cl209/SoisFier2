/* EP-15 (R13-09, F00-06, R14-07) : le nom suit la langue, « SoisFier » n'apparaît que dans l'annonce, l'annonce vient une fois par appareil déjà utilisé, côté adulte seulement. Sans navigateur visible, sans base. */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../../../app"), SHOTS = process.argv[2] || null;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/json" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(8104);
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
  await page.goto("http://localhost:8104/index.html" + (o.q || "")); await page.waitForTimeout(900);
  await page.evaluate(t => { S.tab = t; render(); }, o.tab || "today");
  return { page, ctx, errs };
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B50\u2705\u2713\u2715\u23F0-\u23FF]/u;

(async () => {
  browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const NAMES = { fr: "Graine de Calme", en: "Gentle Seed", ar: "بذرة الهدوء" };
  for (const lang of ["fr", "en", "ar"]) {
    const { page, ctx, errs } = await open({ locale: lang, kids: 1, seen: true, ls: { "sf:lang": JSON.stringify(lang) } });
    await page.waitForTimeout(500);
    const a = await page.evaluate(() => ({ open: !!document.querySelector("dialog[open]"), h: document.querySelector("dialog[open] h2")?.innerText, focus: document.activeElement?.id, text: document.querySelector("dialog[open] p")?.innerText, link: document.querySelector("dialog[open] a")?.getAttribute("href"), btn: document.querySelector("#rn-ok")?.innerText, title: document.title }));
    ok(lang + " annonce : fenêtre à la première ouverture d'un téléphone déjà utilisé, titre avec l'ancien et le nouveau nom, focus sur le titre", a.open && a.h.includes("SoisFier") && a.h.includes(NAMES[lang]) && a.focus === "sheet-title", JSON.stringify(a));
    ok(lang + " annonce : lien vers la section du guide #rename, bouton « Compris »", /#rename$/.test(a.link || "") && !!a.btn, JSON.stringify([a.link, a.btn]));
    ok(lang + " titre de la page = nom de la langue", a.title === NAMES[lang], a.title);
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    const seen = await page.evaluate(() => ({ open: !!document.querySelector("dialog[open]"), seen: localStorage.getItem("sf:renameSeen") }));
    ok(lang + " Échap ferme et enregistre le repère", !seen.open && seen.seen === "1", JSON.stringify(seen));
    await page.reload(); await page.waitForTimeout(500);
    ok(lang + " l'annonce ne revient pas", !(await page.evaluate(() => !!document.querySelector("dialog[open]"))));
    const vis = await page.evaluate(() => document.body.innerText);
    ok(lang + " « SoisFier » absent des textes affichés hors annonce", !/SoisFier/.test(vis), (vis.match(/.{20}SoisFier.{20}/) || [""])[0]);
    const brand = await page.evaluate(() => ({ img: document.querySelector(".brand img")?.getAttribute("src"), alt: document.querySelector(".brand img")?.getAttribute("alt") }));
    ok(lang + " en-tête : logo L2 décoratif", brand.img === "icons/app.svg" && brand.alt === "", JSON.stringify(brand));
    ok(lang + " aucune erreur de script", errs.length === 0, errs.join(";"));
    await ctx.close();
  }
  { // téléphone neuf : repère posé sans fenêtre
    const { page, ctx } = await open({ kids: 1, seen: true }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ open: !!document.querySelector("dialog[open]"), seen: localStorage.getItem("sf:renameSeen") }));
    ok("téléphone neuf : pas d'annonce, repère posé (CA4)", !r.open && r.seen === "1", JSON.stringify(r)); await ctx.close();
  }
  { // téléphone de l'enfant : jamais d'annonce
    const { page, ctx } = await open({ ls: { "sf:lang": '"fr"', "sf:childToken": '"tok"' } }); await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ open: !!document.querySelector("dialog[open]"), seen: localStorage.getItem("sf:renameSeen"), txt: document.body.innerText.includes("SoisFier") }));
    ok("téléphone de l'enfant : pas d'annonce, aucun « SoisFier » (CA3)", !r.open && !r.txt, JSON.stringify(r)); await ctx.close();
  }
  { // ?lang=qps : le nom est marqué comme texte traduit (R13-09 CA2)
    const { page, ctx } = await open({ q: "?lang=qps", kids: 1, seen: true }); await page.waitForTimeout(500);
    const r = await page.evaluate(() => document.querySelector(".brand span")?.innerText || "");
    ok("?lang=qps : le nom de l'en-tête est marqué", r.length > 0 && r !== "Graine de Calme", r); await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? fails + " cas en échec" : "Tout OK"); process.exit(fails ? 1 : 0);
})();
