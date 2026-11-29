"use strict";
/* SoisFier : Écrans de l'enfant */
/* ---------- Enfant ---------- */
// Adulte qui a validé, vu de l'enfant : lien traduit à partir de sa clé, « Un parent » à défaut (jamais un prénom, EP-09 DT03-03, DT02-02) ; ancien format (cache d'avant la mise à jour) : texte tel quel
const validatorName = x => {
  if (!x || !x.validated_label || x.validated_label === "auto") return "";
  if (x.validated_label === "member") return x.validated_rel ? t("rel." + x.validated_rel) : x.validated_custom || t("member.aParent");
  return x.validated_label;
};
/* ---------- Appareil commun : « Qui es-tu ? » et code de l'enfant (EP-01, F03-09, R03-10, R03-11) ---------- */
// Avatar, couleur et prénom portent le sens (l'enfant peut ne pas savoir lire) ; boutons natifs d'au moins 44 px, prénom lu par le lecteur d'écran
function renderKidPick() {
  const kids = kidsList(), pick = S.kidPick && kids.find(k => k.id === S.kidPick);
  if (pick) return renderKidCode(pick);
  app.innerHTML = `<header class="top kid-top"><h1 class="hello">${t("kidpick.title")}</h1>${langBtn()}<button class="lock" data-act="exitChild" aria-label="${t("kid.parentSpace")}">${ic("ui.lock")}</button></header>
    ${S.offline ? `<p class="center"><span class="pill">${t("kid.offline")}</span></p>` : ""}
    <main class="wrap"><ul class="kpick">${kids.map(k => `<li><button class="kpick-b" style="--c:${kidVar(k.color)}" data-act="kidPick" data-id="${esc(k.id)}" aria-label="${esc(k.name)}">
      <span class="kp-emo" aria-hidden="true">${icFor("child", k.emoji)}</span><span class="kp-name"><bdi>${esc(k.name)}</bdi></span></button></li>`).join("")}</ul></main>`;
}
const kidDots = n => Array.from({ length: KID_LEN }, (_, i) => `<span class="kdot ${i < n ? "on" : ""}"></span>`).join("");
let kidTimer = null;
function renderKidCode(k) {
  const left = kidGuardLeft(k.id), waitMsg = left ? t("kidcode.waitLeft", { n: Math.ceil(left / 60) }) : "";   // le message d'attente est écrit une fois, annoncé par la seule zone « status » de l'écran (R03-11 CA4)
  app.innerHTML = `<header class="top kid-top"><button class="btn ghost sm" data-act="kidBack">${t("btn.back")}</button>${langBtn()}</header>
    <main class="wrap"><section class="kcode">
      <div class="kcode-who" style="--c:${kidVar(k.color)}"><span class="kp-emo" aria-hidden="true">${icFor("child", k.emoji)}</span><h1><bdi>${esc(k.name)}</bdi></h1></div>
      <p id="kc-help">${left ? waitMsg : t("kidcode.help")}</p>
      <div class="kdots" id="kc-dots" aria-hidden="true">${kidDots(S.kidSeq.length)}</div>
      <p class="vh" id="kc-live" role="status" aria-live="polite">${left ? waitMsg : S.kidSeq.length ? t("kidcode.progress", { n: S.kidSeq.length, total: KID_LEN }) : ""}</p>
      <div class="kgrid" role="group" aria-label="${t("kidcode.gridAria")}">${KID_IMGS.map((e, i) => `<button class="kimg" data-act="kidImg" data-i="${i}" aria-label="${t("kidcode.img." + i)}" ${left ? "disabled" : ""}><span aria-hidden="true">${ic(e)}</span></button>`).join("")}</div>
    </section></main>`;
  clearTimeout(kidTimer);
  if (left) kidTimer = setTimeout(() => { if (S.screen === "child" && S.kidPick === k.id) render(); }, left * 1000 + 200);
}
function renderChild() {
  const cs = S.cs;
  if (kidsList() && !S.childNow) return renderKidPick();
  if (!cs) { app.innerHTML = `<div class="loading">${plantSVG(1)}</div>`; return; }
  const c = cs.child; const routines = cs.routines.map(r => ({ ...r, child_id: c.id }));
  const v = computeView({ child: c, routines, completions: cs.completions, stats: cs.stats, badges: cs.badges, garden: cs.garden, penalties: cs.penalties, oneoffDone: cs.oneoff_done });
  const tabs = [["today", t("ctab.today"), ic("tab.today")], ["gifts", t("ctab.gifts"), ic("tab.rewards")], ["garden", t("ctab.garden"), ic("tab.garden")], ["badges", t("ctab.badges"), ic("tab.badges")]];
  const body = { today: cToday, gifts: cGifts, garden: cGarden, badges: cBadges }[S.ctab](v, routines, cs);
  app.innerHTML = `<header class="top kid-top"><span class="hello">${t("kid.hello", { name: esc(c.name) })} ${icFor("child", c.emoji)}</span><span class="star-count" aria-label="${t("kid.starsAria", { n: v.balance })}">${starL(fmtNum(v.balance))}</span>${langBtn()}${kidsList() ? `<button class="lock" data-act="kidSwitch" aria-label="${t("kidpick.switch")}"></button>` : ""}<button class="lock" data-act="exitChild" aria-label="${t("kid.parentSpace")}">${ic("ui.lock")}</button></header>
    ${S.offline ? `<p class="center"><span class="pill">${t("kid.offline")}</span></p>` : ""}
    <main class="wrap">${body}</main>
    <nav class="tabbar" aria-label="${t("nav")}">${tabs.map(([k, l, e]) => `<button data-act="ctab" data-tab="${k}" class="${S.ctab === k ? "on" : ""}" aria-current="${S.ctab === k ? "page" : "false"}"><span class="tb-ic" aria-hidden="true">${e}</span><span class="tb-l">${l}</span></button>`).join("")}</nav>`;
}
function cToday(v, routines) {
  const td = todayISO(), due = dueOn(routines, v.child.id, td, S.cs.completions);
  const main = due.filter(r => !r.is_bonus), bonus = due.filter(r => r.is_bonus), ring = ringOf(main, td, S.cs.completions);   // compteur : DEC-32
  const nd = ring.filter(r => v.done.has(r.id + "|" + td)).length;
  // Jour en pause (la pause l'emporte sur le Mode vacances) : routines repliées derrière « Faire quand même »,
  // dépliées d'office si quelque chose est déjà coché aujourd'hui ; cocher rapporte toujours des étoiles
  const pz = pauseOn(v.child.id, td), hp = periodOn(v.child.id, td);
  const folded = !!pz && S.kidAnyway !== td && !due.some(r => v.done.has(r.id + "|" + td));
  const card = r => {
    const d = v.done.has(r.id + "|" + td), val = v.valid.has(r.id + "|" + td);
    return `<li><button class="kcard ${val ? "done" : d ? "pending" : ""}" data-act="cToggle" data-id="${r.id}" aria-pressed="${d}">
      <span class="k-emo" aria-hidden="true">${icFor("routine", r.emoji)}</span>
      <span class="k-txt">${isOneoff(r) ? `<small>${ic("mk.star")} ${oneoffNote(r)}</small>` : ""}<b>${esc(r.title)}</b>${d && !val ? `<small>${ic("st.wait")} ${t("kid.parentsWillValidate")}</small>` : val ? (() => { const x = (S.cs.completions || []).find(y => y.routine_id === r.id && y.day === td); const who = validatorName(x); return who ? `<small>${ic("ui.check")} ${t("kid.validatedBy", { who: esc(who) })}</small>` : `<small>${ic("ui.check")} ${t("kid.validated")}</small>`; })() : r.place ? `<small>${ic("ui.place")} ${esc(placeLabel(r.place))}</small>` : ""}</span>
      <span class="k-stars ${d && !val ? "wait" : ""}" aria-label="${t("kid.starsAria", { n: r.stars })}">${ic("mk.star").repeat(Math.min(r.stars, 5))}</span><span class="k-pot" aria-hidden="true">${val ? ic("ui.check") : d ? ic("st.wait") : ""}</span></button>
      ${r.timer_minutes && !d ? `<button class="k-timer" data-act="cTimer" data-id="${r.id}">${ic("st.timer")} ${t("kid.challenge", { n: r.timer_minutes })}</button>` : ""}</li>`;
  };
  const ones = due.filter(isOneoff);
  const groups = (ones.length ? `<h3 class="grp">${ic("mk.star")} ${t("kid.oneoffs")}</h3><ul class="kcards">${ones.map(card).join("")}</ul>` : "")
    + MOMENTS().map(([k, l, , e]) => { const rs = main.filter(r => r.moment === k && !isOneoff(r)); return rs.length ? `<h3 class="grp">${ic(e)} ${l}</h3><ul class="kcards">${rs.map(card).join("")}</ul>` : ""; }).join("");
  const gn = gardenNow(v.garden);
  return `<section class="hero"><div class="hero-plant ${S.bump ? "bump" : ""}" style="width:120px">${gn ? stageSVG(gn.stage, gn.species, kidVar(v.child.color)) : plantSVG(0, kidVar(v.child.color))}</div>
      <div class="hero-txt">${gn && gn.waiting ? `<h1>${t("kid.potWaitsSeed")}</h1><p>${t("kid.firstFlowerStarts", { date: fmtLong(gn.start) })}</p>` : gn ? `<h1>${STAGE_NAME[gn.stage]}</h1>${dots14(v.garden)}
      <p>${gn.pausedToday ? t("kid.paused") : t("kid.dayOfOpens", { d: gn.dayIdx, len: gn.len, date: fmtLong(gn.end) })}</p>` : `<h1>${t("kid.potWaits")}</h1>`}
      ${v.pendingStars ? `<p class="wait-note">${ic("st.wait")} ${t("kid.pendingStars", { n: v.pendingStars })}</p>` : ""}</div></section>
    ${pz ? `<div class="kid-pause"><p><span aria-hidden="true">${ic("st.pause")}</span> ${t("kid.pauseDay")}${folded ? bell() : ""}</p>${folded && due.length ? `<button class="btn ghost" data-act="cAnyway">${t("kid.anyway")}</button>` : ""}</div>`
      : hp ? `<p class="center"><span class="pill hol-pill">${ic("st.holiday")} ${esc(hp.name)}</span></p>` : ""}
    ${folded ? "" : `<p class="today-count"><span>${ring.length ? (nd === ring.length ? t("kid.allDone") : t("kid.doneOf", { n: nd, total: ring.length })) : due.length ? (main.length ? "" : t("kid.onlyBonus")) : t("kid.noRoutine")}</span>${bell()}</p>
    ${groups}${bonus.filter(r => !isOneoff(r)).length ? `<h3 class="grp">${ic("badge.bonus")} ${t("kid.bonus")}</h3><ul class="kcards">${bonus.filter(r => !isOneoff(r)).map(card).join("")}</ul>` : ""}`}`;
}
function cGifts(v, routines, cs) {
  const hist = [
    ...cs.redemptions.map(z => ({ ...z, kind: "gift" })),
    ...(cs.penalties || []).map(z => ({ ...z, kind: "broken" }))
  ].sort((a, b) => a.created_at < b.created_at ? 1 : -1).slice(0, 12);
  const mini = miniHero(v);
  return mini + `<div class="balance"><span class="big">${starL(fmtNum(v.balance))}</span><span>${t("kid.toSpend", { n: v.balance })}</span>${v.pendingStars ? `<span class="muted">${t("kid.pendingShort", { n: v.pendingStars })}</span>` : ""}</div>
    ${cs.rewards.length ? `<ul class="glist">${cs.rewards.map(w => `<li class="kgift"><span class="g-emo" aria-hidden="true">${icFor("reward", w.emoji)}</span><span class="grow"><b>${esc(w.title)}</b><span>${starN(fmtNum(w.cost))}</span></span>
      ${v.balance >= w.cost ? `<button class="btn" data-act="cRedeem" data-id="${w.id}">${t("kid.choose")}</button>` : `<span class="muted">${t("kid.stillNeed", { n: w.cost - v.balance })}</span>`}</li>`).join("")}</ul>`
      : `<p class="empty">${t("kid.askRewards")}</p>`}
    ${hist.length ? `<h3 class="grp">${t("kid.history")}</h3><ul class="hist">${hist.map(z => z.kind === "gift"
      ? `<li><span>${icFor("reward", z.emoji)} ${esc(z.title)}</span><span class="muted">${fmtDate(z.created_at)}</span></li>`
      : `<li>${ic("mk.broken", "", "bstar")}<span>${t("kid.broken", { title: esc(z.title) })}</span><span class="muted">${fmtDate(z.created_at)}</span><span class="num">−${fmtNum(z.stars)}</span></li>`).join("")}</ul>` : ""}`;
}
function miniHero(v) {
  const gn = gardenNow(v.garden);
  return gn ? `<section class="hero mini"><div class="hero-plant">${stageSVG(gn.waiting ? 0 : gn.stage, gn.species, kidVar(v.child.color))}</div><div class="hero-txt"><h2>${gn.waiting ? t("kid.potWaitsSeed") : STAGE_NAME[gn.stage]}</h2>${gn.waiting ? "" : dots14(v.garden)}<p class="small">${gn.waiting ? "" : t("kid.opens", { date: fmtLong(gn.end) })}</p></div></section>` : "";
}
function cGarden(v, routines) {
  const gd = v.garden;
  let scenes = "";
  if (gd) {
    const se = seasonOfISO(gd.today), yr = gardenYearOfISO(gd.today), fl = gd.flowers || [];
    const cur = fl.filter(f => f.season === se && f.garden_year === yr);
    scenes = `<h2 class="grp">${t("kid.myBed", { season: SEASON_NAME[se] })}</h2><div class="scene">${parterreSVG(se, cur, true)}<p>${t("kid.bedCount", { n: cur.length })}</p></div>`;
    if (isPremium()) scenes += `<h2 class="grp">${t("kid.myGarden", { year: yr })}</h2><div class="scene">${gardenSVG(v.child.name, yr, fl.filter(f => f.garden_year === yr), { season: se })}</div>`;
    const past = [...new Set(fl.map(f => f.garden_year))].filter(y => y !== yr);
    if (past.length && isPremium()) scenes += `<h2 class="grp">${t("kid.oldGardens")}</h2><div class="yr">${past.map(y => `<button class="btn ghost sm" data-act="showYear" data-y="${y}">${y}</button>`).join("")}</div>`;
  }
  return miniHero(v) + scenes + `<p class="streak">${v.current > 0 ? `${ic("mk.streak")} ${t("kid.streak", { n: v.current })}` : t("kid.startStreak")}</p>
    <p class="center"><button class="btn ghost" data-act="ctab" data-tab="badges">${ic("tab.badges")} ${t("kid.seeBadges")}</button></p>`;
}
// Rappels de l'enfant (v28) : icône 🔔 en bout de ligne dans Aujourd'hui (fenêtre : A.cReminders)
// Mode enfant ici (F03-06, DT11-08) : pas de rappels, pour ne jamais remplacer ceux du parent sur ce téléphone
const bell = () => store.get("childFromParent") ? "" : `<button class="bell" data-act="cReminders" aria-label="${t("kid.reminders")}"><span aria-hidden="true">${ic("ui.bell")}</span></button>`;

