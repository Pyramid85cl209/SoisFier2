/* EP-14 v35b : quitter, supprimer la famille, supprimer le compte, copie réservée au Parent, session expirée, aides et erreurs sous les champs (R00-14, R00-15). Sans navigateur visible, sans base. */
const T = require("./ep14_commun.js"); const { ok, fs, path, ROOT } = T;
const srv = T.serve(8111); T.setPort(8111);
const wait = (p, n = 250) => p.waitForTimeout(n);
const members = (extra = []) => [{ family_id: "fA", user_id: "u2", display_name: "Autre Parent", relation: "Papa", role: "parent", created_at: "2026-01-01T10:00:00Z" }, ...extra];
const withMembers = async (page, list) => { await page.evaluate(l => { window.__db.family_members.push(...l); }, list); await page.evaluate(() => refreshParts(["m"]).then(render)); await wait(page); };
const setTab = async (page, t) => { await page.evaluate(t => { S.tab = t; render(); }, t); await wait(page, 150); };
const click = async (page, sel) => { await page.click(sel); await wait(page, 350); };
(async () => {
  // 1. Fichiers : mêmes clés dans les trois langues
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => v && typeof v === "object" && !Array.isArray(v) ? flat(v, p + k + ".") : [p + k]);
  const L = Object.fromEntries(["fr", "en", "ar"].map(l => [l, new Set(flat(JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", l + ".json"), "utf8"))))]));
  const miss = []; for (const l of ["en", "ar"]) for (const k of L.fr) if (/^(acct|field)\./.test(k) && !L[l].has(k)) miss.push(l + ":" + k);
  ok("clés acct.* et field.* de fr présentes en en et ar", miss.length === 0, miss.slice(0, 5).join(","));
  for (const k of ["acct.famBtn", "field.noSensitive", "member.newTag", "auth.sessionExpired", "srv.reauth_needed"]) ok("clé " + k + " dans les trois langues", L.fr.has(k) && L.en.has(k) && L.ar.has(k));

  // 2. Parent : section Compte et sauvegarde, pastille Nouveau, copie
  { const { page, ctx, errs } = await T.open({ kids: 1, seen: true, tab: "family" });
    await withMembers(page, members([{ family_id: "fA", user_id: "u3", display_name: "Nouvelle", role: "helper", created_at: new Date().toISOString() }]));
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    const r = await page.evaluate(() => ({ tags: [...document.querySelectorAll(".ptag.new")].map(e => ({ t: e.textContent, h: e.getAttribute("aria-hidden") })), vh: [...document.querySelectorAll(".krow .vh")].map(e => e.textContent),
      btns: ["leaveFamily", "deleteFamily", "deleteAccount", "exportData"].map(a => !!document.querySelector(`[data-act="${a}"]`)) }));
    ok("Nouveau : une seule pastille (le membre récent, pas moi ni l'ancien), cachée au lecteur d'écran, texte pour lui", r.tags.length === 1 && r.tags[0].t === "Nouveau" && r.tags[0].h === "true" && r.vh.length === 1 && r.vh[0] === "Nouveau membre", JSON.stringify(r));
    ok("Parent : quitter, supprimer la famille, supprimer le compte et copie présents", r.btns.every(Boolean), r.btns.join());
    // copie : appelle export_family
    await page.evaluate(() => { URL.createObjectURL = () => "blob:x"; });
    await click(page, '[data-act="exportData"]');
    ok("copie : export_family appelée avec la famille ouverte", (await T.calls(page, "export_family")).length === 1 && (await T.calls(page, "export_family"))[0].p_family === "fA");
    ok("aucune erreur de script", errs.length === 0, errs.join(";")); await ctx.close(); }

  // 3. Seul Parent : « Quitter » remplacé par l'explication ; Proche : ni copie ni suppression de la famille
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    const r = await page.evaluate(() => ({ leave: !!document.querySelector('[data-act="leaveFamily"]'), txt: document.querySelector("#app").textContent.includes("seul parent") }));
    ok("seul Parent : pas de bouton Quitter, explication affichée", !r.leave && r.txt, JSON.stringify(r));
    await page.evaluate(() => { S.me = { ...S.me, role: "helper" }; S.members = S.members.map(m => m.user_id === "u1" ? { ...m, role: "helper" } : m); render(); }); await wait(page);
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    const h = await page.evaluate(() => ["leaveFamily", "deleteFamily", "deleteAccount", "exportData"].map(a => !!document.querySelector(`[data-act="${a}"]`)));
    ok("Proche : Quitter et Supprimer mon compte oui ; Supprimer la famille et copie non", h[0] && !h[1] && h[2] && !h[3], h.join()); await ctx.close(); }

  // 4. Quitter
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await withMembers(page, members());
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    await click(page, '[data-act="leaveFamily"]');
    ok("quitter : fenêtre de confirmation", /Quitter/.test(await page.textContent("#sheet")));
    await page.click("#c-yes"); await wait(page, 900);
    ok("quitter : leave_family appelée, message gardé", (await T.calls(page, "leave_family")).length === 1);
    ok("quitter : « Vous avez quitté la famille. » après rechargement", /quitté la famille/.test(await page.textContent("#toast")), await page.textContent("#toast")); await ctx.close(); }

  // 5. Supprimer la famille : erreurs sous les champs, rien d'envoyé, puis succès
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    await click(page, '[data-act="deleteFamily"]');
    ok("supprimer : copie proposée, nom et mot de passe demandés", !!(await page.$('#sheet [data-act="exportData"]')) && !!(await page.$("#df-name")) && !!(await page.$("#df-pw")));
    await page.fill("#df-name", "Autre nom"); await page.fill("#df-pw", "x"); await click(page, '[data-act="confirmDeleteFamily"]');
    let r = await page.evaluate(() => ({ inv: document.querySelector("#df-name").getAttribute("aria-invalid"), e: document.querySelector("#df-name-e")?.textContent || "", d: document.querySelector("#df-name").getAttribute("aria-describedby") }));
    ok("nom faux : erreur sous le champ nom (bordure, message, aria)", r.inv === "true" && /pas le nom/.test(r.e) && r.d === "df-name-e", JSON.stringify(r));
    ok("nom faux : rien n'est envoyé", (await T.calls(page, "delete_family")).length === 0);
    await page.fill("#df-name", "Famille fA");
    ok("saisie : l'erreur disparaît", await page.evaluate(() => !document.querySelector("#df-name-e") && !document.querySelector("#df-name").hasAttribute("aria-invalid")));
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: {}, error: { message: "Invalid login credentials", status: 400 } }); });
    await click(page, '[data-act="confirmDeleteFamily"]');
    ok("mot de passe faux : erreur sous le champ mot de passe, rien d'envoyé", await page.evaluate(() => /incorrect/.test(document.querySelector("#df-pw-e")?.textContent || "")) && (await T.calls(page, "delete_family")).length === 0);
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: {}, error: null }); });
    await click(page, '[data-act="confirmDeleteFamily"]'); await wait(page, 700);
    const c = await T.calls(page, "delete_family");
    ok("succès : delete_family avec l'identifiant et le nom", c.length === 1 && c[0].p_family === "fA" && c[0].p_name === "Famille fA", JSON.stringify(c));
    ok("succès : « Famille supprimée. »", /Famille supprimée/.test(await page.textContent("#toast")), await page.textContent("#toast")); await ctx.close(); }

  // 6. Hors ligne : rien ne s'ouvre
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { S.offline = true; document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    await click(page, '[data-act="deleteFamily"]');
    ok("hors ligne : « Il faut une connexion internet. », pas de fenêtre", /connexion internet/.test(await page.textContent("#toast")) && !(await page.$("#df-name"))); await ctx.close(); }

  // 7. Supprimer le compte : refus (seul Parent), puis succès
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family" });
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    await click(page, '[data-act="deleteAccount"]');
    const t = await page.textContent("#sheet");
    ok("compte : seul Parent de la famille, refus avec son nom, sans mot de passe", /seul parent/.test(t) && /Famille fA/.test(t) && !(await page.$("#da-pw")), t.slice(0, 120));
    ok("compte : rien envoyé au serveur", (await T.calls(page, "delete_account")).length === 0);
    await page.click('#sheet [data-act="closeSheet"]'); await wait(page);
    await withMembers(page, members());
    await click(page, '[data-act="deleteAccount"]');
    ok("compte : avec un autre Parent, confirmation avec mot de passe", !!(await page.$("#da-pw")));
    await click(page, '[data-act="confirmDeleteAccount"]');
    ok("compte : mot de passe vide, erreur sous le champ", await page.evaluate(() => !!document.querySelector("#da-pw-e")) && (await T.calls(page, "delete_account")).length === 0);
    await page.fill("#da-pw", "x"); await click(page, '[data-act="confirmDeleteAccount"]'); await wait(page, 400);
    ok("compte : delete_account appelée, écran de connexion, « Compte supprimé. »", (await T.calls(page, "delete_account")).length === 1 && await page.evaluate(() => S.screen === "auth") && /Compte supprimé/.test(await page.textContent("#toast")));
    ok("compte : plus rien du compte sur le téléphone", await page.evaluate(() => !store.get("parentCache") && !store.get("lastEmail") && !Object.keys(localStorage).some(k => /^sf:(family|shown):/.test(k)))); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family", rpc: { delete_account: { ok: false, families: [{ id: "fA", name: "Famille fA" }] } } });
    await withMembers(page, members());
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    await click(page, '[data-act="deleteAccount"]'); await page.fill("#da-pw", "x"); await click(page, '[data-act="confirmDeleteAccount"]');
    ok("compte : refus du serveur (liste de familles) affiché, compte conservé", /seul parent/.test(await page.textContent("#sheet")) && await page.evaluate(() => S.screen === "parent")); await ctx.close(); }

  // 8. Session expirée
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "today" });
    await page.evaluate(() => window.__authcb("SIGNED_OUT", null)); await wait(page);
    const r = await page.evaluate(() => ({ s: S.screen, m: document.querySelector(".rp-warn")?.textContent || "", e: document.querySelector("#a-email")?.value }));
    ok("session expirée : écran de connexion, message, e-mail prérempli", r.s === "auth" && /reconnectez-vous/.test(r.m) && r.e === "parent.test@example.invalid", JSON.stringify(r));
    await page.evaluate(() => { S.screen = "parent"; S.session = { user: { id: "u1" } }; S.loggingOut = true; }); await page.evaluate(() => window.__authcb("SIGNED_OUT", null));
    ok("déconnexion demandée : pas de message d'expiration", await page.evaluate(() => S.screen === "parent")); await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "today", ls: { "sf:childToken": '"tok"' } });
    await page.evaluate(() => { S.screen = "child"; render(); }); await page.evaluate(() => window.__authcb("SIGNED_OUT", null)); await wait(page);
    ok("écran enfant : une session fermée ne le touche pas (A1)", await page.evaluate(() => S.screen === "child")); await ctx.close(); }

  // 9. Famille supprimée par un autre membre (DEC-09)
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "today" });
    await page.evaluate(() => { window.__db.families.push({ id: "fB", name: "Famille fB", created_by: "u9", plan: "free", week_start: 1, weekend_days: [6, 7], timezone: "Europe/Paris" }); window.__db.family_members.push({ family_id: "fB", user_id: "u1", display_name: "Parent Test", role: "parent", created_at: "2026-02-01T10:00:00Z" }); window.__db.family_members = window.__db.family_members.filter(m => m.family_id !== "fA"); });
    await page.evaluate(() => loadParent().catch(() => {})); await wait(page, 900);
    ok("famille inaccessible : « Cette famille n'est plus accessible. » puis une autre s'ouvre", /n.est plus accessible/.test(await page.textContent("#toast")) , await page.textContent("#toast")); await ctx.close(); }

  // 10. Aides et erreurs sous les champs (R00-14, R00-15)
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "routines" });
    await page.evaluate(() => A.newRoutine ? A.newRoutine() : null); await wait(page);
    const r = await page.evaluate(() => ({ h: document.querySelector("#f-title-h")?.textContent || "", d: document.querySelector("#f-title")?.getAttribute("aria-describedby"), inv: document.querySelector("#f-title")?.getAttribute("aria-invalid") }));
    ok("routine : phrase d'aide liée au champ, aucun état d'erreur au départ", /santé/.test(r.h) && r.d === "f-title-h" && r.inv === null, JSON.stringify(r));
    await page.click('[data-act="saveRoutine"]'); await wait(page);
    const e = await page.evaluate(() => ({ inv: document.querySelector("#f-title").getAttribute("aria-invalid"), d: document.querySelector("#f-title").getAttribute("aria-describedby"), t: document.querySelector("#f-title-e")?.textContent || "", f: document.activeElement.id }));
    ok("routine sans nom : erreur sous le champ, aide conservée, focus sur le champ", e.inv === "true" && e.d === "f-title-e f-title-h" && /nom/i.test(e.t) && e.f === "f-title", JSON.stringify(e));
    await ctx.close(); }
  { const { page, ctx } = await T.open({ kids: 1, seen: true });
    await page.evaluate(() => { store.del("lastEmail"); S.session = null; S.screen = "auth"; render(); });
    await page.click('[data-act="login"]'); await wait(page);
    ok("connexion vide : erreur sous l'e-mail", await page.evaluate(() => document.querySelector("#a-email").getAttribute("aria-invalid") === "true" && !!document.querySelector("#a-email-e")));
    await page.fill("#a-email", "a@example.invalid"); await page.click('[data-act="login"]'); await wait(page);
    ok("connexion sans mot de passe : erreur sous le mot de passe", await page.evaluate(() => document.querySelector("#a-pass").getAttribute("aria-invalid") === "true"));
    await ctx.close(); }

  // 11. qps : aucun texte brut dans les nouvelles fenêtres
  { const { page, ctx } = await T.open({ kids: 1, seen: true, tab: "family", q: "?lang=qps" });
    await withMembers(page, members());
    await page.evaluate(() => { document.querySelectorAll("details.fsec").forEach(d => d.open = true); });
    const bad = []; for (const a of ["deleteFamily", "deleteAccount"]) { await click(page, `[data-act="${a}"]`); const t = await page.textContent("#sheet"); if (/Supprimer la famille|Supprimer mon compte|Nom de la famille/.test(t)) bad.push(a); await page.evaluate(() => closeSheet()); await wait(page, 150); }
    const sec = await page.evaluate(() => document.querySelector("#app").textContent);
    ok("qps : section et fenêtres pseudo-traduites", bad.length === 0 && !/Quitter la famille|Supprimer mon compte/.test(sec), bad.join()); await ctx.close(); }

  await T.closeAll(); srv.close(); console.log(T.fails ? "\n" + T.fails + " échec(s)" : "\nTout est bon"); process.exit(T.fails ? 1 : 0);
})();
