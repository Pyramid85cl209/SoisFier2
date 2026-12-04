/* EP-16 v36 : erreurs sous le champ (ADR-72), code parent et clé « Mode enfant ici » à la déconnexion (ADR-73, tests 1 à 5 de l'Archi), cases de 24 px,
   liste « À valider » à 320 px, fenêtre vidée au changement de langue, aide du « Lieu », guide partie 7, child_id non lu. Sans navigateur visible, sans base.
   Usage : node ep16_finitions_test.js */
const T = require("./ep14_commun.js"); const { ok } = T;
const srv = T.serve(8116); T.setPort(8116);
const wait = (p, n = 250) => p.waitForTimeout(n);
const LANGS = [["fr", "", "fr-FR"], ["en", "?lang=en", "en-GB"], ["ar", "?lang=ar", "ar"]];
const seen = (page, id) => page.evaluate(i => { const e = document.querySelector("#" + i); return e ? { inv: e.getAttribute("aria-invalid"), d: e.getAttribute("aria-describedby"), msg: document.querySelector("#" + i + "-e")?.textContent.trim() || "", focus: document.activeElement.id, open: document.querySelector("#sheet").open, dis: e.disabled || false } : null; }, id);
const toastTxt = page => page.evaluate(() => document.querySelector("#toast").textContent);
const sheetOpen = page => page.evaluate(() => document.querySelector("#sheet").open);
const dict = async (lang) => JSON.parse(T.fs.readFileSync(T.ROOT + "/i18n/" + lang + ".json", "utf8"));
const get = (d, k) => k.split(".").reduce((o, x) => (o ? o[x] : undefined), d);
const KEYS = ["LS_PIN"];
(async () => {
  const D = { fr: await dict("fr"), en: await dict("en"), ar: await dict("ar") };

  // Statique : aucune bulle d'erreur de saisie côté adulte (ADR-72), child_id non lu (ADR-71), clés d'erreur existantes en fr, ar, en
  const src = f => T.fs.readFileSync(T.ROOT + "/js/" + f, "utf8");
  const inputKeys = ["routine.needName", "routine.needDay", "routine.needOne", "oneoff.needDate", "malus.needOne", "reward.badPrice", "reward.badDays", "reward.needOne", "pause.needChild", "pause.badDates", "pause.endTooEarly", "hol.pastDates", "push.needTime", "push.timeTooLate", "pin.need4", "pin.wrong", "pin.pwdWrong", "pin.wrongAnswer", "pin.pwdNeedNet", "week.max3", "device.pickNeed"];
  const all = ["actions-parent.js", "actions.js", "holidays.js", "actions-family.js", "forms.js"].map(src).join("\n");
  const bulles = inputKeys.filter(k => new RegExp(`toast\\(t\\("${k.replace(".", "\\.")}"[^)]*\\), true\\)`).test(all.replace(/A\.pushChild = [\s\S]*?\n};/, "")));
  ok("ADR-72 : plus de bulle d'erreur de saisie côté adulte (hors « Mes rappels » de l'enfant)", bulles.length === 0, bulles.join(","));
  ok("messages d'erreur présents en fr, ar, en", inputKeys.every(k => ["fr", "ar", "en"].every(l => typeof get(D[l], k) === "string")));
  const dq = src("data.js").match(/async function devicesQuery[\s\S]*?\n}\n/)[0];
  ok("ADR-71 : devicesQuery ne lit plus child_id de child_devices", !/select\("id,child_id/.test(dq) && !/\bd\.child_id\b/.test(dq) && !/\bd\.child_id\b/.test(src("parent.js") + src("actions-parent.js")));
  const sql = T.fs.readFileSync(T.SITE + "/supabase/migrations/20261204120000_ep16_offre_appareils.sql", "utf8");
  ok("migration d'ajout : ni drop ni delete de données (hors les delete existants de child_pair)", !/\bdrop\b/i.test(sql.replace(/--.*$/gm, "")) && !/delete\s+from\s+public\.(families|children|child_devices)\s*;?\s*$/im.test(sql));
  ok("v36 : CACHE incrémenté", /const CACHE = "soisfier-v36"/.test(T.fs.readFileSync(T.ROOT + "/sw.js", "utf8")));
  for (const [l, p] of [["fr", "index.html"], ["en", "en/index.html"], ["ar", "ar/index.html"]]) {
    const h = T.fs.readFileSync(T.SITE + "/guide/" + p, "utf8"), part7 = h.slice(h.indexOf('id="premium"'));
    const phrase = { fr: "Le Premium sera bientôt disponible.", en: "Premium will be available soon.", ar: "سنتيح بريميوم قريبًا." }[l];
    ok(`F14-01 CA10 ${l} : phrase « bientôt disponible », ancienne phrase retirée, aucun lien d'achat dans la phrase`, part7.includes(`<p>${phrase}</p>`) && !/toutes les familles profitent|every family enjoys|تستفيد جميع العائلات/.test(h) && !/<p>[^<]*<a /.test(part7.slice(part7.indexOf(phrase) - 5, part7.indexOf(phrase) + phrase.length + 10)));
  }

  // Tests 1 et 2 (Archi) : « Se déconnecter » et « Supprimer mon compte » effacent le code parent ; la langue reste
  const LS = { "sf:pin": '"1234"', "sf:pinH": '{"s":"a","h":"b","i":1}', "sf:pinGuard": '{"f":2,"until":0}', "sf:pwdGuard": '{"f":1,"until":0}', "sf:sameDevice": '{"k1":"tok-old"}', "sf:lang": '"en"' };
  const keys = page => page.evaluate(() => Object.keys(localStorage).filter(k => /^sf:(pin|pinH|pinGuard|pwdGuard|sameDevice|lang)$/.test(k)).sort());
  { const { page, ctx, errs } = await T.open({ kids: 1, seen: true, ls: LS }); const av = await keys(page);
    ok("test 0 : clés posées avant la sortie (l'ancienne clé « pin » est convertie en pinH au démarrage)", av.length === 5, av.join());
    await page.evaluate(() => A.logout()); await wait(page);
    ok("test 1 : après « Se déconnecter », ni pin, pinH, pinGuard, pwdGuard, sameDevice ; sf:lang gardée", JSON.stringify(await keys(page)) === '["sf:lang"]', (await keys(page)).join());
    ok("test 1 : aucune erreur de script", errs.length === 0, errs.join(";")); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, ls: LS, rpc: { delete_account: { ok: true } } });
    await page.evaluate(() => { openSheet('<input id="da-pw" value="x">'); }); await page.evaluate(() => A.confirmDeleteAccount()); await wait(page, 400);
    ok("test 2 : après « Supprimer mon compte », mêmes clés absentes ; sf:lang gardée", JSON.stringify(await keys(page)) === '["sf:lang"]', (await keys(page)).join()); await ctx.close(); }
  // Test 3 : fin de session imposée : code et clé gardés (F01-08 CA7)
  { const { page, ctx } = await T.open({ kids: 1, seen: true, ls: LS });
    await page.evaluate(() => window.__authcb("SIGNED_OUT", null)); await wait(page, 400);
    const k = await keys(page), scr = await page.evaluate(() => S.screen);
    ok("test 3 : fin de session imposée : écran de connexion, pin, pinH, pinGuard, pwdGuard, sameDevice et lang gardés", scr === "auth" && k.length === 5, scr + " " + k.join()); await ctx.close(); }
  // Tests 4 et 5 : Mode enfant ici
  const here = async (page) => { await page.evaluate(() => { window.__st = { n: 0 }; }); await page.evaluate(() => A.childHere({ dataset: { id: "k1" } })); await wait(page, 500); };
  { // 5 : sans déconnexion, la ligne est réutilisée (jeton envoyé)
    const { page, ctx } = await T.open({ kids: 1, seen: true, ls: { "sf:pinH": '{"s":"AAAAAAAAAAAAAAAAAAAAAA==","h":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","i":100000}', "sf:sameDevice": '{"k1":"tok-old"}' }, rpc: { child_state: { ok: 1 } } });
    await here(page); const c = await T.calls(page, "child_pair_here");
    ok("test 5 : sans déconnexion, child_pair_here reçoit la clé gardée (ligne réutilisée, F03-06 CA5)", c.length === 1 && c[0].p_token === "tok-old", JSON.stringify(c)); await ctx.close(); }
  { // 4 : après déconnexion et reconnexion : aucune clé envoyée (nouvelle ligne), « Créez un code parent » proposé
    const { page, ctx } = await T.open({ kids: 1, seen: true, ls: { "sf:pinH": '{"s":"a","h":"b","i":1}', "sf:sameDevice": '{"k1":"tok-old"}' }, rpc: { child_state: { ok: 1 } } });
    await page.evaluate(() => A.logout()); await wait(page);
    await page.evaluate(() => { S.session = window.__session; S.screen = "parent"; return loadParent().then(render); }); await wait(page, 400);
    await page.evaluate(() => { window.__p = A.childHere({ dataset: { id: "k1" } }); }); await wait(page, 400);
    const title = await page.evaluate(() => document.querySelector("#sheet-title")?.textContent);
    ok("test 4 : après déconnexion, « Mode enfant ici » demande de créer un code parent (F03-07 CA6)", title === D.fr.pin.createTitle, title);
    ok("test 4 : aucune clé « Mode enfant ici » ni code sur le téléphone", (await keys(page)).join() === "", (await keys(page)).join());
    await page.fill("#pin-in", "1234"); await page.click("#pin-ok"); await wait(page, 700);
    const c = await T.calls(page, "child_pair_here");
    ok("test 4 : child_pair_here sans jeton (nouvelle ligne, F03-06 CA9)", c.length === 1 && c[0].p_token === null, JSON.stringify(c)); await ctx.close(); }

  // Erreurs du code parent sous le champ (F03-07 CA2, F03-08 CA2, CA9), fr, ar, en
  const pinHash = '{"s":"AAAAAAAAAAAAAAAAAAAAAA==","h":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","i":100000}';
  for (const [l, q, loc] of LANGS) {
    const { page, ctx, errs } = await T.open({ kids: 1, seen: true, q, locale: loc, ls: { "sf:pinH": pinHash } });
    await page.evaluate(() => { window.__p = A.exitChild(); }); await wait(page, 400);
    await page.fill("#pin-in", "9999"); await page.click("#pin-ok"); await wait(page, 500);
    let r = await seen(page, "pin-in");
    ok(`F03-08 CA2 ${l} : « ${D[l].pin.wrong} » sous le champ, fenêtre ouverte, focus, aria-invalid, pas de bulle`, r && r.inv === "true" && r.msg === D[l].pin.wrong && r.open && r.focus === "pin-in" && /pin-in-e/.test(r.d) && (await toastTxt(page)) === "", JSON.stringify(r));
    for (let i = 0; i < 4; i++) { await page.fill("#pin-in", "9998"); await page.click("#pin-ok"); await wait(page, 350); }
    r = await seen(page, "pin-in");
    ok(`F03-08 CA9 ${l} : 5e essai faux : attente sous le champ, saisie bloquée, fenêtre ouverte`, r && r.open && r.dis && r.msg === D[l].pin.locked.replace("{n}", "1"), JSON.stringify(r));
    ok(`F03-08 CA9 ${l} : « Code oublié ? » reste possible pendant l'attente (CA16)`, await page.evaluate(() => !document.querySelector("#pin-forgot").disabled));
    // mot de passe faux (CA15) : sous le champ, fenêtre « mot de passe » ouverte
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: null, error: { message: "Invalid login credentials", status: 400 } }); });
    await page.click("#pin-forgot"); await wait(page, 400);
    await page.fill("#pw-in", "mauvais"); await page.click("#pw-ok"); await wait(page, 400);
    r = await seen(page, "pw-in");
    ok(`F03-08 CA15 ${l} : mot de passe faux sous le champ, fenêtre ouverte`, r && r.inv === "true" && r.msg === D[l].pin.pwdWrong && r.open && r.focus === "pw-in", JSON.stringify(r));
    await page.evaluate(() => { Object.defineProperty(navigator, "onLine", { value: false, configurable: true }); });
    await page.fill("#pw-in", "x"); await page.click("#pw-ok"); await wait(page, 300);
    r = await seen(page, "pw-in"); ok(`F03-08 CA15 ${l} : sans réseau, message sous le champ`, r && r.msg === D[l].pin.pwdNeedNet && r.open, JSON.stringify(r));
    ok(`F03-08 ${l} : aucune erreur de script`, errs.length === 0, errs.join(";")); await ctx.close(); }
  { // multiplication (CA3) et code à 4 chiffres (F03-07 CA2)
    const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { window.__p = A.exitChild(); }); await wait(page, 300);
    await page.fill("#m-in", "1"); await page.click("#m-ok"); await wait(page, 250);
    const r = await seen(page, "m-in");
    ok("F03-08 CA3 : multiplication fausse : message sous le champ, fenêtre ouverte", r && r.msg === D.fr.pin.wrongAnswer && r.open && r.inv === "true", JSON.stringify(r));
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { window.__q = A.setPin(); }); await wait(page, 300);
    await page.fill("#pin-in", "12a4"); await page.click("#pin-ok"); await wait(page, 300);
    const r2 = await seen(page, "pin-in");
    ok("F03-07 CA2 : « 12a4 » : message sous le champ, fenêtre ouverte, rien enregistré", r2 && r2.msg === D.fr.pin.need4 && r2.open && !(await page.evaluate(() => !!localStorage.getItem("sf:pinH"))), JSON.stringify(r2));
    await page.fill("#pin-in", "1234"); await page.click("#pin-ok"); await wait(page, 600);
    ok("F03-07 CA3 : 4 chiffres : enregistré, fenêtre fermée", !(await sheetOpen(page)) && await page.evaluate(() => !!localStorage.getItem("sf:pinH"))); await ctx.close(); }

  // Formulaires de l'adulte : message sous le champ ou la liste, fenêtre ouverte, focus ; fr, ar, en ; gratuit et Fondateur
  for (const [l, q, loc] of LANGS) for (const plan of ["founder", "free"]) {
    const { page, ctx, errs } = await T.open({ kids: 2, seen: true, q, locale: loc, plan, routines: [{ title: "R1", child_id: "k1" }] });
    const chk = async (nom, id, msg, focus) => { const r = await seen(page, id); ok(`${l}/${plan} ${nom}`, r && r.inv === "true" && r.msg === msg && r.open && (focus === undefined ? true : r.focus === focus) && (await toastTxt(page)) === "", JSON.stringify(r)); };
    // routine : jours vides (F04-03 CA9)
    await page.evaluate(() => A.newRoutine()); await page.fill("#f-title", "Nom"); await page.evaluate(() => { S.form.days = []; syncDays(); }); await page.evaluate(() => A.saveRoutine({ dataset: {} })); await wait(page);
    let r = await seen(page, "f-days"); ok(`${l}/${plan} F04-03 CA9 : jours vides : message sous les jours, groupe invalide, premier jour focalisé`, r && r.inv === "true" && r.msg === D[l].routine.needDay && r.open && await page.evaluate(() => document.activeElement.classList.contains("day")), JSON.stringify(r));
    await page.click(".day"); await wait(page, 100);
    ok(`${l}/${plan} F04-03 : le message s'efface au premier toucher`, (await seen(page, "f-days")).inv === null && !(await page.$("#f-days-e")));
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { }); await wait(page, 100);
    // récompense : prix et durée (F06-03 CA16), aide du Lieu (CA17)
    await page.evaluate(() => A.newReward()); await page.fill("#w-title", "Cadeau");
    const help = await page.evaluate(() => ({ t: document.querySelector("#w-place-h")?.textContent, d: document.querySelector("#w-place").getAttribute("aria-describedby") }));
    ok(`${l}/${plan} F06-03 CA17 : aide du Lieu visible et liée au champ`, help.t === D[l].field.noSensitive && /w-place-h/.test(help.d), JSON.stringify(help));
    await page.check("#w-fixed"); await page.fill("#w-cost", "0"); await page.evaluate(() => A.saveReward({ dataset: {} })); await wait(page); await chk("F06-03 CA16 : prix hors bornes sous le champ", "w-cost", D[l].reward.badPrice, "w-cost");
    await page.uncheck("#w-fixed"); await page.fill("#w-days", "0"); await page.evaluate(() => A.saveReward({ dataset: {} })); await wait(page); await chk("F06-03 CA16 : durée hors bornes sous le champ", "w-days", D[l].reward.badDays, "w-days");
    await page.evaluate(() => closeSheet()); await wait(page, 100);
    // référentiel (F06-02 CA9) et modèles (F04-02 CA13) : aucune case
    await page.evaluate(() => A.rewardTemplates()); await wait(page, 200);
    if (await page.$("#rw-list")) { await page.evaluate(() => A.addRewardTpl()); await wait(page); await chk("F06-02 CA9 : aucune case : message sous la liste", "rw-list", D[l].reward.needOne);
      ok(`${l}/${plan} F06-02 : le premier élément de la liste est focalisé`, await page.evaluate(() => document.activeElement.closest("#rw-list") !== null)); }
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { A.routineTemplates(); }); await wait(page, 200);
    await page.evaluate(() => A.addRoutineTpl()); await wait(page); await chk("F04-02 CA13 : aucune case : message sous la liste des modèles", "tpl-list", D[l].routine.needOne);
    await page.evaluate(() => closeSheet()); await wait(page, 100);
    // malus (F07-03 CA10)
    await page.evaluate(() => { S.penalties = []; A.penaltyCatalog ? A.penaltyCatalog() : 0; }); await wait(page, 200);
    if (await page.$("#np-title")) { await page.evaluate(() => A.savePenalties()); await wait(page); await chk("F07-03 CA10 : ni case ni motif : message sous le champ du motif", "np-title", D[l].malus.needOne, "np-title"); }
    await page.evaluate(() => closeSheet()); await wait(page, 100);
    // pause (F10-08 CA9)
    await page.evaluate(() => A.newPause()); await page.evaluate(() => document.querySelectorAll("#pz-kids input").forEach(i => i.checked = false)); await page.evaluate(() => A.savePause()); await wait(page);
    await chk("F10-08 CA9 : aucun enfant : message sous la liste", "pz-kids", D[l].pause.needChild);
    await page.click("#pz-kids input"); await page.fill("#pz-from", "2026-12-10"); await page.fill("#pz-to", "2026-12-05"); await page.evaluate(() => A.savePause()); await wait(page);
    await chk("F10-08 CA9 : dates à l'envers : message sous « Au »", "pz-to", D[l].pause.badDates, "pz-to");
    await page.evaluate(() => closeSheet()); await wait(page, 100);
    ok(`${l}/${plan} : aucune erreur de script`, errs.length === 0, errs.join(";")); await ctx.close(); }
  { // exceptionnelle (F04-05 CA11), vacances (F10-01 CA10), jours des vacances, heures des rappels (F11-01 CA9), week-end, Proche
    const { page, ctx, errs } = await T.open({ kids: 2, seen: true, routines: [{ title: "R1", child_id: "k1" }] });
    await page.evaluate(() => { S.oneoffChild = "k1"; A.oneoffFrom({ dataset: {} }); }); await page.fill("#x-title", ""); await page.evaluate(() => A.saveOneoff()); await wait(page);
    let r = await seen(page, "x-title"); ok("F04-05 CA11 : nom vide sous le champ", r && r.msg === D.fr.routine.needName && r.open && r.focus === "x-title", JSON.stringify(r));
    await page.fill("#x-title", "Valise"); await page.evaluate(() => { document.querySelector("#x-date").min = ""; document.querySelector("#x-date").value = "2020-01-01"; A.saveOneoff(); }); await wait(page);
    r = await seen(page, "x-date"); ok("F04-05 CA11 : date passée sous le champ", r && r.msg === D.fr.oneoff.needDate && r.open, JSON.stringify(r));
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { A.holNew(); }); await wait(page, 200);
    await page.fill("#h-name", "Été"); await page.fill("#h-from", "2026-12-20"); await page.fill("#h-to", "2026-12-10"); await page.evaluate(() => A.holCreate()); await wait(page);
    r = await seen(page, "h-to"); ok("F10-01 CA10 : dates à l'envers : sous « Au »", r && r.msg === D.fr.pause.badDates && r.open && r.focus === "h-to", JSON.stringify(r));
    await page.fill("#h-from", "2020-01-01"); await page.fill("#h-to", "2020-01-05"); await page.evaluate(() => A.holCreate()); await wait(page);
    r = await seen(page, "h-to"); ok("F10-01 CA10 : vacances déjà terminées : sous « Au »", r && r.msg === D.fr.hol.pastDates, JSON.stringify(r));
    await page.evaluate(() => closeSheet()); await wait(page, 100);
    await page.evaluate(() => { S.tab = "family"; render(); document.querySelectorAll("details.fsec").forEach(d => d.open = true); }); await wait(page, 200);
    if (await page.$("#t1")) { await page.fill("#t1", ""); await page.fill("#t2", ""); await page.evaluate(() => A.pushParent()); await wait(page);
      r = await seen(page, "t1"); ok("F11-01 CA9 : deux heures vides : message sous les champs d'heure, focus", r && r.inv === "true" && r.msg === D.fr.push.needTime && r.focus === "t1", JSON.stringify(r)); }
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => A.editWeek({ dataset: {} })); await wait(page, 200);
    await page.evaluate(() => document.querySelectorAll(".wk-we").forEach((i, k) => i.checked = k < 4)); await page.evaluate(() => A.saveWeek()); await wait(page);
    r = await seen(page, "wk-we-list"); ok("R00-15 : 4 jours de week-end : message sous la liste", r && r.msg === D.fr.week.max3 && r.open && r.inv === "true", JSON.stringify(r));
    ok("v36 : aucune erreur de script (formulaires)", errs.length === 0, errs.join(";")); await ctx.close(); }
  { // Proche : exceptionnelle (droit du Proche) : même comportement
    const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { S.me = { ...S.me, role: "helper" }; S.oneoffChild = "k1"; A.oneoffFrom({ dataset: {} }); }); await page.fill("#x-title", ""); await page.evaluate(() => A.saveOneoff()); await wait(page);
    const r = await seen(page, "x-title"); ok("Proche : exceptionnelle sans nom : message sous le champ", r && r.msg === D.fr.routine.needName && r.open, JSON.stringify(r)); await ctx.close(); }

  // DT00-51 : cases de 24 px ; DT00-56 : fenêtre vidée au changement de langue ; DT05-09 : « À valider » à 320 px
  { const { page, ctx } = await T.open({ kids: 1, seen: true, routines: [{ title: "R1", child_id: "k1" }] });
    await page.evaluate(() => { A.newRoutine(); }); await wait(page, 150);
    const s1 = await page.evaluate(() => { const b = document.querySelector(".check input").getBoundingClientRect(); return [b.width, b.height]; });
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { A.routineTemplates(); }); await wait(page, 150);
    const s2 = await page.evaluate(() => { const b = document.querySelector(".tpl input").getBoundingClientRect(); return [b.width, b.height]; });
    ok("DT00-51 : cases « Bonus » et des listes de 24 × 24 px", s1.join() === "24,24" && s2.join() === "24,24", s1.join() + " / " + s2.join());
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { A.pickLang(); }); await wait(page, 150);
    await page.evaluate(() => A.setLang({ dataset: { v: "en" } })); await wait(page, 500);
    const vide = await page.evaluate(() => ({ open: document.querySelector("#sheet").open, n: document.querySelector("#sheet").childElementCount }));
    ok("DT00-56 : après changement de langue, la fenêtre fermée est vide", !vide.open && vide.n === 0, JSON.stringify(vide));
    await page.evaluate(() => A.pickLang()); await wait(page, 150);
    ok("DT00-56 : la fenêtre rouverte est dans la nouvelle langue", (await page.textContent("#sheet h2")) === D.en.lang.title); await ctx.close(); }
  for (const w of [320, 360]) for (const [l, q, loc] of [LANGS[0], LANGS[2]]) {
    const { page, ctx } = await T.open({ kids: 1, seen: true, w, q, locale: loc, routines: [{ title: "Ranger les jouets du salon et de la chambre avant le goûter", child_id: "k1" }] });
    await page.evaluate(() => { S.completions = [{ child_id: "k1", routine_id: "r0", day: todayISO(), stars: 1, source: "child", created_by: null }]; S.tab = "today"; S.viewAll = true; render(); }); await wait(page, 200);
    const m = await page.evaluate(() => { const b = document.querySelector(".vlist .grow b"); if (!b) return null; const lh = parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize) * 1.4; return { h: b.getBoundingClientRect().height, lh, w: b.getBoundingClientRect().width, len: b.textContent.length, scroll: document.documentElement.scrollWidth, vw: innerWidth }; });
    ok(`DT05-09 ${l} ${w} px : « À valider », nom de ${m && m.len} caractères sur ${m && Math.round(m.h / m.lh)} ligne(s) (colonne ${m && Math.round(m.w)} px), pas de défilement horizontal`, !!m && m.scroll <= m.vw, JSON.stringify(m));
    await ctx.close(); }
  // ?lang=qps : phrases nouvelles passent par le dictionnaire
  { const { page, ctx } = await T.open({ kids: 1, seen: true, q: "?lang=qps" }); await page.evaluate(() => A.newReward()); await wait(page, 150);
    const h = await page.textContent("#w-place-h"); ok("?lang=qps : aide du Lieu pseudo-localisée (aucun texte en dur)", h !== D.fr.field.noSensitive && h.length > 0, h);
    await page.evaluate(() => closeSheet()); await wait(page, 120); await page.evaluate(() => { window.__p = A.exitChild(); }); await wait(page, 200);
    await page.fill("#m-in", "1"); await page.click("#m-ok"); await wait(page, 200);
    const e = await page.textContent("#m-in-e"); ok("?lang=qps : message d'erreur pseudo-localisé", e.trim() !== D.fr.pin.wrongAnswer && e.trim().length > 3, e); await ctx.close(); }
  await T.closeAll(); srv.close();
  console.log(T.fails ? "ÉCHECS : " + T.fails : "Tout est bon"); process.exit(T.fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
