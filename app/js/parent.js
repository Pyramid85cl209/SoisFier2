"use strict";
/* SoisFier : Écrans du parent */
/* ---------- Parent ---------- */
const curChild = () => S.children.find(c => c.id === S.currentChild) || S.children[0];
function viewFor(c) {
  return computeView({ child: c, routines: S.routines, completions: S.completions.filter(x => x.child_id === c.id), stats: S.stats[c.id], badges: S.badges[c.id], garden: S.gardens[c.id], penalties: S.pevents.filter(e => e.child_id === c.id) });
}
// Rangée d'avatars commune aux quatre onglets (R00-10, DEC-12). « Tous » seulement sur Aujourd'hui ; un seul enfant : aucune rangée, sauf Routines (F04-01 CA1).
function shownSave() { if (S.family) store.set("shown:" + S.family.id, { all: S.viewAll, child: S.currentChild }); }
function shownLoad() {
  const o = S.family ? store.get("shown:" + S.family.id) : null;
  if (o && S.children.find(k => k.id === o.child)) S.currentChild = o.child;
  S.viewAll = !o || o.all !== false || !S.children.find(k => k.id === o.child);
}
function chips() {
  const n = S.children.length, today = S.tab === "today";
  if (n < 2 && S.tab !== "routines") return "";
  const all = today && n > 1;
  const on = c => all ? !S.viewAll && c.id === S.currentChild : c.id === curChild().id;
  return `<div class="chips wrap kidrow" role="tablist" aria-label="${t("kidrow.label")}">${all ? `<button role="tab" aria-selected="${S.viewAll}" class="chip kidchip all ${S.viewAll ? "on" : ""}" data-act="pickAll"><span aria-hidden="true">${ic("tab.family")}</span> ${t("kidrow.all")}</button>` : ""}${S.children.map(c => `<button role="tab" aria-selected="${on(c)}" class="chip kidchip kc${kidN(c.color)} ${on(c) ? "on" : ""}" data-act="pickChild" data-id="${c.id}"><span aria-hidden="true">${icFor("child", c.emoji)}</span> <bdi>${esc(c.name)}</bdi></button>`).join("")}</div>`;
}
// Enfants montrés sur Aujourd'hui : « Tous » ou le seul enfant choisi
const shownKids = () => S.viewAll || S.children.length < 2 ? S.children : S.children.filter(c => c.id === curChild().id);
function renderParent() {
  const tabs = [["today", t("tab.today"), ic("tab.today")], ["routines", t("tab.routines"), ic("tab.routines")], ["rewards", t("tab.rewards"), ic("tab.rewards")], ["history", t("tab.history"), ic("tab.history")], ["family", t("tab.family"), ic("tab.family")]].filter(x => isParent() || x[0] !== "routines");
  let body;
  if (!S.children.length && S.tab !== "family") body = `<section class="card center">${plantSVG(0)}<h1>${t("parent.startTitle")}</h1><p>${t("parent.startText")}</p><button class="btn" data-act="newChild">${t("child.add")}</button></section>`;
  else body = { today: pToday, routines: pRoutines, rewards: pRewards, history: pHistory, family: pFamily }[S.tab]();
  app.innerHTML = `<header class="top"><div class="brand">${miniLogo()}<span>${esc(S.family ? famName(S.family) : t("app.name"))}</span></div><div class="top-r">${S.offline ? `<span class="pill">${t("offline")}</span>` : ""}${langBtn()}<a class="help" href="${guideHref()}" aria-label="${t("help")}">?</a></div></header>
    <main class="wrap">${body}</main>
    <nav class="tabbar" aria-label="${t("nav")}">${tabs.map(([k, l, e]) => `<button data-act="tab" data-tab="${k}" class="${S.tab === k ? "on" : ""}" aria-label="${l}" aria-current="${S.tab === k ? "page" : "false"}"><span class="tb-ic" aria-hidden="true">${e}</span><span class="tb-l">${t("tab.short." + k)}</span></button>`).join("")}</nav>`;
}
function rowP(c, r, day, v) {
  const k = r.id + "|" + day, d = v.done.has(k), val = v.valid.has(k);
  const parts = [];
  if (isOneoff(r)) parts.push(ic("mk.star") + " " + oneoffNote(r));
  parts.push(momentLabel(r.moment));
  if (r.is_bonus) parts.push(t("routine.bonus"));
  if (d && !val) parts.push(t("routine.pending"));
  if (val) { const x = S.completions.find(y => y.routine_id === r.id && y.day === day); if (x) parts.push(ic("ui.check") + " " + esc(whoValidated(x))); }
  return `<li><button class="rt ${val ? "done" : d ? "pending" : ""}" data-act="pToggle" data-child="${c.id}" data-id="${r.id}" aria-pressed="${d}">
    <span class="rt-emo" aria-hidden="true">${icFor("routine", r.emoji)}</span>
    <span class="rt-txt"><b>${esc(r.title)}</b><small>${parts.join(t("sep"))}</small></span>
    <span class="rt-stars">+${starN(fmtNum(r.stars))}</span><span class="pot" aria-hidden="true">${val ? ic("ui.check") : d ? ic("st.wait") : ""}</span></button></li>`;
}
const pendingOf = () => { const ids = shownKids().map(c => c.id); return S.completions.filter(x => !x.validated_at && ids.includes(x.child_id)); };
function pendingBlock() {
  const pend = pendingOf().sort((a, b) => a.day < b.day ? -1 : 1);
  if (!pend.length) return "";
  return `<section class="validate"><div class="v-head"><h2>${t("validate.title")}</h2><button class="btn sm" data-act="validateAll">${t("validate.all", { n: pend.length })}</button></div>
    <ul class="vlist">${pend.map(x => {
      const found = S.routines.find(y => y.id === x.routine_id), r = found || { title: t("routine.deleted"), emoji: "⭐", stars: x.stars };
      const c = S.children.find(y => y.id === x.child_id) || { name: "" };
      const parts = [`<bdi>${esc(c.name)}</bdi>`, lower(fmtDay(x.day)), ...(found ? [momentLabel(found.moment)] : []), `+${starN(fmtNum(x.stars))}`];
      if (x.source === "timer") parts.push(t("validate.timer"));
      parts.push(t("validate.checkedBy", { who: `<bdi>${x.created_by ? esc(memberLabel(x.created_by)) : esc(c.name)}</bdi>` }));
      return `<li><span class="rt-emo" aria-hidden="true">${icFor("routine", r.emoji)}</span><span class="grow"><b dir="auto">${esc(r.title)}</b><small>${parts.join(t("sep"))}</small></span>
        <button class="vbtn no" data-act="refuseOne" data-id="${x.routine_id}" data-day="${x.day}" aria-label="${t("validate.refuse")}">${ic("ui.close")}</button>
        <button class="vbtn yes" data-act="validateOne" data-id="${x.routine_id}" data-day="${x.day}" aria-label="${t("btn.validate")}">${ic("ui.check")}</button></li>`;
    }).join("")}</ul>
    <p class="muted small">${S.autoValidate ? t("validate.autoOn") : t("validate.autoOff")}</p></section>`;
}
function pToday() {
  const day = S.day, td = todayISO();
  const nav = `<div class="daynav"><button data-act="dayPrev" aria-label="${t("day.prev")}" ${day <= addDays(td, -6) ? "disabled" : ""}>‹</button><h1>${fmtDay(day)}</h1><button data-act="dayNext" aria-label="${t("day.next")}" ${day >= td ? "disabled" : ""}>›</button></div>`;
  const tip = S.tip && day === td ? `<aside class="tip"><span aria-hidden="true">${ic("ui.tip")}</span><p>${esc(S.tip)}</p></aside>` : "";
  const blocks = shownKids().map(c => {
    const v = viewFor(c), due = dueOn(S.routinesAll || S.routines, c.id, day, S.completions);
    const main = due.filter(r => !r.is_bonus), bonus = due.filter(r => r.is_bonus), ring = ringOf(main, day, S.completions);   // compteur : DEC-32
    const nd = ring.filter(r => v.done.has(r.id + "|" + day)).length;
    const n = gardenNow(S.gardens[c.id]), pz = pauseOn(c.id, day), hp = periodOn(c.id, day);
    // Jour en pause : ⏸️ et motif à la place de 🏖️, « jour neutre » à la place de la fleur, anneau remplacé par ⏸️ ; les routines restent cochables
    const flower = !n ? "" : pz ? `<span>${ic("mk.sprout")} ${t("pause.neutral")}</span>` : n.waiting ? `<span>${ic("mk.sprout")} ${t("garden.firstFrom", { date: fmtLong(n.start) })}</span>` : `<span>${ic("mk.sprout")} ${t("garden.dayOf", { d: n.dayIdx, len: n.len })}${t("sep")}${t("garden.goodDays", { n: n.good })}</span>`;
    return `<section class="kid kc${kidN(c.color)} ${pz ? "paused" : ""}">
      <div class="kid-head"><button class="kid-plant" data-act="showGarden" data-id="${c.id}" aria-label="${t("garden.see", { name: esc(c.name) })}">${n ? stageSVG(n.stage, n.species, kidVar(c.color)) : plantSVG(0, kidVar(c.color))}</button>
        <div><h2>${icFor("child", c.emoji)} ${esc(c.name)}</h2><p class="meta">${pz ? `<span class="pz">${ic("st.pause")} ${t("pause.on")}${pz.garden ? "" : t("sep") + esc(pauseReason(pz))}</span>` : ""}<span>${ic("mk.star")} ${t("parent.toSpend", { n: v.balance })}</span>${flower}${v.current > 1 ? `<span>${ic("mk.streak")} ${t("parent.inARow", { n: v.current })}</span>` : ""}${hp && !pz ? `<span>${ic("st.holiday")} ${esc(hp.name)}</span>` : ""}</p></div>
        ${pz ? `<div class="ring pz" aria-label="${t("pause.on")}"><span aria-hidden="true">${ic("st.pause")}</span></div>` : `<div class="ring" data-p="${ring.length ? Math.round(nd / ring.length * 100) : 0}" aria-label="${t("parent.doneOf", { n: nd, total: ring.length })}"><span>${fmtNum(nd)}/${fmtNum(ring.length)}</span></div>`}</div>
      ${due.length ? `<ul class="rlist">${[...due.filter(isOneoff), ...main.filter(r => !isOneoff(r)), ...bonus.filter(r => !isOneoff(r))].map(r => rowP(c, r, day, v)).join("")}</ul>`
        : `<p class="empty">${t("parent.nothing")}${isParent() ? ` <button class="link" data-act="tab" data-tab="routines" data-child="${c.id}">${t("parent.addRoutines")}</button>` : ""}</p>`}
      ${day === td ? `<div class="actions tight"><button class="btn sm ghost" data-act="newOneoff" data-child="${c.id}">+ ${t("oneoff.btn")}${ptag()}</button></div>` : ""}
    </section>`;
  }).join("");
  const idb = idBanner();   // F15-07 : pas d'incitation Premium sur le même écran (F15-07 CA9)
  return idb + chips() + nav + (day === td ? pendingBlock() + (idb ? "" : nudge()) : "") + tip + blocks;
}
// F15-07 : bandeau « Votre icône n'est pas celle-ci ? » en tête d'Aujourd'hui (nouvelle icône, « Voir comment », « C'est déjà la bonne », guide)
function idBanner() {
  if (!idUpdateDue()) return "";
  return `<aside class="banner nudge idu-banner"><div class="idu-row"><img src="icons/app-192.png" width="48" height="48" alt="${t("idupd.iconAlt")}"><div><p><strong>${t("idupd.ask")}</strong></p><p>${t("idupd.text")}</p></div></div>
    <div class="btns"><button class="btn sm ghost" data-act="idUpdateOk">${t("idupd.ok")}</button><button class="btn sm" data-act="idUpdate">${t("idupd.how")}</button></div>
    <p class="small"><a class="link" href="${guideHref()}#rename-android" target="_blank" rel="noopener">${t("idupd.guide")}</a></p></aside>`;
}
function pRoutines() {
  const c = curChild(), t0 = todayISO(), hp = periodOn(c.id, t0), vac = !!hp && !S.showHabitual;
  if (!dlg.open) { S.hctx = vac ? hp.id : null; S.reviewing = null; }
  const habit = S.routines.filter(r => r.child_id === c.id && !isOneoff(r) && !isHolidayR(r));
  // Pendant des vacances : routines habituelles telles qu'elles s'appliquent, puis routines de vacances
  const list = vac ? [...habit.map(r => ({ ...(effective(r, t0) || r), off: !effective(r, t0), habit: true })), ...S.routines.filter(r => r.holiday_period_id === hp.id).map(r => ({ ...r, hol: true }))] : habit;
  const banner = hp ? `<div class="banner hol"><p>${ic("st.holiday")} <b>${esc(hp.name)}</b>${t("sep")}${t("hol.until", { date: fmtLong(hp.end_day) })}</p><p class="small">${vac ? t("hol.vacView") : t("hol.habitView")}</p>
    <button class="btn sm ghost" data-act="toggleHabitual">${vac ? t("hol.seeHabitual") : t("hol.seeVac")}</button></div>` : "";
  const oneoffs = S.routines.filter(r => r.child_id === c.id && isOneoff(r) && r.end_day >= t0).sort((a, b) => a.end_day < b.end_day ? -1 : a.end_day > b.end_day ? 1 : a.start_day < b.start_day ? -1 : 1);   // DT04-06 : par la date limite affichée
  const extra = `<h3 class="grp">${ic("mk.star")} ${t("oneoff.current")}</h3>${oneoffs.length ? `<ul class="hist">${oneoffs.map(r => `<li><span>${icFor("routine", r.emoji)} ${esc(r.title)}</span><span class="muted">${r.start_day === r.end_day ? fmtDate(r.start_day) : t("oneoff.beforeShort", { date: fmtDate(r.end_day) })}${t("sep")}${r.is_bonus ? t("routine.bonus") : t("routine.mandatory")}</span><button class="link" data-act="delOneoff" data-id="${r.id}">${t("btn.delete")}</button></li>`).join("")}</ul>` : `<p class="muted">${t("common.none")}</p>`}
    <div class="actions"><button class="btn ghost" data-act="newOneoff" data-child="${c.id}">+ ${t("oneoff.btn")}${ptag()}</button><button class="btn ghost" data-act="manageOneoffTpl">${t("oneoff.manageTpl")}${ptag()}</button></div>`;
  const groups = MOMENTS().map(([k, l, , e]) => {
    const rs = list.filter(r => r.moment === k); if (!rs.length) return "";
    return `<h3 class="grp">${ic(e)} ${l}</h3><ul class="rlist">${rs.map(r => {
      const parts = r.off ? [t("hol.off")] : [daysLabel(r.days)];
      if (!r.off && r.place) parts.push(esc(placeLabel(r.place)));
      if (!r.off && r.timer_minutes) parts.push(ic("st.timer") + " " + t("routine.minutes", { n: r.timer_minutes }));
      if (!r.off && r.remind_at) { const hm = String(r.remind_at).slice(0, 5); parts.push(`<span aria-hidden="true">${ic("23f0")} ${hm}</span><span class="vh">${t("routine.remindAria", { time: hm })}</span>`); }   // F04-03 CA8
      if (!r.off && r.is_bonus) parts.push(t("routine.bonus"));
      if (r.adjusted) parts.push(t("hol.adjusted"));
      if (r.hol) parts.unshift(ic("st.holiday") + " " + t("hol.vacRoutine"));
      return `<li><button class="rt ${r.off ? "off" : ""}" ${r.habit ? `data-act="holEdit" data-period="${hp.id}"` : `data-act="editRoutine"`} data-id="${r.id}">
      <span class="rt-emo" aria-hidden="true">${icFor("routine", r.emoji)}</span>
      <span class="rt-txt"><b>${esc(r.title)}</b><small>${parts.join(t("sep"))}</small></span>
      <span class="rt-stars">${starN(fmtNum(r.stars))}</span></button></li>`; }).join("")}</ul>`;
  }).join("");
  return chips() + `<div class="actions print-row"><button class="btn sm ghost" data-act="printPlan">${ic("ui.print")} ${t("routine.print")}</button><button class="btn sm ghost" data-act="scanSheet">${ic("ui.scan")} ${t("scan.btn")}${ptag()}</button><button class="link small" data-act="reportWeek">${t("scan.manual")}</button></div>` + banner + `<div class="actions"><button class="btn" data-act="routineTemplates">${t("routine.chooseTpl")}</button><button class="btn ghost" data-act="newRoutine">${vac ? t("hol.newRoutine") : t("routine.create")}</button></div>`
    + (groups || `<p class="empty">${t("routine.none", { name: esc(c.name) })}</p>`) + extra;   // exceptionnelles en cours visibles aussi en vue vacances
}
function pRewards() {
  const c = curChild(), v = viewFor(c), r = rhythmOf(c.id), td = todayISO();
  const list = S.rewards.filter(w => (!w.child_id || w.child_id === c.id) && (!w.event_date || w.event_date >= td));
  const drift = r > 0 && c.price_rhythm && Math.abs(r - c.price_rhythm) / c.price_rhythm > .2;
  const P = isParent(), rnd = x => fmtNum(Math.round(x * 10) / 10);
  const row = w => { const cost = costFor(w, c.id); return `<li class="gift"><button class="gift-main" ${P ? `data-act="editReward" data-id="${w.id}"` : "disabled"}><span class="g-emo" aria-hidden="true">${icFor("reward", w.emoji)}</span><span><b>${esc(w.title)}</b><small>${w.child_id ? t("reward.for", { name: esc(c.name) }) : t("reward.forAll")}${t("sep")}${daysLabelFor(cost, c.id)}</small>${w.event_date || w.place ? `<small class="when">${w.event_date ? ic("1f4c5") + " " + fmtLong(w.event_date) : ""}${w.event_date && w.place ? t("sep") : ""}${w.place ? ic("ui.place") + " " + esc(w.place) : ""}</small>` : ""}</span></button>
      <button class="btn sm ${v.balance >= cost ? "" : "ghost"}" data-act="pRedeem" data-id="${w.id}" ${v.balance >= cost ? "" : "disabled"} aria-label="${t("reward.exchangeN", { n: cost })}">${starN(fmtNum(cost))}</button></li>`; };
  const groups = TIERS().map(([k, l, d]) => { const ws = list.filter(w => (w.tier || "moment") === k).sort((a, b) => costFor(a, c.id) - costFor(b, c.id)); return ws.length ? `<h3 class="tier-h">${l}<small>${d}</small></h3><ul class="glist">${ws.map(row).join("")}</ul>` : ""; }).join("");
  return chips() + `<div class="balance"><span class="big">${ic("mk.star")} ${fmtNum(v.balance)}</span><span>${t("reward.balanceFor", { n: v.balance, name: esc(c.name) })}</span>${v.pendingStars ? `<span class="muted">${t("reward.pending", { n: v.pendingStars })}</span>` : ""}${r > 0 ? `<span class="muted">${t("reward.rhythm", { n: Math.round(r * 10) / 10 })}</span>` : `<span class="muted">${t("reward.rhythmNone")}</span>`}</div>
    ${drift && P ? `<div class="banner"><p>${t("reward.drift", { name: esc(c.name), old: rnd(c.price_rhythm), now: rnd(r) })}</p><button class="btn sm" data-act="repriceChild">${t("reward.reprice")}</button></div>` : ""}
    ${P ? `<div class="actions"><button class="btn" data-act="rewardTemplates">${t("reward.chooseTpl")}</button><button class="btn ghost" data-act="newReward">${t("reward.create")}</button></div>` : ""}
    ${groups || `<p class="empty">${t("reward.none", { name: esc(c.name) })}</p>`}
    <p class="center"><button class="btn ghost sm" data-act="tab" data-tab="history">${ic("tab.history")} ${t("reward.seeHistory")}</button></p>`;
}
function pFamily() {
  const P = isParent(), me = S.session?.user.id;
  const kids = S.children.map(c => {
    const devs = S.devices.filter(d => (d.child_ids || []).includes(c.id));
    const gn = gardenNow(S.gardens[c.id]);
    return `<div class="krow kid-row">${gn ? stageSVG(gn.stage, gn.species, kidVar(c.color)) : plantSVG(0, kidVar(c.color))}<div class="grow"><b>${icFor("child", c.emoji)} ${esc(c.name)}</b>
      ${devs.map(d => `<div class="dev"><span class="dev-t">${ic("1f4f1")} ${esc(d.label || t("family.hisPhone"))}${t("sep")}${t("family.since", { date: fmtDate(d.created_at) })}${(d.child_ids || []).length > 1 ? t("sep") + t("device.sharedWith", { names: d.child_ids.filter(i => i !== c.id).map(i => `<bdi>${esc(S.children.find(k => k.id === i)?.name || "")}</bdi>`).join(t("sep")) }) : ""}</span> ${P ? `<button class="link" data-act="revokeDevice" data-id="${d.id}" aria-label="${esc(t("a11y.disconnectDeviceSeen", { name: d.label || t("family.hisPhone"), date: fmtDate(d.last_seen || d.created_at) + " " + fmtTime(d.last_seen || d.created_at) }))}">${t("family.disconnect")}</button>` : ""}</div>`).join("")}</div>
      ${P ? `<div class="btns"><button class="btn sm" data-act="childHere" data-id="${c.id}" aria-label="${t("a11y.childHere", { name: c.name })}">${t("family.childHere")}</button><button class="btn sm ghost" data-act="editChild" data-id="${c.id}" aria-label="${t("a11y.edit", { name: c.name })}">${t("btn.edit")}</button><button class="btn sm ghost" data-act="deviceCode" data-id="${c.id}" aria-label="${t("a11y.connectDevice", { name: c.name })}">${t("family.connectDevice")}</button></div>` : ""}</div>`;
  }).join("");
  // Mes familles (F01-09) : dès que le compte est dans deux familles ; « Créer ou rejoindre une autre famille » est toujours proposé
  const fams = S.families || [], anotherBtn = `<button class="btn ghost" data-act="anotherFamily">${t("family.another")}</button>`;
  const famList = fams.length >= 2 ? fsec("families", ic("tab.family") + " " + t("family.mine"), `<p class="muted">${t("family.mineHelp")}</p>
      <div class="flist" role="listbox" aria-label="${t("family.mine")}">${fams.map(f => `<button type="button" class="frow ${f.id === S.family?.id ? "on" : ""}" role="option" aria-selected="${f.id === S.family?.id}" data-act="switchFamily" data-id="${f.id}"><span><b><bdi>${esc(f.name)}</bdi></b> · ${f.role === "helper" ? t("role.helper") : t("role.parent")}</span>${f.id === S.family?.id ? `<span class="fopen">${ic("ui.check")} ${t("family.opened")}</span>` : ""}</button>`).join("")}</div>
      <div class="actions">${anotherBtn}</div>`, true) : "";
  const pushOn = store.get("pushOn", false), times = store.get("pushTimes", ["07:30", "18:00"]);
  const members = S.members.map(m => `<div class="krow"><div class="grow"><b>${esc(relLabel(m) || m.display_name || t("role.parent"))}</b>${m.user_id === me ? " " + t("family.you") : ""}${P && m.user_id !== me && m.created_at && Date.now() - Date.parse(m.created_at) < 7 * 864e5 ? ` <span class="ptag new" aria-hidden="true">${t("member.newTag")}</span><span class="vh">${t("member.newFull")}</span>` : ""}
      <div class="dev">${m.relation && m.display_name ? esc(m.display_name) + t("sep") : ""}${m.role === "helper" ? t("role.helper") : t("role.parent")}</div></div>
      ${P || m.user_id === me ? `<div class="btns"><button class="btn sm ghost" data-act="editMember" data-id="${m.user_id}" aria-label="${t("a11y.edit", { name: relLabel(m) || m.display_name || t("role.parent") })}">${t("btn.edit")}</button></div>` : ""}</div>`).join("");
  // Ordre par fréquence d'usage (v28) ; sections repliables, Enfants et Vacances ouvertes par défaut, état retenu sur le téléphone
  return fsec("kids", ic("1f9d2") + " " + t("family.children"), `${kids || `<p class="muted">${t("family.noChild")}</p>`}${P ? `<div class="actions"><button class="btn" data-act="newChild">${t("child.add")}${S.children.length >= 1 ? ptag() : ""}</button></div>` : ""}`, true)
    + famList
    + (P ? fsec("vac", ic("st.holiday") + " " + t("vac.title"), vacSection(), true) : "")
    + fsec("members", ic("ui.members") + " " + t("family.members"), `${members}${P ? `<p class="muted small">${t("family.rolesHelp")}</p><div class="actions"><button class="btn ghost" data-act="invite">${t("family.invite")}${!isPremium() && S.members.filter(m => m.role !== "helper").length >= 2 ? ptag() : ""}</button></div>` : ""}`)
    + fsec("push", ic("ui.bell") + " " + t("push.title"), `<p class="muted">${t("push.parentHelp")}</p>
      <div class="f two"><label>${t("push.morning")}<input type="time" id="t1" max="23:45" value="${esc(times[0] || "")}"></label><label>${t("push.evening")}<input type="time" id="t2" max="23:45" value="${esc(times[1] || "")}"></label></div>
      <div class="actions"><button class="btn" data-act="pushParent">${pushOn ? t("push.update") : t("push.enable")}</button>${pushOn ? `<button class="btn ghost" data-act="pushOff">${t("btn.disable")}</button>` : ""}</div>`)
    + (P ? fsec("malus", ic("1f494") + " " + t("family.malus"), malusSection()) : "")
    + fsec("settings", ic("ui.settings") + " " + t("family.settings"), `<h3 class="grp">${t("week.title")}</h3><p class="muted">${esc(weekSummary(WEEK))}</p><p class="muted small">${t("week.help")}</p>${P ? `<div class="actions"><button class="btn ghost" data-act="editWeek" data-mode="family">${t("btn.edit")}</button></div>` : ""}
      ${P ? `<h3 class="grp">${t("validate.section")}</h3><p class="muted">${t("validate.sectionHelp")}</p>
      <label class="check"><input type="checkbox" data-act="toggleAuto" ${S.autoValidate ? "checked" : ""}> ${t("validate.autoLabel")}</label>` : ""}
      <h3 class="grp">${t("pin.title")}</h3><p class="muted">${t("pin.help")}</p><div class="actions"><button class="btn ghost" data-act="setPin">${hasPin() ? t("pin.change") : t("pin.create")}</button></div>`)
    + (P ? fsec("plan", ic("mk.star") + " " + t("premium.myPlan"), planSection()) : "")
    + fsec("account", ic("ui.account") + " " + t("family.account"), `<p class="muted">${esc(S.session?.user.email || "")}</p>${installBtn() || idCanShow() || P ? `<div class="actions">${installBtn()}${idCanShow() ? `<button class="btn ghost" data-act="idUpdate">${t("idupd.btn")}</button>` : ""}${P ? `<button class="btn ghost" data-act="renameFamily">${t("account.rename")}</button>` : ""}</div>` : ""}
      ${fams.length < 2 ? `<div class="actions">${anotherBtn}</div>` : ""}
      ${P ? `<h3 class="grp">${t("backup.title")}</h3><p class="muted">${t("backup.help")}</p><div class="actions"><button class="btn ghost" data-act="exportData">${t("backup.btn")}</button></div>` : ""}
      <h3 class="grp">${t("acct.danger")}</h3>${leaveBlock(P)}
      <div class="actions"><button class="btn danger ghost" data-act="logout">${t("btn.logout")}</button></div>
      ${S.version ? `<p class="muted small app-version">${t("account.version", { v: esc(S.version) })}</p>` : ""}`);
}
// Quitter, supprimer la famille, supprimer le compte (EP-14, F01-10 à F01-12) ; seul Parent d'une famille : explication à la place de « Quitter »
function leaveBlock(P) {
  const lastParent = P && S.members.filter(m => m.role !== "helper").length <= 1;
  return `<div>${lastParent ? `<p class="muted small">${t("acct.leaveLast")}</p>` : `<div class="actions"><button class="btn danger ghost" data-act="leaveFamily">${t("acct.leaveBtn")}</button></div><p class="muted small">${t("acct.leaveHelp")}</p>`}</div>
    ${P ? `<div><div class="actions"><button class="btn danger ghost" data-act="deleteFamily">${t("acct.famBtn")}</button></div><p class="muted small">${t("acct.famHelp")}</p></div>` : ""}
    <div><div class="actions"><button class="btn danger ghost" data-act="deleteAccount">${t("acct.accBtn")}</button></div><p class="muted small">${t("acct.accHelp")}</p></div>`;
}
// Malus prédéfinis de la famille (v28) : se préparent ici, se cassent depuis l'onglet Historique
function malusSection() {
  const prem = isPremium();
  return `<p class="muted">${t("family.malusHelp")}</p>
    ${S.penalties.length ? `<ul class="hist">${S.penalties.map(p => `<li><span>${icFor("penalty", p.emoji)} ${esc(p.title)}</span><span class="num">${starN(fmtNum(p.stars))}</span>${prem ? `<button class="link" data-act="delPenalty" data-from="page" data-id="${p.id}" aria-label="${t("a11y.delete", { name: p.title })}">${t("btn.delete")}</button>` : ""}</li>`).join("")}</ul>` : `<p class="muted small">${t("family.malusNone")}</p>`}
    <div class="actions"><button class="btn ghost" data-act="penaltyCatalog" data-from="family">${t("family.malusAdd")}${ptag()}</button></div>`;
}
// Section repliable de Famille : titre touchable, état ouvert/replié retenu sur le téléphone
function fsec(id, title, body, open = false) {
  const st = store.get("famOpen", {}), on = id in st ? st[id] : open;
  return `<details class="sec fsec" data-sec="${id}" ${on ? "open" : ""}><summary><h2>${title}</h2></summary>${body}</details>`;
}
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.matches || !d.matches("details.fsec")) return;
  const st = store.get("famOpen", {}); st[d.dataset.sec] = d.open; store.set("famOpen", st);
}, true);

