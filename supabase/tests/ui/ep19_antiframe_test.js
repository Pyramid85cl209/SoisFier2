// EP-19 v37.1 (ADR-81, R15-07, T00-45 étape 3, T13-27) : page masquée hors du premier niveau, message sans JavaScript, premier niveau affiché, application hors ligne après mise à jour.
// Sans navigateur visible, sans base. Cadres d'une autre origine (localhost / 127.0.0.1) et de même origine, simples, sandbox="allow-scripts" et sandbox vide.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, "../../..");
const SITE = fs.mkdtempSync(path.join(os.tmpdir(), "sfsite-"));
fs.cpSync(ROOT + "/app", SITE, { recursive: true }); fs.cpSync(ROOT + "/guide", SITE + "/guide", { recursive: true }); fs.cpSync(ROOT + "/vitrine", SITE + "/vitrine", { recursive: true });
for (const d of [SITE, SITE + "/relecture/ar", SITE + "/relecture/en"]) for (const f of fs.readdirSync(d)) if (/\.(html|js)$/.test(f)) fs.writeFileSync(d + "/" + f, fs.readFileSync(d + "/" + f, "utf8").replace(/__SUPABASE_URL__/g, "https://x.test").replace(/__SUPABASE_KEY__/g, "k"));   // injection du déploiement
fs.writeFileSync(SITE + "/__hote.html", "<!doctype html><title>hôte</title>");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/json", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(SITE, p);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); }); }).listen(8097);
let fails = 0; const ok = (n, c, x = "") => { if (!c) fails++; console.log((c ? "OK  " : "KO  ") + n + (x ? "  [" + x + "]" : "")); };
const PAGES = ["index.html", "relecture/ar/", "relecture/en/", "guide/", "guide/en/", "guide/ar/", "vitrine/", "vitrine/en/", "vitrine/ar/"];
const MSG = ["Cette page a besoin de JavaScript. Activez-le dans votre navigateur, puis rechargez la page.", "تحتاج هذه الصفحة إلى JavaScript. فعِّلوه في متصفحكم، ثم أعيدوا تحميل الصفحة.", "This page needs JavaScript. Turn it on in your browser, then reload the page."];
const HIDDEN = () => [...document.body.children].filter(e => !e.classList.contains("sf-nojs") && e.tagName !== "SCRIPT").every(e => getComputedStyle(e).display === "none");
(async () => {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  // 1. Premier niveau : affiché, sf-top, aucun refus de politique de sécurité, message sans JavaScript absent
  { const c = await b.newContext(); const p = await c.newPage(); const csp = []; p.on("console", m => /Content Security Policy/i.test(m.text()) && csp.push(m.text().slice(0, 100)));
    await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    for (const u of PAGES) { await p.goto("http://localhost:8097/" + u + (u.startsWith("relecture") ? "#c=ABCDEFGHJKLMNPQRSTUVWXYZ23" : "")); await p.waitForTimeout(300);
      const m = await p.evaluate(() => ({ top: document.documentElement.classList.contains("sf-top"), shown: [...document.body.children].some(e => e.tagName !== "SCRIPT" && e.tagName !== "NOSCRIPT" && getComputedStyle(e).display !== "none"), nojs: [...document.querySelectorAll(".sf-nojs")].some(e => e.getBoundingClientRect().height > 0) }));
      ok("premier niveau " + u + " : affichée, sf-top, pas de message sans JavaScript", m.top && m.shown && !m.nojs, JSON.stringify(m)); }
    ok("premier niveau : console sans refus de politique de sécurité", csp.length === 0, csp.join(" ; ")); await c.close(); }
  // 2. Cadres : rien d'affiché, Tab n'atteint rien, pas de sf-top, l'onglet reste sur l'hôte
  for (const [orig, host] of [["autre origine", "http://127.0.0.1:8097"], ["même origine", "http://localhost:8097"]]) for (const sb of ["", ' sandbox="allow-scripts"', ' sandbox=""']) {
    const c = await b.newContext(); const p = await c.newPage(); await p.route(/^https?:\/\/(?!(localhost|127\.0\.0\.1))/, r => r.abort());
    for (const u of PAGES) {
      await p.goto("http://localhost:8097/__hote.html");
      await p.evaluate(([h, s, u]) => { const f = document.createElement("iframe"); f.id = "f"; f.setAttribute("style", "width:360px;height:600px"); if (s !== null) f.setAttribute("sandbox", s); f.src = h + "/" + u; document.body.append(f); }, [host, sb === "" ? null : sb.replace(/ sandbox="|"/g, ""), u + (u.startsWith("relecture") ? "#c=ABCDEFGHJKLMNPQRSTUVWXYZ23" : "")]);
      await p.waitForTimeout(500);
      const fr = p.frames().find(f => f !== p.mainFrame());
      let top = null, hid = null, txt = "";
      try { top = await fr.evaluate(() => document.documentElement.classList.contains("sf-top")); hid = await fr.evaluate(HIDDEN); } catch (e) { top = "?"; }
      txt = (await fr.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
      await p.focus("#f"); for (let i = 0; i < 4; i++) await p.keyboard.press("Tab");
      const foc = await fr.evaluate(() => document.activeElement && document.activeElement.tagName).catch(() => "?");
      const sans = sb.includes('sandbox=""');
      ok(`cadre ${orig}${sb || " simple"} ${u} : ${sans ? "seul le message" : "rien d'affiché"}, Tab n'atteint rien, onglet resté sur l'hôte`,
        (sans ? txt.includes(MSG[0]) : txt === "") && (top === false || top === "?") && (hid === true || hid === null) && (foc === "BODY" || foc === "HTML" || foc === "?" || foc === null) && p.url().endsWith("/__hote.html"), JSON.stringify({ top, hid, txt: txt.slice(0, 40), foc }));
    }
    await c.close(); }
  // 3. Sans JavaScript : seul le message (trois lignes, langue de chacune, arabe de droite à gauche)
  { const c = await b.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } }); const p = await c.newPage();
    await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    for (const u of PAGES) { await p.goto("http://localhost:8097/" + u); const t = (await p.locator("body").innerText()).replace(/\s+/g, " ").trim();
      const l = await p.locator(".sf-nojs p").evaluateAll(es => es.map(e => [e.lang, e.dir, e.textContent]));
      ok("sans JavaScript " + u + " : seulement le message, 3 lignes (fr ltr, ar rtl, en ltr, A6)", t === MSG.join(" ") && l.length === 3 && l[0][0] === "fr" && l[1][0] === "ar" && l[1][1] === "rtl" && l[2][0] === "en" && l.every((x, i) => x[2] === MSG[i]) && l[0][1] === "ltr" && l[2][1] === "ltr", t.slice(0, 60));
      ok("sans JavaScript " + u + " : pas de débordement à 320 px", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth).catch(() => true)); }
    await p.keyboard.press("Tab"); await c.close(); }
  // 4. Application hors ligne après mise à jour : le service worker garde la feuille et le script
  { const c = await b.newContext(); const p = await c.newPage(); await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await p.goto("http://localhost:8097/index.html"); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500);
    const keys = await p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
    ok("pré-cache : antiframe-2.css et antiframe-2.js (application et guide), plus d'antiframe.js", ["/css/antiframe-2.css", "/js/antiframe-2.js", "/guide/antiframe-2.js", "/guide/antiframe-2.css"].every(u => keys.includes(u)) && !keys.some(k => /antiframe\.js/.test(k)), keys.filter(k => /antiframe/.test(k)).join(","));
    await c.setOffline(true); await p.goto("http://localhost:8097/index.html").catch(() => {}); await p.waitForTimeout(600);
    ok("application hors ligne : affichée, sf-top", await p.evaluate(() => document.documentElement.classList.contains("sf-top") && getComputedStyle(document.body.firstElementChild.nextElementSibling || document.body).display !== "none"));
    await p.goto("http://localhost:8097/guide/en/").catch(() => {}); await p.waitForTimeout(400);
    ok("guide hors ligne : affiché, sf-top", await p.evaluate(() => document.documentElement.classList.contains("sf-top")));
    await c.close(); }
  await b.close(); srv.close(); fs.rmSync(SITE, { recursive: true, force: true }); console.log(fails ? `ÉCHECS : ${fails}` : "TOUT OK"); process.exit(fails ? 1 : 0);
})();
