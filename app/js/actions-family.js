"use strict";
/* SoisFier : Actions : mode enfant, rappels, famille et réglages */
// Mode enfant
A.cToggle = el => { const rid = el.dataset.id, day = todayISO(); const done = S.cs.completions.some(c => c.routine_id === rid && c.day === day); childToggle(rid, !done); };
// Code de l'enfant, depuis sa fiche (R03-11) : un code oublié se remplace, il n'est jamais réaffiché
A.kidCodeSet = async el => { const c = S.children.find(k => k.id === el.dataset.id); if (!c) return; await kidCodeSheet(c); };   // la fenêtre de la fiche reste ouverte : son contenu est remplacé
// Appareil commun (EP-01) : choisir son avatar, saisir son code, changer d'enfant sans code
A.kidPick = el => {
  const k = (kidsList() || []).find(x => x.id === el.dataset.id);
  if (k && !k.verifier) { toast(t("kidcode.notSet"), true); return; }   // aucun code choisi : le message au toucher de l'avatar, la grille ne s'ouvre pas (R03-11 CA11)
  S.kidPick = el.dataset.id; S.kidSeq = []; render(); };
A.kidBack = () => { S.kidPick = null; S.kidSeq = []; render(); };
A.kidSwitch = async () => { await flushQueue(); S.childNow = null; S.cs = null; S.kidPick = null; S.kidSeq = []; S.ctab = "today"; render(); scrollTo(0, 0); };
let kidBusy = false;
A.kidImg = async el => {
  const k = (kidsList() || []).find(x => x.id === S.kidPick); if (!k || kidBusy || kidGuardLeft(k.id)) return;
  S.kidSeq.push(+el.dataset.i);
  const d = $("#kc-dots"), live = $("#kc-live");
  if (d) d.innerHTML = kidDots(S.kidSeq.length);
  if (live) live.textContent = t("kidcode.progress", { n: S.kidSeq.length, total: KID_LEN });
  if (S.kidSeq.length < KID_LEN) return;
  const seq = S.kidSeq; S.kidSeq = []; kidBusy = true;
  try {
    if (!k.verifier) { toast(t("kidcode.notSet"), true); return renderKidCode(k); }   // aucun code choisi pour cet enfant : un Parent doit le choisir
    if (await kidCheck(seq, k.verifier)) {
      kidGuardReset(k.id); S.kidPick = null; S.childNow = k.id; S.ctab = "today";
      S.cs = store.get(ckey("childCache", k.id)); render(); await loadChild(k.id);
    } else {
      const w = kidGuardFail(k.id);
      if (navigator.vibrate) navigator.vibrate(200);   // en plus du message, jamais seule
      if (w) { clearToast(); renderKidCode(k); } else { toast(t("kidcode.wrong"), true); renderKidCode(k); }   // l'attente s'affiche dans l'écran du code, une seule fois
    }
  } finally { kidBusy = false; }
};
A.cRedeem = async el => {
  const w = S.cs.rewards.find(x => x.id === el.dataset.id);
  if (!await confirmSheet(w.title, t("kid.exchangeConfirm", { n: w.cost }), t("kid.yesChoose"))) return;
  await flushQueue();
  const { error } = await sb.rpc("child_redeem", { p_token: store.get("childToken"), p_child: S.cs.child.id, p_reward: w.id });
  if (error) { if (isNetErr(error)) return toast(t("kid.needInternet"), true); throw error; }
  celebrate(true); await loadChild();
  openSheet(`<h2>${t("kid.bravo")} ${icFor("reward", w.emoji)}</h2><p>${t("kid.showParents", { title: esc(w.title) })}</p><div class="sheet-actions"><button class="btn" data-act="closeSheet">${t("kid.super")}</button></div>`);
};
A.cTimer = el => {
  const r = S.cs.routines.find(x => x.id === el.dataset.id); const total = r.timer_minutes * 60; let left = total; let iv;
  const C = 2 * Math.PI * 92;
  openSheet(`<div class="timer"><h2>${icFor("routine", r.emoji)} ${esc(r.title)}</h2><p>${t("timer.go")}</p>
    <svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="92" fill="none" stroke="var(--line)" stroke-width="18"/>
    <circle id="tc" cx="110" cy="110" r="92" fill="none" stroke="var(--sun)" stroke-width="18" stroke-linecap="round" transform="rotate(-90 110 110)" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
    <div class="tleft" id="tl" role="timer">${Math.floor(left / 60)}:${pad(left % 60)}</div>
    <div class="sheet-actions mid"><button class="btn ghost" id="t-stop">${t("timer.stop")}</button><button class="btn" id="t-done">${t("timer.done")}</button></div></div>`);
  const stop = () => clearInterval(iv);
  iv = setInterval(() => {
    left--; const tl = $("#tl"), tc = $("#tc"); if (!tl) return stop();
    tl.textContent = `${Math.floor(Math.max(left, 0) / 60)}:${pad(Math.max(left, 0) % 60)}`;
    tc.setAttribute("stroke-dashoffset", (C * (1 - Math.max(left, 0) / total)).toFixed(1));
    if (left <= 0) { stop(); tl.textContent = t("timer.over"); $("#t-done").textContent = t("timer.doneAnyway"); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
  }, 1000);
  $("#t-stop").onclick = () => { stop(); closeSheet(); };
  $("#t-done").onclick = () => { stop(); closeSheet(); childToggle(r.id, true, left > 0 ? "timer" : "child"); if (left > 0) toast(tp("timer.success")); };
  dlg.addEventListener("close", stop, { once: true });
};
A.sound = el => store.set("sound", el.checked);

// Rappels
// Fenêtre « Mes rappels » de l'enfant (v28) ; ask : proposée une fois juste après la connexion du téléphone
A.cReminders = el => {
  if (store.get("childFromParent")) return;   // Mode enfant ici : pas de rappels (DT11-08)
  const ask = el && el.ask, pushOn = store.get("cpushOn", false), ct = store.get("cpushTimes", ["07:30", "18:00"]);
  openSheet(`<div id="rem-sheet"><h2>${ic("ui.bell")} ${t("kid.reminders")}</h2><p class="muted">${ask ? t("kid.remindersAsk") : t("kid.remindersHelp")}</p>
    <div class="f two"><label>${t("kid.remindMorning")}<input type="time" id="t1" max="23:45" value="${esc(ct[0] || "")}"></label><label>${t("kid.remindEvening")}<input type="time" id="t2" max="23:45" value="${esc(ct[1] || "")}"></label></div>
    ${ask ? "" : `<label class="check"><input type="checkbox" id="snd" data-act="sound" ${store.get("sound", true) ? "checked" : ""}> ${t("kid.sound")}</label>`}
    <div class="sheet-actions">${ask ? `<button class="btn ghost" data-act="closeSheet">${t("kid.later")}</button>` : pushOn ? `<button class="btn ghost" data-act="pushOff">${t("btn.disable")}</button>` : ""}<button class="btn" data-act="pushChild">${pushOn ? t("push.update") : t("push.enable")}</button></div></div>`);
};

A.pushParent = async () => {
  const times = readTimes(); if (!times.length) return fieldError($("#t1"), t("push.needTime"));
  if (tooLate(times)) return fieldError($$("#t1,#t2").find(i => i.value > LAST_TIME), t("push.timeTooLate"));
  const j = await getPushSub();
  const { error } = await sb.rpc("parent_push_subscribe", { p_family: S.family.id, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_times: times, p_locale: curLang(), p_tokens: hereTokens() }); if (error) throw error;   // jetons Mode enfant ici de ce téléphone (ADR-57)
  store.set("pushOn", true); store.set("pushTimes", times); store.set("pushFamily", S.family.id); store.del("hereSync"); render(); toast(t("push.enabled"));
};
A.pushChild = async () => {
  if (store.get("childFromParent")) return;   // Mode enfant ici : jamais d'abonnement qui remplacerait celui du parent (DT11-08)
  const times = readTimes(); if (!times.length) return toast(t("push.needTime"), true); if (tooLate(times)) return toast(t("push.timeTooLate"), true);
  const j = await getPushSub();
  const { error } = await sb.rpc("child_push_subscribe", { p_token: store.get("childToken"), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_times: times, p_locale: curLang() }); if (error) throw error;
  store.set("cpushOn", true); store.set("cpushTimes", times); render(); closeSheet(); toast(t("push.enabled"));
};
A.pushOff = async () => {
  const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
  if (sub) { await sb.rpc("push_unsubscribe", { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  store.set(S.screen === "child" ? "cpushOn" : "pushOn", false); render(); if ($("#rem-sheet")) A.cReminders(); toast(t("push.disabled"));
};

// Famille et réglages
A.invite = () => {
  if (!isPremium() && S.members.filter(m => m.role !== "helper").length >= 2) return upsell("adults");
  openSheet(`<h2>${t("family.invite")}</h2>${relationField(null, "inv", RELATIONS()[1])}
    <div class="f"><span>${t("member.rights")}</span><div class="seg" role="radiogroup"><button type="button" role="radio" aria-checked="true" class="on" data-act="seg" data-group="role" data-v="parent">${t("role.parent")}</button><button type="button" role="radio" aria-checked="false" data-act="seg" data-group="role" data-v="helper">${t("role.helper")}${ptag()}</button></div></div>
    <div class="sheet-actions"><button class="btn" data-act="makeInvite">${t("member.makeCode")}</button></div>`, S.form = { role: "parent" });
};
A.makeInvite = async () => {
  if ($("#inv-sel").value === "__autre" && !$("#inv-txt").value.trim()) return fieldError($("#inv-txt"), t("member.customNeed"));   // F02-02, R00-15 : aucun code créé
  const rel = readRelation("inv", true).relation, role = S.form.role || "parent";
  if (role === "helper" && needPremium("helpers")) return;
  const { data, error } = await sb.rpc("create_invite", { p_family: S.family.id, p_relation: rel, p_role: role }); if (error) throw error;
  openSheet(`<h2>${t("member.inviteWho", { who: esc(rel || t("member.aMemberLower")) })}</h2><div class="code">${esc(data)}</div><p>${t("member.inviteHelp", { who: esc(rel || t("member.thePerson")), role: lower(role === "helper" ? t("role.helper") : t("role.parent")) })}</p><p class="muted small">${t("member.inviteSees")}</p>
    <div class="sheet-actions">${navigator.share ? `<button class="btn ghost" data-act="shareInvite" data-code="${esc(data)}">${t("btn.share")}</button>` : ""}<button class="btn" data-act="closeSheet">${t("btn.done")}</button></div>`);
};
A.editMember = el => {
  const m = S.members.find(x => x.user_id === el.dataset.id), self = m.user_id === S.session?.user.id;
  S.form = { role: m.role };
  openSheet(`<h2>${esc(relLabel(m) || m.display_name || t("member.member"))}</h2>${relationField(m, "mem")}
    <label class="f">${t("member.username")}<input id="mem-name" maxlength="40" value="${esc(m.display_name || "")}" ${self ? "" : "readonly"}></label>
    ${isParent() && !self ? `<div class="f"><span>${t("member.rights")}</span><div class="seg" role="radiogroup">${[["parent", t("role.parent")], ["helper", t("role.helper")]].map(([k, l]) => `<button type="button" role="radio" aria-checked="${m.role === k}" class="${m.role === k ? "on" : ""}" data-act="seg" data-group="role" data-v="${k}">${l}</button>`).join("")}</div></div>` : ""}
    <div class="sheet-actions">${isParent() && !self ? `<button class="btn danger ghost" data-act="removeMember" data-id="${m.user_id}">${t("member.remove")}</button>` : ""}<button class="btn" data-act="saveMember" data-id="${m.user_id}">${t("btn.save")}</button></div>`);
};
A.saveMember = async el => {
  const id = el.dataset.id, self = id === S.session?.user.id, rel = readRelation("mem"), row = rel ? { relation: rel.relation } : {};
  if (isParent() && !self) {
    const cur = S.members.find(x => x.user_id === id);
    if (cur && S.form.role !== cur.role && !isPremium()) {   // EP-09 (DT02-03) : mêmes limites qu'à l'invitation
      if (S.form.role === "helper") return upsell("helpers");
      if (S.members.filter(x => x.role !== "helper").length >= 2) return upsell("adults");
    }
    row.role = S.form.role;
  }
  if (self) { const nm = ($("#mem-name")?.value || "").trim(), cur = S.members.find(x => x.user_id === id); if (nm && cur && nm !== (cur.display_name || "")) row.display_name = nm; }   // F02-04 CA11 : seulement sa propre fiche
  if (!Object.keys(row).length) return closeSheet();
  await mutate(() => sb.from("family_members").update(row).eq("family_id", S.family.id).eq("user_id", id));
  const loc = rel ? { ...row, relation_key: rel.relation_key } : row;   // clé recalculée par la base, reprise localement en attendant
  S.members = S.members.map(m => m.user_id === id ? { ...m, ...loc } : m); if (self) S.me = { ...S.me, ...loc };
  closeSheet(); saveParentCache(); render(); toast(t("member.saved"));
  refreshParts(["m"]).then(render).catch(() => {});
};
A.removeMember = async el => {
  const m = S.members.find(x => x.user_id === el.dataset.id);
  if (!await confirmSheet(t("member.removeTitle", { who: relLabel(m) || m.display_name || t("member.thisMember") }), t("member.removeText"), t("member.removeBtn"), true)) return;
  await mutate(() => sb.from("family_members").delete().eq("family_id", S.family.id).eq("user_id", m.user_id));
  S.members = S.members.filter(x => x.user_id !== m.user_id); saveParentCache(); render(); toast(t("member.removed"));
  refreshParts(["m"]).then(render).catch(() => {});
};
A.shareInvite = async el => { try { await navigator.share({ title: tp("app.name"), text: t("member.shareText", { code: el.dataset.code, url: location.origin + location.pathname }) }); } catch {} };
A.setPin = async () => {
  const p = await pinSheet(t("pin.title"), t("pin.chooseText"), { check: async v => pin4(v) });
  if (p === null) return;
  await pinSave(p); render(); toast(t("pin.saved"));
};
A.renameFamily = async () => {
  openSheet(`<h2>${t("account.rename")}</h2><label class="f">${t("form.name")}<input id="fam-name" maxlength="40" value="${esc(famName(S.family))}"></label><div class="sheet-actions"><button class="btn" data-act="saveFamilyName">${t("btn.save")}</button></div>`);
};
A.saveFamilyName = async () => {
  const name = $("#fam-name").value.trim(); if (!name) return fieldError($("#fam-name"), t("account.needName"));
  const { error } = await sb.from("families").update({ name }).eq("id", S.family.id); if (error) throw error;
  S.family.name = name; closeSheet(); render(); toast(t("account.nameSaved"));
};
A.editWeek = el => weekForm(el.dataset.mode || "family");
A.saveWeek = async () => {
  const w = { start: +$("#wk-start").value, weekend: $$(".wk-we:checked", dlg).map(i => +i.value).sort((a, b) => a - b), tz: $("#wk-tz").value };
  if (w.weekend.length > 3) return listError($("#wk-we-list"), t("week.max3"));
  if (S.form.wkMode === "onboard") { S.wk = w; closeSheet(); const o = $("#o-week"); if (o) o.textContent = weekSummary(w); return; }
  await mutate(() => sb.from("families").update({ week_start: w.start, weekend_days: w.weekend, timezone: w.tz }).eq("id", S.family.id));
  // Semaine appliquée tout de suite ; compteurs et jardins (recalculés par le serveur) suivent
  setWeek({ week_start: w.start, weekend_days: w.weekend, timezone: w.tz }); S.family.week = { ...WEEK };
  closeSheet(); saveParentCache(); render(); toast(t("week.saved"));
  refreshParts(["f", "s", "g"]).then(render).catch(() => {});
};
A.printPlan = () => {
  // DEC-48 : la fenêtre s'ouvre aussi pour un seul enfant (sans choix d'enfant), pour choisir d'imprimer ou non les récompenses
  openSheet(`<h2>${t("print.title")}</h2>${S.children.length === 1 ? `<ul class="tpl" hidden><li><input type="checkbox" value="${S.children[0].id}" checked></li></ul>` : `<ul class="tpl">${S.children.map(c => `<li><label><input type="checkbox" value="${c.id}" checked> ${icFor("child", c.emoji)} ${esc(c.name)}</label></li>`).join("")}</ul>`}
    <label class="check"><input type="checkbox" id="pr-gifts" checked> ${t("print.printRewards")}</label>
    <div class="sheet-actions"><button class="btn" data-act="doPrint">${t("btn.print")}</button></div>`);
};
A.doPrint = () => { const ids = $$(".tpl input:checked", dlg).map(i => i.value), g = $("#pr-gifts", dlg).checked; closeSheet(); if (ids.length) printPlanning(ids, g); };
// Copie complète de la famille (EP-14, F01-07, ADR-65) : construite par le serveur, réservée à un Parent, sans e-mail des autres membres
A.exportData = async () => {
  if (!navigator.onLine || S.offline) return toast(t("acct.needNet"), true);
  const { data, error } = await sb.rpc("export_family", { p_family: S.family.id }); if (error) throw error;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `soisfier-${todayISO()}.json`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(t("backup.done"));
};

/* ---------- Quitter, supprimer la famille, supprimer le compte (EP-14, F01-10 à F01-12, ADR-64) ---------- */
// Mot de passe redemandé (R00-15 : l'erreur s'affiche sous le champ) ; compteur propre, comme « Code oublié ? » (DEC-55)
const pwdField = id => `<label class="f">${t("acct.pwd")}<input id="${id}" type="password" autocomplete="current-password"></label>`;
async function reauth(inp) {
  const wait = guardLeft("pwdGuard"); if (wait) { fieldError(inp, t("pin.locked", { n: wait })); return false; }
  if (!inp.value) { fieldError(inp, t("auth.needPassword")); return false; }
  const { error } = await sb.auth.signInWithPassword({ email: S.session.user.email, password: inp.value });
  if (error) {
    if (isNetErr(error)) { toast(t("acct.needNet"), true); return false; }
    if (error.status === 429 || /rate limit|too many/i.test(error.message || "")) { toast(t("err.rateLimit"), true); return false; }
    const n = guardFail("pwdGuard"); fieldError(inp, n ? t("pin.locked", { n }) : t("acct.pwdBad")); return false;
  }
  guardReset("pwdGuard"); return true;
}
const needNet = () => !navigator.onLine || S.offline ? (toast(t("acct.needNet"), true), true) : false;
// La famille n'est plus à ouvrir : R01-07 (une autre s'ouvre, ou Bienvenue), avec un message gardé à travers le rechargement
function familyLeft(flash) {
  const fid = S.family.id; store.del(famKey(S.session.user.id)); store.del("parentCache"); store.del("shown:" + fid); store.set("flash", flash); location.reload();
}
A.leaveFamily = async () => {
  if (needNet()) return;
  if (!await confirmSheet(t("acct.leaveTitle", { name: famName(S.family) }), t("acct.leaveText"), t("acct.leaveOk"), true)) return;
  const { error } = await sb.rpc("leave_family", { p_family: S.family.id }); if (error) throw error;
  familyLeft("acct.leaveDone");
};
A.deleteFamily = () => {
  if (needNet()) return;
  openSheet(`<h2>${t("acct.famTitle", { name: `<bdi>${esc(famName(S.family))}</bdi>` })}</h2><p>${t("acct.famText")}</p>
    <div class="actions flush"><button class="btn ghost sm" data-act="exportData">${t("acct.copyFirst")}</button></div>
    <label class="f">${t("acct.famName")}<input id="df-name" name="confirm-family-name" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"></label>${pwdField("df-pw")}
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">${t("btn.cancel")}</button><button class="btn danger" data-act="confirmDeleteFamily">${t("acct.famOk")}</button></div>`);
};
A.confirmDeleteFamily = async () => {
  if (needNet()) return;
  const nm = $("#df-name"), typed = nm.value.trim();
  if (!typed || (typed !== famName(S.family) && typed !== S.family.name)) return fieldError(nm, t("acct.famNameBad"));
  if (!await reauth($("#df-pw"))) return;
  const { error } = await sb.rpc("delete_family", { p_family: S.family.id, p_name: S.family.name }); if (error) throw error;
  closeSheet(); familyLeft("acct.famDone");
};
// Le compte ne se supprime pas tant qu'il est le seul Parent d'une famille (R01-11) : la liste est donnée, avec la marche à suivre
function refuseAccount(fams) {
  openSheet(`<h2>${t("acct.accRefuseTitle")}</h2><p>${t("acct.accRefuse", { names: fams.map(f => `<bdi>${esc(f.name)}</bdi>`).join(t("sep")) })}</p>
    <div class="sheet-actions"><button class="btn" data-act="closeSheet">${t("btn.close")}</button></div>`);
}
A.deleteAccount = async () => {
  if (needNet()) return;
  const mine = S.families || [], ids = mine.filter(f => f.role !== "helper").map(f => f.id);
  if (ids.length) {   // contrôle avant de demander le mot de passe ; le serveur refuse aussi
    const { data, error } = await sb.from("family_members").select("family_id,user_id,role").in("family_id", ids); if (error) throw error;
    const sole = mine.filter(f => ids.includes(f.id) && !(data || []).some(m => m.family_id === f.id && m.role !== "helper" && m.user_id !== S.session.user.id));
    if (sole.length) return refuseAccount(sole);
  }
  openSheet(`<h2>${t("acct.accTitle")}</h2><p>${t("acct.accText")}</p>${pwdField("da-pw")}
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">${t("btn.cancel")}</button><button class="btn danger" data-act="confirmDeleteAccount">${t("acct.accOk")}</button></div>`);
};
A.confirmDeleteAccount = async () => {
  if (needNet()) return;
  if (!await reauth($("#da-pw"))) return;
  const { data, error } = await sb.rpc("delete_account"); if (error) throw error;
  if (data && data.ok === false) return refuseAccount(data.families || []);
  S.loggingOut = true; closeSheet();
  try { await sb.auth.signOut({ scope: "local" }); } catch {}
  S.loggingOut = false;
  forgetParentPin();
  ["parentCache", "pushOn", "pushFamily", "hereSync", "lastEmail", "sameDevice", "famOpen"].forEach(k => store.del(k));
  Object.keys(localStorage).filter(k => /^sf:(family|shown):/.test(k)).forEach(k => localStorage.removeItem(k));   // plus rien du compte sur ce téléphone (la langue reste à l'appareil)
  Object.assign(S, { session: null, family: null, families: [], children: [], routines: [], screen: "auth", tab: "today", wk: null, authMsg: null }); render(); toast(t("acct.accDone"));
};

/* ---------- Mes familles (EP-01, F01-09, ADR-54) : on change de famille depuis Famille seulement (DEC-06) ---------- */
A.switchFamily = async el => {
  const id = el.dataset.id; if (!id || id === S.family?.id) return;
  if (!navigator.onLine || S.offline) return toast(t("family.needNet"), true);   // DEC-16 : en ligne seulement
  if (PENDING > 0) return toast(t("family.busy"), true);   // une écriture est en cours : on attend
  openFamilyNow(id);
};
A.anotherFamily = () => { S.onboardBack = true; S.screen = "onboard"; render(); };   // Bienvenue avec « Retour »
A.backFromOnboard = () => { S.onboardBack = false; S.screen = "parent"; render(); };