function planSection() {
  const plan = !S.plan ? "founder" : ["free", "premium", "founder"].includes(S.plan) ? S.plan : "premium";   // EP-09 (DT12-04) : offre inconnue = Premium
  return `<p><b>${t("premium.plan." + plan)}</b></p><p class="muted">${t("premium.planHelp." + plan)}</p>
    ${plan === "free" ? `<div class="actions"><a class="btn" href="${premiumHref("plan")}" data-act="nudgeTap" data-k="plan">${t("premium.see")}</a></div>` : ""}`;
}
// Rappel discret, hors action : au plus une fois par semaine, parent d'une famille gratuite
function nudge() {
  if (isPremium() || !isParent() || Date.now() - store.get("nudgeAt", 0) < 7 * 864e5) return "";
  const td = todayISO(), md = td.slice(5), yr = gardenYearOfISO(td);
  const flowers = S.children.reduce((a, c) => a + ((S.gardens[c.id] && S.gardens[c.id].flowers) || []).length, 0);
  let k = null;
  if (md >= "09-23" && md <= "10-07" && !store.get("nudge:year" + yr) && flowers) k = "year" + yr;
  else if (flowers && !store.get("nudge:flower")) k = "flower";
  if (!k) return "";
  const key = k === "flower" ? "flower" : "year";
  if (!S.nudged) S.nudged = {};
  if (!S.nudged[key]) { S.nudged[key] = 1; countNudge("nudge-" + key, "shown"); }   // R12-09 : une fois par ouverture de l'application, pas à chaque dessin de l'écran
  return `<aside class="banner nudge"><p>${t("premium.nudge." + key)}</p><div class="btns"><button class="btn sm ghost" data-act="dismissNudge" data-k="${k}">${t("premium.later")}</button><a class="btn sm" href="${premiumHref("nudge-" + key)}" data-act="dismissNudge" data-k="${k}">${t("premium.see")}</a></div></aside>`;
}
// Historique des étoiles (v28) : 30 jours, jour par jour ; gagnées (routines validées, au jour de la routine), échangées, cassées
function pHistory() {
  const c = curChild(), v = viewFor(c), P = isParent(), td = todayISO(), from = addDays(td, -29);
  const days = {}, day = k => (days[k] = days[k] || { earn: 0, nv: 0, wait: 0, nw: 0, items: [] });
  S.completions.filter(x => x.child_id === c.id && x.day >= from && x.day <= td).forEach(x => {
    const d = day(x.day); if (x.validated_at) { d.earn += x.stars || 0; d.nv++; } else { d.wait += x.stars || 0; d.nw++; } });
  S.redemptions.filter(z => z.child_id === c.id).forEach(z => { const k = isoInTz(new Date(z.created_at)); if (k >= from) day(k).items.push({ ...z, kind: "gift", n: z.cost }); });
  S.pevents.filter(e => e.child_id === c.id).forEach(e => { const k = isoInTz(new Date(e.created_at)); if (k >= from) day(k).items.push({ ...e, kind: "broken", n: e.stars }); });
  const dayLbl = k => k === td ? t("day.today") : k === addDays(td, -1) ? t("day.yesterday") : fmtLong(k);
  const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmtNum(Math.abs(n));
  const item = z => { const who = z.created_by ? memberLabel(z.created_by) : c.name;
    const undo = z.kind === "gift" ? (P ? `<button class="link" data-act="cancelRedeem" data-id="${z.id}" aria-label="${t("a11y.cancel", { name: z.title })}">${t("btn.cancel")}</button>` : "")
      : (P ? `<button class="link" data-act="cancelPenalty" data-id="${z.id}" aria-label="${t("a11y.cancel", { name: z.title })}">${t("btn.cancel")}</button>` : "");
    return `<li class="h-${z.kind}">${z.kind === "gift" ? `<span class="h-ic" aria-hidden="true">${ic("tab.rewards")}</span>` : ic("mk.broken", "", "bstar")}<span class="grow"><b>${icFor(z.kind === "gift" ? "reward" : "penalty", z.emoji)} ${esc(z.title)}</b><small>${t("malus.byAt", { who: esc(who), time: fmtTime(z.created_at) })}</small></span><span class="num">−${starN(fmtNum(z.n))}</span>${undo}</li>`; };
  const list = Object.keys(days).sort().reverse().map(k => { const d = days[k];
    d.items.sort((a, b) => a.created_at < b.created_at ? 1 : -1);
    const net = d.earn - d.items.reduce((a, z) => a + z.n, 0);
    return `<h3 class="grp day-h"><span>${dayLbl(k)}</span><span class="num net ${net < 0 ? "neg" : ""}" aria-label="${t("hist.netAria", { n: net })}">${starN(signed(net))}</span></h3><ul class="hist">
      ${d.nv ? `<li class="h-earn"><span class="h-ic" aria-hidden="true">${ic("ui.check")}</span><span class="grow"><b>${t("hist.validated", { n: d.nv })}</b></span><span class="num">+${starN(fmtNum(d.earn))}</span></li>` : ""}
      ${d.items.map(item).join("")}
      ${d.nw ? `<li class="h-wait"><span class="h-ic" aria-hidden="true">${ic("st.wait")}</span><span class="grow muted">${t("hist.pending", { n: d.nw })}</span><span class="num muted">+${starN(fmtNum(d.wait))}</span></li>` : ""}</ul>`; }).join("");
  return chips() + `<div class="balance"><span class="big">${ic("mk.star")} ${fmtNum(v.balance)}</span><span>${t("reward.balanceFor", { n: v.balance, name: esc(c.name) })}</span>${v.pendingStars ? `<span class="muted">${t("reward.pending", { n: v.pendingStars })}</span>` : ""}</div>
    ${P ? `<div class="actions"><button class="btn danger" data-act="breakStar"><span class="ic-dot">${ic("mk.broken")}</span> ${t("malus.break")}${ptag()}</button></div>` : ""}
    ${list || `<p class="empty">${t("hist.none")}</p>`}`;
}
