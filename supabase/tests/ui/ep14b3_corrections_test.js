/* EP-14 v35b3 : corrections après la campagne v35b2 (A4, A6, A7, A8, A11, A12). Sans navigateur visible, sans base. */
const T = require("./ep14_commun.js"); const { ok } = T;
const srv = T.serve(8112); T.setPort(8112);
const wait = (p, n = 300) => p.waitForTimeout(n);
const peek = { role: "helper", relation: "Mamie", relation_key: "grandma", family_name: "Famille <i>Test</i>" };
const toOnboard = async page => { await page.evaluate(() => { A.anotherFamily(); }); await wait(page, 200); };
const seen = (page, id) => page.evaluate(i => { const e = document.querySelector("#" + i); return e ? { inv: e.getAttribute("aria-invalid"), d: e.getAttribute("aria-describedby"), msg: document.querySelector("#" + i + "-e")?.textContent.trim() || "", focus: document.activeElement.id } : null; }, id);
const toast = page => page.evaluate(() => ({ cls: document.querySelector("#toast").className, txt: document.querySelector("#toast").textContent }));
(async () => {
  // A7 : erreurs du code sous le champ, focus, aucune bulle
  for (const [nom, o, attendu] of [["code faux", {}, "Code invalide ou expiré."], ["trop d'essais", { rpcErr: { peek_invite: "SF:code_locked:15" } }, "15"], ["déjà membre (Continuer)", { rpcErr: { peek_invite: "SF:already_member" } }, "Vous êtes déjà membre de cette famille."]]) {
    const { page, ctx, errs } = await T.open({ kids: 1, seen: true, ...o }); await toOnboard(page);
    await page.fill("#o-code", "ZZZZZ9"); await page.click('[data-act="joinFamily"]'); await wait(page);
    const r = await seen(page, "o-code"), t = await toast(page);
    ok("A7 " + nom + " : message sous le champ, aria-invalid, focus, pas de bulle", r.inv === "true" && r.msg.includes(attendu) && r.focus === "o-code" && /o-code-e/.test(r.d) && t.txt === "" && (await T.calls(page, "join_family")).length === 0, JSON.stringify([r, t]));
    ok("A7 " + nom + " : aucune erreur de script", errs.length === 0, errs.join(";")); await ctx.close(); }
  { const { page, ctx, errs } = await T.open({ kids: 1, seen: true, rpc: { peek_invite: peek }, rpcErr: { join_family: "SF:already_member" } }); await toOnboard(page);   // déjà membre signalé par join_family
    await page.fill("#o-code", "abc234"); await page.click('[data-act="joinFamily"]'); await wait(page); await page.click('[data-act="joinConfirm"]'); await wait(page);
    const r = await seen(page, "o-code"), t = await toast(page);
    ok("A7 déjà membre (Rejoindre) : message sous le champ, aria-invalid, focus, pas de bulle", r.inv === "true" && r.msg === "Vous êtes déjà membre de cette famille." && r.focus === "o-code" && t.txt === "", JSON.stringify([r, t]));
    ok("A7 déjà membre (Rejoindre) : aucune erreur de script", errs.length === 0, errs.join(";")); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true }); await toOnboard(page);
    await page.fill("#o-code", "AB"); await page.click('[data-act="joinFamily"]'); await wait(page);
    const r = await seen(page, "o-code"); ok("A7 code trop court : « Le code contient 6 caractères. » sous le champ", r.inv === "true" && r.msg === "Le code contient 6 caractères." && (await T.calls(page, "peek_invite")).length === 0, JSON.stringify(r)); await ctx.close(); }

  // Focus : après Échap ou « Annuler », retour sur le bouton d'ouverture, même si un rendu en arrière-plan l'a remplacé
  for (const act of ["leaveFamily", "deleteFamily", "deleteAccount"]) for (const how of ["Échap", "Annuler", "Annuler puis rendu", "Annuler au clavier"]) {
    const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { window.__db.family_members.push({ family_id: "fA", user_id: "u2", display_name: "Autre", relation: "Papa", role: "parent", created_at: "2026-01-01T10:00:00Z" }); return refreshParts(["m"]).then(render); }); await wait(page);
    await page.evaluate(() => document.querySelectorAll("details.fsec").forEach(d => d.open = true));
    await page.click(`[data-act="${act}"]`); await wait(page);
    await page.evaluate(() => render()); await wait(page, 150);   // rendu en arrière-plan : le bouton d'origine est remplacé
    const no = act === "leaveFamily" ? "#c-no" : '#sheet [data-act="closeSheet"]';
    if (how === "Échap") await page.keyboard.press("Escape");
    else if (how === "Annuler au clavier") { await page.focus(no); await page.keyboard.press("Enter"); }
    else { await page.click(no); if (how === "Annuler puis rendu") await page.evaluate(() => setTimeout(() => render(), 30)); }   // rendu juste après la fermeture (C-e)
    await wait(page, 400);
    ok("focus " + act + " / " + how + " : retour sur le bouton d'ouverture", await page.evaluate(a => document.activeElement.dataset.act === a, act)); await ctx.close(); }

  // A8 : « Continuer » lit le droit sans entrer ; « Annuler » garde le code ; « Rejoindre » appelle join_family
  for (const [lang, q, loc] of [["fr", "", "fr-FR"], ["en", "?lang=en", "en-GB"], ["ar", "?lang=ar", "ar"]]) {
    const { page, ctx, errs } = await T.open({ kids: 1, seen: true, q, locale: loc, rpc: { peek_invite: peek, join_family: "fB" } }); await toOnboard(page);
    await page.fill("#o-code", "abc234"); await page.fill("#o-dn", "Prenom");
    const btn = await page.textContent('[data-act="joinFamily"]');
    await page.click('[data-act="joinFamily"]'); await wait(page);
    const d = await page.evaluate(() => ({ open: document.querySelector("#sheet").open, html: document.querySelector("#sheet").innerHTML, txt: document.querySelector("#sheet").textContent, foc: document.activeElement.id, lab: document.querySelector("#sheet").getAttribute("aria-labelledby"), dir: !!document.querySelector("#sheet h2 bdi") }));
    ok("A8 " + lang + " : bouton « " + btn.trim() + " » ; fenêtre avec famille, lien, droit, ce que le droit permet", d.open && d.txt.includes("Famille <i>Test</i>") && !d.html.includes("<i>Test") && d.txt.includes(lang === "fr" ? "Mamie" : lang === "en" ? "Grandma" : "تيتة") && d.txt.includes(lang === "fr" ? "Proche" : lang === "en" ? "Helper" : "قريب") && d.dir, JSON.stringify(d.txt));
    ok("A8 " + lang + " : focus sur le titre, nommé par lui, aucune clé brute", d.foc === "sheet-title" && d.lab === "sheet-title" && !/onboard\.|role\./.test(d.txt), d.foc);
    ok("A8 " + lang + " : peek_invite appelée une fois, join_family pas encore", (await T.calls(page, "peek_invite")).length === 1 && (await T.calls(page, "join_family")).length === 0);
    await page.keyboard.press("Escape"); await wait(page, 300);
    const c = await page.evaluate(() => ({ open: document.querySelector("#sheet").open, foc: document.activeElement.id, v: document.querySelector("#o-code").value }));
    ok("A8 " + lang + " : Échap = Annuler, retour au champ du code, code gardé, rien consommé", !c.open && c.foc === "o-code" && c.v === "abc234" && (await T.calls(page, "join_family")).length === 0, JSON.stringify(c));
    await page.click('[data-act="joinFamily"]'); await wait(page); await page.click('[data-act="joinConfirm"]'); await wait(page, 500);
    const j = await T.calls(page, "join_family");
    ok("A8 " + lang + " : « Rejoindre » appelle join_family avec le code et le prénom", j.length === 1 && j[0].p_code === "abc234" && j[0].p_display_name === "Prenom", JSON.stringify(j));
    ok("A8 " + lang + " : aucune erreur de script", errs.length === 0, errs.join(";")); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, rpc: { peek_invite: { ...peek, role: "parent", relation: null, relation_key: null }, join_family: "fB" } }); await toOnboard(page);
    await page.fill("#o-code", "ABC234"); await page.click('[data-act="joinFamily"]'); await wait(page);
    const t = await page.textContent("#sheet"); ok("A8 Parent sans lien : pas de ligne « Lien », droit Parent et sa phrase", !/Lien avec/.test(t) && t.includes("Droit : Parent") && t.includes("Un parent gère tout"), t); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, q: "?lang=qps", rpc: { peek_invite: peek } }); await toOnboard(page);
    await page.fill("#o-code", "ABC234"); await page.click('[data-act="joinFamily"]'); await wait(page);
    const t = await page.textContent("#sheet"); ok("A8 qps : fenêtre pseudo-traduite", !/Rejoindre|Annuler|Droit :|Un proche coche/.test(t), t); await ctx.close(); }
  { // code devenu invalide entre les deux appels : erreur sous le champ, fenêtre fermée
    const { page, ctx } = await T.open({ kids: 1, seen: true, rpc: { peek_invite: peek } }); await toOnboard(page);
    await page.fill("#o-code", "ABC234"); await page.click('[data-act="joinFamily"]'); await wait(page); await page.click('[data-act="joinConfirm"]'); await wait(page, 400);
    const r = await seen(page, "o-code"), o = await page.evaluate(() => document.querySelector("#sheet").open);
    ok("A8 code devenu invalide à « Rejoindre » : « Code invalide ou expiré. » sous le champ, fenêtre fermée", !o && r.inv === "true" && r.msg.includes("Code invalide"), JSON.stringify(r)); await ctx.close(); }

  // A11 : connexion refusée
  { const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: {}, error: { message: "Invalid login credentials" } }); store.del("lastEmail"); S.session = null; S.screen = "auth"; render(); });
    await page.fill("#a-email", "x@example.invalid"); await page.fill("#a-pass", "mauvais1"); await page.click('[data-act="login"]'); await wait(page);
    const p = await seen(page, "a-pass"), e = await seen(page, "a-email"), t = await toast(page);
    ok("A11 : message sous le mot de passe, deux champs invalides, focus sur le mot de passe, pas de bulle", p.inv === "true" && p.msg === "E-mail ou mot de passe incorrect." && e.inv === "true" && e.d === "a-pass-e" && p.focus === "a-pass" && t.txt === "", JSON.stringify([p, e, t]));
    await page.fill("#a-email", "y@example.invalid");
    ok("A11 : modifier l'e-mail lève son marquage", (await seen(page, "a-email")).inv === null);
    await page.fill("#a-pass", "autre12");
    ok("A11 : modifier le mot de passe efface le message", (await seen(page, "a-pass")).msg === ""); await ctx.close(); }

  // A12 : message durable
  { const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { store.set("flash", "acct.famGone"); flashToast(); }); await wait(page, 3500);
    let t = await toast(page); ok("A12 : « Cette famille n'est plus accessible. » encore lisible après 3,5 s", /show/.test(t.cls) && t.txt === "Cette famille n'est plus accessible.", JSON.stringify(t));
    await page.mouse.click(5, 5); await wait(page, 200); t = await toast(page); ok("A12 : disparaît au premier geste", t.txt === "", JSON.stringify(t));
    await page.evaluate(() => { toast("Autre"); }); await wait(page, 3200); t = await toast(page); ok("A12 : les autres messages restent brefs (2,8 s)", t.txt === "", JSON.stringify(t)); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { toast("Durable", false, true); toast("Court"); }); await wait(page, 3300);
    const t = await toast(page); ok("A12 : un message court qui en remplace un durable ne reste pas", t.txt === "", JSON.stringify(t)); await ctx.close(); }

  // A4 : confirmation avant de supprimer un malus
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { S.penalties = [{ id: "p1", title: "Crier", stars: 1, emoji: "😠" }]; render(); document.querySelectorAll("details.fsec").forEach(d => d.open = true); }); await wait(page);
    const upd = async () => (await T.ss(page, "writes")).filter(w => w.table === "penalties" && w.op === "update");
    await page.click('[data-act="delPenalty"]'); await wait(page);
    let t = await page.textContent("#sheet"); ok("A4 : confirmation « Supprimer « Crier » ? », rien supprimé", t.includes("Supprimer « Crier » ?") && (await upd()).length === 0, t);
    await page.click("#c-no"); await wait(page); ok("A4 : Annuler ne supprime rien", (await upd()).length === 0);
    await page.click('[data-act="delPenalty"]'); await wait(page); await page.click("#c-yes"); await wait(page, 500);
    const u = await upd(); ok("A4 : confirmer désactive le malus", u.length === 1 && u[0].rows.active === false && u[0].eqs[0][1] === "p1", JSON.stringify(u)); await ctx.close(); }

  // A6 : invitation « Autre… » vide
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family", rpc: { create_invite: "ABC234" } });
    await page.evaluate(() => A.invite()); await wait(page); await page.selectOption("#inv-sel", "__autre"); await page.click('[data-act="makeInvite"]'); await wait(page);
    const r = await seen(page, "inv-txt"); ok("A6 : lien « Autre… » vide, erreur sous le champ, focus, aucun code créé", r.inv === "true" && r.msg === "Indiquez le lien." && r.focus === "inv-txt" && (await T.calls(page, "create_invite")).length === 0, JSON.stringify(r));
    await page.fill("#inv-txt", "Voisin"); await page.click('[data-act="makeInvite"]'); await wait(page);
    const c = await T.calls(page, "create_invite"); ok("A6 : avec un lien saisi, le code est créé", c.length === 1 && c[0].p_relation === "Voisin", JSON.stringify(c)); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family", locale: "ar", q: "?lang=ar", rpc: { create_invite: "ABC234" } });
    await page.evaluate(() => A.invite()); await wait(page); await page.selectOption("#inv-sel", "__autre"); await page.click('[data-act="makeInvite"]'); await wait(page);
    const r = await seen(page, "inv-txt"); ok("A6 ar : message sous le champ", r.msg === "اكتبوا الصلة." && r.inv === "true", JSON.stringify(r)); await ctx.close(); }

  srv.close(); await T.closeAll(); console.log(T.fails ? "ECHECS : " + T.fails : "Tout est bon"); process.exit(T.fails ? 1 : 0);
})();
