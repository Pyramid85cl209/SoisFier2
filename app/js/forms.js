"use strict";
/* SoisFier : Impression et formulaires */
/* ================= Impression ================= */
/* Repère imprimé (EP-13, ADR-29, format 2 depuis la v31, DEC-14) : un QR et 4 carrés d'angle par page, pour le report de la semaine (F04-09).
   Le QR identifie la famille, l'enfant, la langue, le premier jour de la semaine et les lignes du tableau, jamais la semaine
   (une feuille plastifiée se réutilise). Octets : format (1) ; famille (6, début du SHA-256 de son identifiant) ; enfant (4) ;
   sens et langue (1 : bit 7 = droite à gauche, bits 0 à 6 = rang dans LANGS) ; premier jour (1) ; nombre de lignes (1) ;
   chaque ligne (4, début du SHA-256 de l'identifiant de la routine), dans l'ordre du tableau. Aucun nom ni identifiant lisible.
   Format 1 (v30) : ces octets en mode octets du QR. Format 2 (v31) : les mêmes octets écrits en base 32 (0-9A-V) en mode
   alphanumérique du QR, pour être lus sans perte par BarcodeDetector (qui rend un texte) comme par jsQR ; décodage : scan.js.
   Toute modification de la mise en page imprimée change ce contrat : augmenter SHEET_FORMAT. */
const SHEET_FORMAT = 2;
// Octets → texte en base 32 (5 bits par caractère, 0-9A-V ; les bits manquants du dernier caractère valent 0)
function sheetB32(bytes) {
  const A = "0123456789ABCDEFGHIJKLMNOPQRSTUV"; let out = "", acc = 0, bits = 0;
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += A[(acc >> bits) & 31]; } acc &= (1 << bits) - 1; }
  return bits ? out + A[(acc << (5 - bits)) & 31] : out;
}
async function sheetHash(id, n) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(id)))).slice(0, n)]; }
async function sheetQR(childId, lineIds) {
  if (!(window.crypto && crypto.subtle && typeof qrcode === "function")) return "";   // hors contexte sécurisé : la feuille s'imprime sans repère
  try {
    const lang = curLang(), flags = (RTL.includes(lang) ? 128 : 0) | Math.max(0, LANGS.indexOf(lang));
    const bytes = [SHEET_FORMAT, ...await sheetHash(S.family.id, 6), ...await sheetHash(childId, 4), flags, WEEK.start, lineIds.length];
    for (const h of await Promise.all(lineIds.map(id => sheetHash(id, 4)))) bytes.push(...h);
    const qr = qrcode(0, "M"); qr.addData(sheetB32(bytes), "Alphanumeric"); qr.make();   // format 2 : texte en base 32, mode alphanumérique
    return qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  } catch (e) { console.error(e); return ""; }
}
async function printPlanning(ids, withGifts = true) {   // DEC-41, DEC-48 : les récompenses sont sur une page à part, au choix
  const td = todayISO(), first = addDays(td, -((dowOf(td) - WEEK.start + 7) % 7)), order = weekOrder();
  const pages = (await Promise.all(S.children.filter(c => ids.includes(c.id)).map(async c => {
    // Semaine imprimée : chaque jour suit le Mode vacances s'il s'applique (routines en pause, statut, jours, étoiles, routines de vacances)
    const dates = order.map((_, i) => addDays(first, i));
    const due = dates.map(d => new Map(dueOn(S.routinesAll || S.routines, c.id, d).filter(r => !isOneoff(r)).map(r => [r.id, r])));
    const rs = (S.routinesAll || S.routines).filter(r => r.child_id === c.id && !isOneoff(r) && due.some(m => m.has(r.id)));
    const hols = holidaysOf(c.id).filter(p => p.start_day <= dates[6] && p.end_day >= dates[0]);
    const lines = [];   // routines dans l'ordre des lignes du tableau (contenu du repère)
    const rows = MOMENTS().map(([k, l, , e]) => {
      const list = rs.filter(r => r.moment === k); if (!list.length) return "";
      return `<tr class="grp-row"><td colspan="8">${ic(e)} ${l}</td></tr>` + list.map(r => {
        lines.push(r.id);
        const ef = due.map(m => m.get(r.id)).find(Boolean) || r;   // étoiles et statut du premier jour où elle est due
        return `<tr><td class="n">${isHolidayR(r) ? ic("st.holiday") + " " : ""}${icFor("routine", r.emoji)} ${esc(r.title)} (${starN(fmtNum(ef.stars))})${ef.is_bonus ? t("sep") + t("routine.bonus") : ""}</td>${due.map(m => m.has(r.id) ? `<td><span class="circ"></span></td>` : `<td class="off"></td>`).join("")}</tr>`;
      }).join("");
    }).join("");
    const qr = await sheetQR(c.id, lines);
    const gifts = S.rewards.filter(w => (!w.child_id || w.child_id === c.id) && (!w.event_date || w.event_date >= td));   // sans les événements passés
    return `<section class="pp"><div class="pp-head"><div><h1>${icFor("child", c.emoji)} ${t("print.weekOf", { name: esc(c.name) })}</h1><p>${t("print.weekStart", { date: parseISO(first).toLocaleDateString(loc(), { day: "numeric", month: "long" }) })}</p>${hols.map(p => `<p>${ic("st.holiday")} ${esc(p.name)}${t("sep")}${holLabel(p)}</p>`).join("")}</div>${qr ? `<div class="pp-qr" aria-hidden="true">${qr}</div>` : ""}</div>
      <div class="frame"><i class="mk tl"></i><i class="mk tr"></i><i class="mk bl"></i><i class="mk br"></i>
      <table><thead><tr><th class="n">${t("print.routine")}</th>${order.map(d => `<th>${t("days.abbr")[d - 1]}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="8">${t("print.none")}</td></tr>`}</tbody></table></div></section>`
      + (withGifts && gifts.length ? `<section class="pp pp-gifts"><h1>${icFor("child", c.emoji)} ${esc(c.name)}</h1><div class="gifts"><b>${t("print.myRewards")}</b> ${gifts.map(w => `${icFor("reward", w.emoji)} ${esc(w.title)} (${starN(fmtNum(costFor(w, c.id)))})`).join(t("sep"))}</div></section>` : "");
  }))).join("");
  $("#print").innerHTML = pages; setTimeout(() => window.print(), 50);
}

