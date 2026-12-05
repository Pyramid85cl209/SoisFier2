/* EP-14 v35a : CSP sans violation (DT00-17), supabase-js servi par le site (DT00-06), compteur des incitations (R12-09), journal des erreurs (PI00-01). Sans navigateur visible, sans base. */
const T = require("./ep14_commun.js"); const { ok, fs, path, SITE, ROOT } = T;
const srv = T.serve(8110); T.setPort(8110);
const read = f => fs.readFileSync(path.join(SITE, f), "utf8");
(async () => {
  // 1. Fichiers : politique présente, rien d'en ligne, aucune ressource externe
  for (const f of ["app/index.html", "app/relecture/ar/index.html", "guide/index.html", "guide/en/index.html", "guide/ar/index.html", "vitrine/index.html", "vitrine/en/index.html", "vitrine/ar/index.html"]) {
    const h = read(f);
    ok(f + " : balise CSP (script et style limités au site, pas d'unsafe-inline)", /http-equiv="Content-Security-Policy"[^>]*script-src 'self'[^>]*style-src 'self'/.test(h) && !/unsafe-inline/.test(h));
    ok(f + " : ni style en ligne, ni script en ligne, ni gestionnaire d'événement", !/ style="/.test(h) && !/<style[ >]/.test(h) && !/<script>/.test(h) && !/ on[a-z]+="/.test(h));
    ok(f + " : anti-incrustation (feuille puis script, ADR-81) avant le reste, message sans JavaScript en tête de <body>, repère de provenance réduit", /name="referrer"[^>]*>\s*<link rel="stylesheet" href="[^"]*antiframe-2\.css">\s*<script src="[^"]*antiframe-2\.js"><\/script>/.test(h) && !/antiframe\.js/.test(h) && /<body[^>]*>\s*<noscript class="sf-nojs">/.test(h) && /name="referrer"/.test(h));
  }
  ok("app : connect-src limité au projet Supabase (adresse injectée au déploiement), rien d'autre", /connect-src 'self' __SUPABASE_URL__;/.test(read("app/index.html")));
  const sw = read("app/sw.js");
  ok("sw.js : supabase.min.js dans CORE, plus de jsDelivr", /"\.\/vendor\/supabase\.min\.js"/.test(sw) && !/jsdelivr/i.test(sw));
  const ext = [];
  for (const d of ["app", "guide", "vitrine"]) for (const f of fs.readdirSync(path.join(SITE, d), { recursive: true })) {
    if (!/\.(html|js|css)$/.test(f) || /vendor\//.test(f)) continue;
    const t = read(d + "/" + f); if (/cdn\.jsdelivr|fonts\.googleapis|fonts\.gstatic/.test(t)) ext.push(d + "/" + f);
  }
  ok("aucune ressource externe (jsDelivr, polices Google) dans app, guide, vitrine", ext.length === 0, ext.join(","));
  ok("vendor/supabase.min.js : bibliothèque 2.45.4 présente", read("app/vendor/supabase.min.js").length > 100000 && /2\.45\.4/.test(read("app/vendor/supabase.min.js")));
  // 2. Pages : aucune violation de la politique
  const viol = "window.__viol = []; document.addEventListener('securitypolicyviolation', e => window.__viol.push(e.violatedDirective + ' ' + e.blockedURI + ' ' + (e.sample || '')));";
  for (const [name, o] of [["parent fr", { kids: 2, seen: true, tab: "today" }], ["parent ar", { kids: 2, seen: true, locale: "ar", ls: { "sf:lang": '"ar"' }, tab: "today" }], ["gratuit", { kids: 1, seen: true, plan: "free", tab: "family" }]]) {
    const { page, ctx, errs } = await T.open({ ...o }); await page.waitForTimeout(300);
    await page.evaluate(viol);
    for (const tab of ["today", "routines", "rewards", "history", "family"]) { await page.evaluate(t => { S.tab = t; render(); }, tab); await page.waitForTimeout(150); }
    await page.evaluate(() => A.newChild && A.newChild()); await page.waitForTimeout(200);
    const v = await page.evaluate(() => window.__viol);
    ok(name + " : aucune violation de la politique sur tous les onglets et la fiche enfant", v.length === 0, v.join(" | "));
    ok(name + " : aucune erreur de script", errs.length === 0, errs.join(";"));
    await ctx.close();
  }
  // 3. Valeurs posées par l'objet de style : anneau, couleur d'enfant
  { const { page, ctx } = await T.open({ kids: 2, seen: true, tab: "today", routines: [{ child_id: "k1", title: "Lit", moment: "matin" }, { child_id: "k1", title: "Dents", moment: "matin" }], pend: [] });
    await page.evaluate(() => { S.children = S.children; render(); }); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const g = document.querySelector(".ring[data-p]"); const k = [...document.querySelectorAll(".kid")].map(e => getComputedStyle(e).getPropertyValue("--c").trim()); return { p: g && getComputedStyle(g).getPropertyValue("--p"), data: g && g.dataset.p, cols: k }; });
    ok("anneau : la valeur --p suit data-p, posée sans attribut style", r.p !== null && r.p.trim() === r.data, JSON.stringify(r));
    ok("couleur de chaque enfant par classe, deux enfants deux couleurs", r.cols.length === 2 && r.cols[0] !== r.cols[1] && r.cols.every(c => /var\(--kid|^#|rgb/.test(c) || c.length > 0), JSON.stringify(r.cols));
    await ctx.close(); }
  // 4. Compteur des incitations (R12-09)
  { const { page, ctx } = await T.open({ kids: 1, seen: true, plan: "free", tab: "family" });
    await page.evaluate(() => upsell("helpers")); await page.waitForTimeout(200);
    let c = await T.calls(page, "count_nudge");
    ok("incitation affichée : 1 appel count_nudge (type, action), sans identifiant", c.length === 1 && c[0].p_kind === "helpers" && c[0].p_action === "shown" && Object.keys(c[0]).length === 2, JSON.stringify(c));
    await page.evaluate(() => { const a = document.querySelector("dialog[open] a[data-act=nudgeTap]"); a.setAttribute("href", "#premium-test"); a.click(); }); await page.waitForTimeout(1500);
    c = await T.calls(page, "count_nudge");
    ok("toucher « Découvrir » : 1 appel supplémentaire (tapped)", c.length === 2 && c[1].p_action === "tapped" && c[1].p_kind === "helpers", JSON.stringify(c));
    await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, plan: "free", tab: "today", ls: { "sf:childToken": '"tok"' } }); await page.waitForTimeout(500);
    await page.evaluate(() => { S.screen = "child"; upsell("helpers"); }); await page.waitForTimeout(200);
    ok("côté enfant : jamais de compteur", (await T.calls(page, "count_nudge")).length === 0); await ctx.close(); }
  // 5. Journal des erreurs (PI00-01)
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "today" });
    await page.evaluate(() => { for (let i = 0; i < 8; i++) window.dispatchEvent(new ErrorEvent("error", { message: "Boom " + i, error: new Error("Boom " + i) })); }); await page.waitForTimeout(200);
    const c = await T.calls(page, "log_error");
    ok("erreur non rattrapée : envoyée avec message, pile, version, navigateur ; 5 au plus par ouverture", c.length === 5 && c[0].p_message === "Boom 0" && /Error/.test(c[0].p_stack) && Object.keys(c[0]).sort().join() === "p_agent,p_message,p_stack,p_version", c.length + " " + JSON.stringify(Object.keys(c[0] || {})));
    await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "today" });
    await page.evaluate(() => { window.dispatchEvent(new ErrorEvent("error", { message: "TypeError: Failed to fetch" })); }); await page.waitForTimeout(150);
    ok("erreur réseau : pas envoyée", (await T.calls(page, "log_error")).length === 0); await ctx.close(); }
  await T.closeAll(); srv.close(); console.log(T.fails ? T.fails + " cas en échec" : "Tout OK"); process.exit(T.fails ? 1 : 0);
})();