function cBadges(v, routines, cs) {
  const BS = visibleBadges(), bs = badgeStats(v), dates = cs.badge_dates || {}, got = BS.filter(b => hasBadge(v, b)).length;
  const card = b => { const on = hasBadge(v, b), pr = !on && b.p ? b.p(bs) : null;
    return `<div class="badge ${on ? "" : "off"}"><span class="be" aria-hidden="true">${ic(badgeIcon(b))}</span>${b.n}${on && dates[b.k] ? `<small class="bdate">${fmtDate(dates[b.k])}</small>` : ""}${pr ? `<span class="bprog"><i style="width:${Math.round(pr[0] / pr[1] * 100)}%"></i></span><small class="bdate">${fmtNum(pr[0])} / ${fmtNum(pr[1])}</small>` : ""}</div>`; };
  return `<div class="balance"><span class="big">${ic("tab.badges")} ${fmtNum(got)}</span><span>${t("kid.badgesOf", { n: got, total: BS.length })}</span></div>
    ${BADGE_CATS.map(c => { const list = BS.filter(b => b.c === c); if (!list.length) return ""; const n = list.filter(b => hasBadge(v, b)).length;
      return `<h2 class="tier-h">${t("badge.cat." + c)}<small>${t("kid.nOf", { n, total: list.length })}</small></h2><div class="badges">${list.map(card).join("")}</div>`; }).join("")}`;
}