/* ================= Formulaires ================= */
// Choix d'un dessin dans la grille (R00-11 CA4) : plus de saisie d'emoji ; champ caché = valeur enregistrée (clé), gardée si rien n'est choisi (R00-13 CA3)
const iconField = (id, value, groups, type = "routine") => `<div class="f"><span id="${id}-l">${t("form.icon")}</span><input type="hidden" id="${id}" value="${esc(value)}">${emoPicker(id, groups, type, value)}</div>`;
// EP-14 (R00-14, R00-15) : phrase d'aide sous un champ libre ; erreur de saisie sous le champ (bordure + message), jamais seulement un toast
const fieldHelp = (id, key) => `<p class="muted small" id="${id}-h">${t(key)}</p>`;
function clearFieldError(inp) {
  const e = $("#" + inp.id + "-e"); if (e) e.remove();
  inp.removeAttribute("aria-invalid");
  if ($("#" + inp.id + "-h")) inp.setAttribute("aria-describedby", inp.id + "-h"); else inp.removeAttribute("aria-describedby");
}
function fieldError(inp, msg) {
  if (!inp) return toast(msg, true);
  clearFieldError(inp);
  const box = inp.closest(".f.two") || inp.closest("label") || inp, h = $("#" + inp.id + "-h");
  box.insertAdjacentHTML("afterend", `<p class="rp-warn" id="${inp.id}-e">${ic("ui.alert")} ${esc(msg)}</p>`);
  inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", inp.id + "-e" + (h ? " " + inp.id + "-h" : ""));
  inp.focus();
}
// Liste de cases ou de jours (EP-16, ADR-72) : le message s'écrit après la liste, qui reste un groupe nommé par son titre ; premier élément focalisé ; effacé au premier toucher
function clearListError(list) { const e = $("#" + list.id + "-e"); if (e) e.remove(); list.removeAttribute("aria-invalid"); list.removeAttribute("aria-describedby"); }
function listError(list, msg) {
  if (!list) return toast(msg, true);
  clearListError(list);
  list.insertAdjacentHTML("afterend", `<p class="rp-warn" id="${list.id}-e">${ic("ui.alert")} ${esc(msg)}</p>`);
  list.setAttribute("aria-invalid", "true"); list.setAttribute("aria-describedby", list.id + "-e");
  const first = list.querySelector("input:not(:disabled),button"); if (first) first.focus({ preventScroll: true });   // sans défiler : une longue liste renverrait en haut, le message resterait hors de l'écran
  $("#" + list.id + "-e").scrollIntoView({ block: "nearest" });
}
document.addEventListener("click", e => { const l = e.target.closest && e.target.closest('[role="group"][aria-invalid="true"]'); if (l) clearListError(l); });
document.addEventListener("input", e => { if (e.target.getAttribute && e.target.getAttribute("aria-invalid") === "true") clearFieldError(e.target); });
function routineForm(r) {
  const isNew = !r;
  r = r || { title: "", emoji: "⭐", place: "", moment: "matin", stars: 1, days: [1, 2, 3, 4, 5, 6, 7], is_bonus: false, timer_minutes: null };
  S.form = { moment: r.moment, days: [...r.days] };
  const rt = r.remind_at ? String(r.remind_at).slice(0, 5) : "", prem = isPremium();
  openSheet(`<h2>${isNew ? t("routine.new") : t("routine.edit")}</h2>
    ${isNew ? forField(S.currentChild, "for-l") : ""}
    <label class="f">${t("form.name")}<input id="f-title" maxlength="60" value="${esc(r.title)}" placeholder="${t("routine.placeholder")}" aria-describedby="f-title-h"></label>${fieldHelp("f-title", "field.noSensitive")}
    ${iconField("f-emoji", r.emoji, EMO_R)}
    <div class="f"><span>${t("form.moment")}</span><div class="seg" role="radiogroup">${MOMENTS().map(([k, , sh, e]) => `<button type="button" role="radio" aria-checked="${r.moment === k}" class="${r.moment === k ? "on" : ""}" data-act="seg" data-group="moment" data-v="${k}">${ic(e)} ${sh}</button>`).join("")}</div></div>
    <div class="f"><span id="f-days-l">${t("form.days")}</span><div class="days" id="f-days" role="group" aria-labelledby="f-days-l">${weekOrder().map(d => `<button type="button" class="day ${r.days.includes(d) ? "on" : ""}" data-act="toggleDay" data-v="${d}" aria-pressed="${r.days.includes(d)}" aria-label="${dayName(d)}">${DAYS()[d - 1]}</button>`).join("")}</div>
      <div class="presets"><button type="button" class="link" data-act="daysPreset" data-v="all">${t("days.all")}</button>${WEEK.weekend.length ? `<button type="button" class="link" data-act="daysPreset" data-v="week">${t("days.week")}</button><button type="button" class="link" data-act="daysPreset" data-v="we">${t("days.weekend")}</button>` : ""}</div></div>
    <div class="f two"><label>${t("form.stars")}<select id="f-stars">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === r.stars ? "selected" : ""}>${fmtNum(n)}</option>`).join("")}</select></label>
      <label>${t("form.place")}<select id="f-place"><option value="">${t("form.noPlace")}</option>${[...PLACE_KEYS, ...(r.place && !PLACE_KEYS.includes(r.place) ? [r.place] : [])].map(p => `<option value="${esc(p)}" ${p === r.place ? "selected" : ""}>${esc(placeLabel(p))}</option>`).join("")}</select></label></div>
    <label class="f">${t("form.timer")}<select id="f-timer"><option value="">${t("form.noTimer")}</option>${[2, 3, 5, 10, 15, 20, 30].map(n => `<option value="${n}" ${n === r.timer_minutes ? "selected" : ""}>${t("form.minutes", { n })}</option>`).join("")}</select></label>
    <label class="check"><input type="checkbox" id="f-bonus" ${r.is_bonus ? "checked" : ""}> ${t("routine.bonusHelp")}</label>
    <label class="f">${t("routine.remind")}${ptag()}<select id="f-remind" ${prem ? "" : "disabled"} aria-describedby="f-remind-h"><option value="">${t("routine.noRemind")}</option>${REMIND_TIMES.map(v => `<option ${v === rt ? "selected" : ""}>${v}</option>`).join("")}</select></label>
    <p class="muted small" id="f-remind-h">${prem ? t("routine.remindHelp") : `${t("premium.reminder.text")} <a class="link" href="${premiumHref("reminder")}" data-act="nudgeTap" data-k="reminder">${t("premium.see")}</a>`}</p>
    <div class="sheet-actions">${isNew ? "" : `<button class="btn danger ghost" data-act="delRoutine" data-id="${r.id}">${t("btn.delete")}</button>`}<button class="btn" data-act="saveRoutine" data-id="${r.id || ""}">${isNew ? t("btn.add") : t("btn.save")}</button></div>`);
}
function rewardForm(w, preset) {
  const isNew = !w;
  w = w || { title: "", emoji: "🎁", tier: "moment", duration_days: 10, child_id: null, costs: {}, cost: 10, event_date: null, place: "", ...(preset || {}) };
  const fixed = !w.duration_days;
  openSheet(`<h2>${isNew ? (w.tier === "event" ? t("reward.newEvent") : t("reward.new")) : t("reward.edit")}</h2>
    <label class="f">${t("form.name")}<input id="w-title" maxlength="60" value="${esc(w.title)}" placeholder="${w.tier === "event" ? t("reward.eventPlaceholder") : t("reward.placeholder")}" aria-describedby="w-title-h"></label>${fieldHelp("w-title", "field.noSensitive")}
    ${iconField("w-emoji", w.emoji, EMO_W, "reward")}
    <div class="f two"><label>${t("reward.level")}<select id="w-tier" data-act="tierChange">${TIERS().map(([k, l]) => `<option value="${k}" ${w.tier === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>${t("reward.forLabel")}<select id="w-for">${S.children.length > 1 ? `<option value="">${t("reward.allChildren")}</option>` : ""}${S.children.map(k => `<option value="${k.id}" ${w.child_id === k.id ? "selected" : ""}>${esc(k.name)}</option>`).join("")}</select></label></div>
    <label class="check"><input type="checkbox" id="w-fixed" ${fixed ? "checked" : ""} data-act="pricePreview"> ${t("reward.fixedHelp")}</label>
    <div class="f two"><label>${t("reward.effortDays")}<input id="w-days" type="number" inputmode="numeric" min="1" max="365" value="${w.duration_days || TIER_DAYS[w.tier] || 10}"></label>
      <label>${t("reward.fixedPrice")}<input id="w-cost" type="number" inputmode="numeric" min="1" max="${PRICE_CAP}" value="${w.cost}"></label></div>
    <p class="muted" id="w-preview"></p>
    <div class="f two"><label>${t("reward.date")}<input id="w-date" type="date" value="${esc(w.event_date || "")}"></label><label>${t("reward.place")}<input id="w-place" maxlength="80" value="${esc(w.place || "")}" aria-describedby="w-place-h"></label></div>${fieldHelp("w-place", "field.noSensitive")}
    <div class="sheet-actions">${isNew ? "" : `<button class="btn danger ghost" data-act="delReward" data-id="${w.id}">${t("btn.delete")}</button>`}<button class="btn" data-act="saveReward" data-id="${w.id || ""}">${isNew ? t("btn.add") : t("btn.save")}</button></div>`);
  const upd = () => { const d = +$("#w-days").value || 0, fx = $("#w-fixed").checked, who = $("#w-for").value, tier = $("#w-tier").value, ex = isNew ? null : w.id;
    const kids = who ? [S.children.find(k => k.id === who)] : S.children, res = fx ? null : pricesFor(d, kids.map(k => k.id), tier, ex);
    let txt = fx ? t("reward.samePrice") : !res ? t("reward.noRhythmShort") : t("reward.computed", { list: kids.map(k => t("reward.priceOf", { name: k.name, n: fmtNum(!isNew && w.duration_days === d && w.costs && w.costs[k.id] != null ? +w.costs[k.id] : (res.costs[k.id] ?? res.common)) })).join(t("sep")) });
    if (!fx && d * Math.max(...kids.map(k => rhythmOf(k.id))) > PRICE_CAP) txt += " " + t("reward.capped", { n: fmtNum(PRICE_CAP) });
    $("#w-preview").textContent = txt; };
  ["#w-days", "#w-for"].forEach(q => $(q).addEventListener("input", upd)); $("#w-fixed").addEventListener("change", upd); upd();
  $("#w-tier").addEventListener("change", e => { $("#w-days").value = TIER_DAYS[e.target.value]; upd(); });
  if (isNew && preset && preset.child_id === undefined && S.children.length > 1) $("#w-for").value = "";
}
function childForm(c) {
  const isNew = !c;
  c = c || { name: "", emoji: "🧒", color: COLORS[S.children.length % COLORS.length] };
  S.form = { color: COLORS[kidN(c.color) - 1] };   // toujours un des 6 codes (solution §5.3)
  openSheet(`<h2>${isNew ? t("child.add") : t("btn.edit")}</h2>
    <label class="f">${t("child.firstName")}<input id="k-name" maxlength="40" value="${esc(c.name)}" autocomplete="off"></label>
    <div class="f"><span>${t("child.avatar")}</span><input type="hidden" id="k-emoji" value="${esc(c.emoji)}">${emoPicker("k-emoji", [["", EMO_K]], "child", c.emoji)}</div>
    <div class="f"><span>${t("child.potColor")}</span><div class="swatches">${COLORS.map(col => { const on = kidN(col) === kidN(c.color); return `<button type="button" class="sw kc${kidN(col)} ${on ? "on" : ""}" data-act="pickColor" data-v="${col}" aria-pressed="${on}" aria-label="${t("child.color", { c: colorName(col) })}">${ic("ui.check")}</button>`; }).join("")}</div></div>
    <p class="muted">${t("child.privacy")}</p>
    ${isNew ? "" : `<p><button type="button" class="btn ghost sm" data-act="kidCodeSet" data-id="${c.id}">${t("kidcode.change")}</button></p>`}
    <div class="sheet-actions">${isNew ? "" : `<button class="btn danger ghost" data-act="delChild" data-id="${c.id}">${t("btn.delete")}</button>`}<button class="btn" data-act="saveChild" data-id="${c.id || ""}">${isNew ? t("btn.add") : t("btn.save")}</button></div>`);
}
// Semaine et fuseau : à l'inscription (mode « onboard ») ou dans les réglages de la famille
function weekForm(mode) {
  const w = mode === "onboard" ? (S.wk || detectWeek()) : { ...WEEK };
  S.form = { wkMode: mode };
  const zones = tzList(); if (!zones.includes(w.tz)) zones.unshift(w.tz);
  openSheet(`<h2>${t("week.title")}</h2><p class="muted">${t("week.help")}</p>
    <label class="f">${t("week.firstDay")}<select id="wk-start">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}" ${d === w.start ? "selected" : ""}>${dayName(d)}</option>`).join("")}</select></label>
    <div class="f"><span id="wk-we-l">${t("week.weekendDays")}</span><ul class="tpl" id="wk-we-list" role="group" aria-labelledby="wk-we-l">${[1, 2, 3, 4, 5, 6, 7].map(d => `<li><label><input type="checkbox" class="wk-we" value="${d}" ${w.weekend.includes(d) ? "checked" : ""}> ${dayName(d)}</label></li>`).join("")}</ul></div>
    <label class="f">${t("week.timezone")}<select id="wk-tz">${zones.map(z => `<option value="${esc(z)}" ${z === w.tz ? "selected" : ""}>${esc(tzLabel(z))}</option>`).join("")}</select></label>
    ${mode === "family" ? `<p class="muted small">${t("week.changeNote")}</p>` : ""}
    <div class="sheet-actions"><button class="btn" data-act="saveWeek">${t("btn.save")}</button></div>`);
}
// Attente après des essais faux (DEC-22, ADR-72) : saisie et bouton désactivés, message sous le champ jusqu'à la fin de l'attente (compteur `key`)
function guardUi(inp, ok, key) {
  let shown = 0, tick = null;
  const sync = () => {
    const n = key ? guardLeft(key) : 0; if (n === shown) return; shown = n;
    inp.disabled = ok.disabled = !!n;
    if (n) { fieldError(inp, t("pin.locked", { n })); $("#" + inp.id + "-e").setAttribute("role", "alert"); if (!tick) tick = setInterval(sync, 1000); }
    else { clearFieldError(inp); inp.focus(); clearInterval(tick); tick = null; }
  };
  dlg.addEventListener("close", () => clearInterval(tick), { once: true });
  sync(); return sync;
}
// Contrôle d'un code de 4 chiffres : renvoie le message d'erreur, ou « » si le code est bon (pinSheet, opt.check)
const pin4 = v => /^\d{4}$/.test(v) ? "" : t("pin.need4");
// Saisie du code parent. Options : forgot = lien « Code oublié ? » (résout {forgot:true}), lockKey = compteur d'attente (saisie désactivée tant qu'il court),
// check(valeur) = contrôle asynchrone qui renvoie un message : la fenêtre reste ouverte, le message est écrit sous le champ (R00-15) ; sans message, la valeur est résolue
function pinSheet(title, text, opt = {}) {
  return new Promise(res => {
    openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><label class="f">${t("pin.code4")}<input id="pin-in" class="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label>
      <div class="sheet-actions"><button class="btn ghost" id="pin-no">${t("btn.cancel")}</button><button class="btn" id="pin-ok">${t("btn.validate")}</button></div>
      ${opt.forgot ? `<p class="center"><button class="link" id="pin-forgot">${t("pin.forgot")}</button></p>` : ""}`);
    const inp = $("#pin-in"), ok = $("#pin-ok"), sync = guardUi(inp, ok, opt.lockKey); setTimeout(() => { if (!inp.disabled) inp.focus(); }, 50);
    // La réponse part à l'événement « close » : la fenêtre est vraiment fermée quand l'appelant en ouvre une autre (« Code oublié ? »)
    let out = null; const done = v => { out = v; closeSheet(); };
    dlg.addEventListener("close", () => res(out), { once: true });
    $("#pin-no").onclick = () => done(null);
    ok.onclick = async () => {
      const v = inp.value.trim(); if (!opt.check) return done(v);
      ok.disabled = true; const msg = await opt.check(v); ok.disabled = false;
      if (!msg) return done(v);
      inp.value = ""; if (opt.lockKey && guardLeft(opt.lockKey)) sync(); else fieldError(inp, msg);
    };
    if (opt.forgot) $("#pin-forgot").onclick = () => done({ forgot: true });
  });
}
// Choix des enfants d'un appareil (appareil commun, Mode enfant ici) : au moins un ; l'enfant touché est coché d'office. Résout la liste des identifiants, ou null.
function kidsSheet(firstId, title, text, okLabel) {
  return new Promise(res => {
    openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
      <ul class="tpl" id="ks-list" role="group" aria-labelledby="sheet-title">${S.children.map(c => `<li><label><input type="checkbox" class="ks-in" value="${esc(c.id)}" ${c.id === firstId ? "checked" : ""}> <span aria-hidden="true">${icFor("child", c.emoji)}</span> <bdi>${esc(c.name)}</bdi></label></li>`).join("")}</ul>
      <div class="sheet-actions"><button class="btn ghost" id="ks-no">${t("btn.cancel")}</button><button class="btn" id="ks-ok">${esc(okLabel)}</button></div>`);
    let out = null; const done = v => { out = v; closeSheet(); };
    dlg.addEventListener("close", () => res(out), { once: true });
    $("#ks-no").onclick = () => done(null);
    $("#ks-ok").onclick = () => {
      const ids = $$(".ks-in", dlg).filter(i => i.checked).map(i => i.value);
      if (!ids.length) return listError($("#ks-list"), t("device.pickNeed"));
      done(S.children.map(c => c.id).filter(id => ids.includes(id)));   // ordre de la famille
    };
  });
}
// Code de l'enfant (R03-11) : le Parent choisit 3 images parmi 9 ; l'empreinte est calculée ici et envoyée au serveur, la suite ne quitte jamais ce téléphone. Résout vrai si le code est enregistré.
function kidCodeSheet(c) {
  return new Promise(res => {
    let seq = [], ok = false;
    openSheet(`<h2>${t("kidcode.chooseTitle", { name: `<bdi>${esc(c.name)}</bdi>` })}</h2><p>${t("kidcode.chooseText")}</p>
      <div class="kdots kshow" id="kd-slots" aria-hidden="true">${kidDots(0)}</div><p class="vh" id="kd-live" role="status" aria-live="polite"></p>
      <div class="kgrid" role="group" aria-label="${t("kidcode.gridAria")}">${KID_IMGS.map((e, i) => `<button type="button" class="kimg" data-i="${i}" aria-label="${t("kidcode.img." + i)}"><span aria-hidden="true">${ic(e)}</span></button>`).join("")}</div>
      <div class="sheet-actions"><button class="btn ghost" id="kd-no">${t("btn.cancel")}</button><button class="btn ghost" id="kd-redo" disabled>${t("kidcode.redo")}</button><button class="btn" id="kd-ok" disabled>${t("btn.validate")}</button></div>`);
    const upd = () => {
      $("#kd-slots").innerHTML = Array.from({ length: KID_LEN }, (_, i) => `<span class="kdot ${i < seq.length ? "on" : ""}">${i < seq.length ? ic(KID_IMGS[seq[i]]) : ""}</span>`).join("");
      $("#kd-live").textContent = seq.length ? t("kidcode.chosen", { n: seq.length, total: KID_LEN, names: seq.map(i => t("kidcode.img." + i)).join(t("sep")) }) : "";
      $("#kd-ok").disabled = seq.length < KID_LEN; $("#kd-redo").disabled = !seq.length;
      $$(".kimg", dlg).forEach(b => { b.disabled = seq.length >= KID_LEN; });
    };
    $$(".kimg", dlg).forEach(b => { b.onclick = () => { if (seq.length < KID_LEN) { seq.push(+b.dataset.i); upd(); } }; });
    $("#kd-redo").onclick = () => { seq = []; upd(); };
    dlg.addEventListener("close", () => res(ok), { once: true });
    $("#kd-no").onclick = () => closeSheet();
    $("#kd-ok").onclick = async () => {
      if (seq.length < KID_LEN) return;
      $("#kd-ok").disabled = true;
      try {
        const { error } = await sb.rpc("set_child_code", { p_child: c.id, p_verifier: await kidVerifier(seq) }); if (error) throw error;
        ok = true; closeSheet(); toast(t("kidcode.saved", { name: c.name }));
      } catch (e) { console.error(e); toast(errMsg(e), true); $("#kd-ok").disabled = false; }
    };
  });
}
// Avant de relier plusieurs enfants : la base dit quels enfants ont déjà un code (sans jamais donner l'empreinte, child_code_status, Parent seul) ; seuls ceux qui n'en ont pas en reçoivent un
async function ensureKidCodes(ids) {
  const { data, error } = await sb.rpc("child_code_status", { p_family: S.family.id }); if (error) throw error;
  const has = new Set((data || []).filter(r => r.has_code).map(r => r.child_id));
  for (const id of ids) {
    const c = S.children.find(k => k.id === id); if (!c || has.has(id)) continue;
    if (!await kidCodeSheet(c)) return false;
  }
  return true;
}
// Mot de passe du compte connecté sur ce téléphone (« Code oublié ? », DEC-28). Options comme pinSheet (lockKey, check) ; un champ vide est une erreur, pas une annulation
function passwordSheet(opt = {}) {
  return new Promise(res => {
    openSheet(`<h2>${t("pin.pwdTitle")}</h2><p>${t("pin.pwdText")}</p><label class="f">${t("auth.password")}<input id="pw-in" type="password" autocomplete="current-password"></label>
      <div class="sheet-actions"><button class="btn ghost" id="pw-no">${t("btn.cancel")}</button><button class="btn" id="pw-ok">${t("btn.validate")}</button></div>`);
    const inp = $("#pw-in"), ok = $("#pw-ok"), sync = guardUi(inp, ok, opt.lockKey); setTimeout(() => { if (!inp.disabled) inp.focus(); }, 50);
    let out = null; const done = v => { out = v; closeSheet(); };
    dlg.addEventListener("close", () => res(out), { once: true });
    $("#pw-no").onclick = () => done(null);
    ok.onclick = async () => {
      if (!inp.value) return fieldError(inp, t("pin.pwdWrong"));
      if (!opt.check) return done(inp.value);
      ok.disabled = true; const msg = await opt.check(inp.value); ok.disabled = false;
      if (!msg) return done(inp.value);
      inp.value = ""; if (opt.lockKey && guardLeft(opt.lockKey)) sync(); else fieldError(inp, msg);
    };
  });
}
async function ensurePin() {
  await pinMigrate();
  if (hasPin()) return true;
  const p = await pinSheet(t("pin.createTitle"), t("pin.createText"), { check: async v => pin4(v) });
  if (!p) return false;
  await pinSave(p); toast(t("pin.saved")); return true;
}
