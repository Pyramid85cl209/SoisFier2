"use strict";
/* SoisFier : Actions : navigation, connexion, langue, aujourd'hui, jardin */
/* ================= Actions ================= */
const A = {};
document.addEventListener("submit", e => e.preventDefault());
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  const fn = A[el.dataset.act]; if (!fn) return;
  if (el.tagName !== "INPUT") e.preventDefault();
  if (el.dataset.busy) return; el.dataset.busy = "1";
  try { await fn(el, e); } catch (err) { console.error(err); if (!/SF:/.test((err && err.message) || "") && !isNetErr(err)) logErr(err && err.message, err && err.stack); toast(errMsg(err), true); }
  finally { delete el.dataset.busy; }
});

// Navigation
A.reload = () => location.reload();
A.upsell = el => upsell(el.dataset.key, el.dataset.n ? { n: +el.dataset.n, year: el.dataset.y } : {});
A.dismissNudge = async el => {
  store.set("nudge:" + el.dataset.k, Date.now()); store.set("nudgeAt", Date.now());
  if (el.tagName === "A") { await tapAndGo(el, el.dataset.k === "flower" ? "nudge-flower" : "nudge-year"); } else render();
};
// R12-09 : le toucher est compté (au plus 0,8 s d'attente) avant d'ouvrir la page Premium du guide
const tapAndGo = async (el, kind) => { await Promise.race([countNudge(kind, "tapped"), new Promise(r => setTimeout(r, 800))]); location.href = el.getAttribute("href"); };
A.nudgeTap = el => tapAndGo(el, el.dataset.k);
A.tab = el => { S.tab = el.dataset.tab; S.reviewing = null; if (el.dataset.child) S.currentChild = el.dataset.child; if (S.tab === "today") S.day = todayISO(); render(); scrollTo(0, 0); };
A.ctab = el => { S.ctab = el.dataset.tab; render(); scrollTo(0, 0); };
A.pickChild = el => { S.currentChild = el.dataset.id; S.viewAll = false; shownSave(); render(); };
A.pickAll = () => { S.viewAll = true; shownSave(); render(); };
A.dayPrev = () => { S.day = addDays(S.day, -1); render(); };
A.dayNext = () => { if (S.day < todayISO()) S.day = addDays(S.day, 1); render(); };
A.idUpdate = () => idUpdateSheet();
A.idUpdateOk = () => { store.set("idSeen", ID_VERSION); render(); };
A.copyAddr = async () => {
  const a = $("#idu-url"), m = $("#idu-msg");
  try { await navigator.clipboard.writeText(a.textContent); m.textContent = t("idupd.copied"); }
  catch { const r = document.createRange(); r.selectNodeContents(a); const g = getSelection(); g.removeAllRanges(); g.addRange(r); m.textContent = t("idupd.copyFail"); }   // le toast serait sous la fenêtre modale
};
A.install = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); };

// Connexion
A.authMode = el => { S.authMode = el.dataset.v; render(); };
A.goPair = () => { S.screen = "pair"; render(); };
A.toAuth = () => { S.screen = "auth"; render(); };
A.login = async () => {
  const email = $("#a-email").value.trim(), password = $("#a-pass").value;
  if (!email) return fieldError($("#a-email"), t("auth.needEmail"));
  if (!password) return fieldError($("#a-pass"), t("auth.needPassword"));
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error && /Invalid login credentials/i.test(error.message || "")) {   // R00-15 : message sous le mot de passe, les deux champs marqués, focus sur le mot de passe
    fieldError($("#a-pass"), t("err.badLogin")); const em = $("#a-email"); em.setAttribute("aria-invalid", "true"); em.setAttribute("aria-describedby", "a-pass-e"); return;
  }
  if (error) throw error;
  S.session = data.session; S.authMsg = null; store.set("lastEmail", email); await enterParent(); saveLang();   // DT13-03
};
A.signup = async () => {
  const email = $("#a-email").value.trim(), password = $("#a-pass").value, name = ($("#a-name")?.value || "").trim();
  if (!email) return fieldError($("#a-email"), t("auth.needEmail"));
  if (password.length < 6) return fieldError($("#a-pass"), t("auth.min6"));
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { display_name: name, locale: curLang() }, emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
  if (data.session) { S.session = data.session; await enterParent(); saveLang(); }
  else { S.authMode = "login"; render(); openSheet(`<h2>${t("auth.checkMail")}</h2><p>${t("auth.checkMailText", { email: `<b>${esc(email)}</b>` })}</p><div class="sheet-actions"><button class="btn" data-act="closeSheet">${t("btn.gotIt")}</button></div>`); }
};
A.forgot = async () => {
  const email = $("#a-email").value.trim(); if (!email) return fieldError($("#a-email"), t("auth.emailFirst"));
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error;
  toast(t("auth.resetSent"));
};
A.closeSheet = () => closeSheet();
// Langue : choisie sur l'appareil ; enregistrée aussi pour le membre connecté et pour les rappels de cet appareil
A.pickLang = () => openSheet(`<h2>${t("lang.title")}</h2><ul class="tpl">${LANGS.map(l => `<li><button class="pen" data-act="setLang" data-v="${l}" lang="${l}"><span>${t("lang." + l)}${REVIEW.includes(l) ? ` <small class="muted">(${t("lang.toReview")})</small>` : ""}</span><span>${l === curLang() ? ic("ui.check") : ""}</span></button></li>`).join("")}</ul>
  <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">${t("btn.close")}</button></div>`);
// Enregistre la langue de l'appareil pour le membre connecté et pour les rappels de ce téléphone (DT13-03 : avec 🌐 et à la connexion) ; un échec est sans suite
async function saveLang() {
  const l = I18N.lang; if (!LANGS.includes(l)) return;   // « ?lang=qps » n'est jamais enregistré
  try {
    if (S.screen === "parent" && S.family && S.session) await sb.from("family_members").update({ locale: l }).eq("family_id", S.family.id).eq("user_id", S.session.user.id);
    if ("serviceWorker" in navigator) { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sb.rpc("push_set_locale", { p_endpoint: sub.endpoint, p_locale: l }); }   // sans service worker (aperçu, hors ligne au premier lancement), on n'attend pas
  } catch {}
}
A.setLang = async el => {
  const l = el.dataset.v; if (!LANGS.includes(l)) return;
  store.set("lang", l);
  if (new URLSearchParams(location.search).has("lang")) history.replaceState(null, "", location.pathname);
  await loadI18n(); closeSheet(); dlg.replaceChildren(); render();   // DT00-56 : la fenêtre fermée ne garde pas ses libellés de l'ancienne langue
  S.tip = null; if (S.screen === "parent") loadTip();   // DT05-07 : l'astuce suit la langue
  await saveLang();
};
// Code parent de ce téléphone et ses attentes d'essais (R01-06, ADR-73) : effacés à « Se déconnecter » et à « Supprimer mon compte », pas à la fin de session imposée
const forgetParentPin = () => ["pin", "pinH", "pinGuard", "pwdGuard"].forEach(k => store.del(k));
A.logout = async () => {
  S.loggingOut = true; S.authMsg = null; store.del("lastEmail");
  if (sb) await sb.auth.signOut().catch(() => {});
  S.loggingOut = false;
  forgetParentPin();
  ["parentCache", "pushOn", "pushFamily", "hereSync", "sameDevice", S.family ? "shown:" + S.family.id : "x"].forEach(k => store.del(k));
  Object.assign(S, { shownRead: false, viewAll: true, session: null, family: null, families: [], onboardBack: false, children: [], routines: [], screen: "auth", tab: "today", wk: null }); render();
};
/* Présentation « Comment démarrer » (EP-09 puis EP-01 DEC-10, F14-04, ADR-48) : quatre écrans, montrés une fois par compte (indication « vue » dans les métadonnées du compte) ; rouvrable depuis le guide (?intro=1) */
const INTRO_N = 4;
let introShown = false;
const introSeen = () => !!(S.session && S.session.user && S.session.user.user_metadata && S.session.user.user_metadata.intro_seen);
// Dernier écran (F14-04 CA10) : un Parent d'une famille sans enfant est mené à l'ajout d'un enfant, les autres à Aujourd'hui
const introAddsChild = () => S.screen === "parent" && isParent() && !S.children.length;
function introView(i) {
  const n = i + 1, last = i === INTRO_N - 1;
  const cta = last ? `<button class="btn" data-act="introEnd" data-autofocus>${t(introAddsChild() ? "intro.addChild" : "intro.start")}</button>` : `<button class="btn" data-act="introNext" data-autofocus>${t("intro.next")}</button>`;
  openSheet(`<div class="intro"><div class="intro-art">${plantSVG([0, 1, 3, 5][i], "var(--kid-1)", t("intro.a" + n))}</div>
    <h2>${t("intro.t" + n)}</h2><p>${t("intro.x" + n)}</p><p class="muted small">${t("intro.step", { i: n, n: INTRO_N })}</p>
    <div class="sheet-actions">${i > 0 ? `<button class="btn ghost" data-act="introBack">${t("intro.back")}</button>` : ""}${cta}${last ? "" : `<button class="btn ghost" data-act="closeSheet">${t("intro.skip")}</button>`}</div></div>`);
  const f = dlg.querySelector("[data-autofocus]"); if (f) f.focus();
  dlg.dataset.intro = String(i);
}
A.introNext = () => introView(Math.min(INTRO_N - 1, +dlg.dataset.intro + 1));
A.introEnd = () => {
  const add = introAddsChild(); closeSheet();
  if (add) return A.newChild();
  if (S.screen === "parent") { S.tab = "today"; S.reviewing = null; S.day = todayISO(); render(); scrollTo(0, 0); }
};
A.introBack = () => introView(Math.max(0, +dlg.dataset.intro - 1));
function showIntro() { introView(0); }
async function markIntroSeen() {
  if (introSeen() || !sb) return;
  try {
    const { error } = await sb.auth.updateUser({ data: { intro_seen: true } });
    if (!error && S.session && S.session.user) S.session.user.user_metadata = { ...(S.session.user.user_metadata || {}), intro_seen: true };
  } catch (_) {}   // hors ligne : sera retentée à la prochaine ouverture
}
// Après la création ou l'adhésion à une famille (ou à la première ouverture d'un compte qui ne l'a pas vue) : une seule fois par compte
function maybeIntro() {
  if (introShown || S.screen !== "parent" || S.offline || !S.session || introSeen() || dlg.open) return;
  introShown = true; showIntro(); markIntroSeen();
}
// ?intro=1 (lien du guide) : rouvre la présentation, sans rien enregistrer
function introFromLink() {
  let on = false; try { const u = new URL(location.href); on = u.searchParams.get("intro") === "1"; if (on) { u.searchParams.delete("intro"); history.replaceState(null, "", u.pathname + u.search + u.hash); } } catch (_) {}
  if (on) { introShown = true; showIntro(); }
}
// Ouvrir une autre famille aussitôt (créée ou rejointe depuis Famille, F01-04 CA7, R01-07) : rechargement complet, rien de l'ancienne ne reste (ADR-54)
function openFamilyNow(fid, flash) {   // R00-10 : changer de famille revient à « Tous » (store "shown:" effacé)
  store.set(famKey(S.session.user.id), fid); store.del("parentCache"); store.del("shown:" + fid); if (flash) store.set("flash", flash);
  location.reload();
}
A.createFamily = async () => {
  const another = !!S.family;   // depuis Famille : une nouvelle famille (3 créées au plus, DEC-19) ; sinon comme avant
  if (another && familyLimitReached()) return toast(t("srv.family_limit"), true);
  const name = $("#o-name").value.trim();
  const rel = t("rel." + $("#o-rel").value);
  const w = S.wk || detectWeek();
  const { data: fid, error } = await sb.rpc("create_family", { p_name: name || t("onboard.defaultName"), p_display_name: S.session.user.user_metadata?.display_name || "",
    p_week_start: w.start, p_weekend: w.weekend, p_timezone: w.tz, p_another: another }); if (error) throw error;
  await sb.from("family_members").update({ relation: rel }).eq("family_id", fid).eq("user_id", S.session.user.id);
  if (another) return openFamilyNow(fid);
  store.set("renameSeen", 1); S.renameDue = false;   // famille créée après la mise à jour : pas d'annonce (F00-06 CA4)
  store.set("idSeen", ID_VERSION);   // idem pour le message de la nouvelle icône (F15-07 CA4)
  store.set(famKey(S.session.user.id), fid);
  await enterParent();
};
// Code d'invitation faux, bloqué, trop court ou déjà membre : erreur sous le champ du code (R00-15) ; toute autre erreur reste au gestionnaire commun
const codeError = e => { if (!/SF:(bad_code|code_locked|already_member)/.test((e && e.message) || "")) throw e; fieldError($("#o-code"), errMsg(e)); };
// « Continuer » : lecture du droit sans consommer le code (ADR-69, F02-03 CA11), puis confirmation
A.joinFamily = async () => {
  const code = $("#o-code").value.trim(); if (code.length < 6) return fieldError($("#o-code"), t("pair.need6"));
  const { data, error } = await sb.rpc("peek_invite", { p_code: code });
  try { if (error) throw error; if (!data) throw new Error("SF:bad_code"); } catch (e) { return codeError(e); }   // le serveur répond « vide » pour un code faux (l'échec reste compté)
  const link = relLabel(data), name = famName({ name: data.family_name });
  openSheet(`<h2 tabindex="-1">${t("onboard.confirmTitle", { name: `<bdi>${esc(name)}</bdi>` })}</h2>${link ? `<p>${t("onboard.confirmLink", { link: `<bdi>${esc(link)}</bdi>` })}</p>` : ""}
    <p>${t("onboard.confirmRole", { role: t("role." + data.role) })}</p><p>${t(data.role === "helper" ? "onboard.permHelper" : "onboard.permParent")}</p>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">${t("btn.cancel")}</button><button class="btn" data-act="joinConfirm">${t("onboard.joinBtn")}</button></div>`);
  $("#sheet-title").focus();
  dlg.addEventListener("close", () => setTimeout(() => { const c = $("#o-code"); if (!dlg.open && c) c.focus(); }, 10), { once: true });   // annuler : retour au champ du code, code intact
};
A.joinConfirm = async () => {
  const code = $("#o-code").value.trim();
  const { data, error } = await sb.rpc("join_family", { p_code: code, p_display_name: ($("#o-dn") && $("#o-dn").value.trim()) || myMemberName() });
  closeSheet();
  try { if (error) throw error; if (!data) throw new Error("SF:bad_code"); } catch (e) { return codeError(e); }   // code devenu invalide entre les deux appels : échec compté, comme avant
  if (S.family) return openFamilyNow(data, "onboard.joined");   // R01-07 CA5 : la famille rejointe s'ouvre, l'autre reste
  store.set(famKey(S.session.user.id), data);
  await enterParent(); toast(t("onboard.joined"));
};
A.pair = async () => {
  const code = $("#p-code").value.trim(); if (code.length < 6) return fieldError($("#p-code"), t("pair.need6"));
  const { data, error } = await sb.rpc("child_pair", { p_code: code, p_label: null }); if (error) throw error;
  if (!data || data.error) throw new Error("SF:bad_code");   // EP-09 : code faux = réponse « error », pour que l'échec reste compté
  const ids = Array.isArray(data.child_ids) ? data.child_ids : [];
  clearChildStore(); store.set("childToken", data.token); store.del("pin"); store.del("pinH"); store.del("pinGuard");
  S.childNow = null; S.kidPick = null; S.kidSeq = [];
  if (ids.length > 1) {   // appareil commun : « Qui es-tu ? » ; la liste des enfants vient du serveur
    try { await loadKids(data.token, ids[0]); } catch (e) { clearChildStore(); throw e; }
  }
  S.screen = "child"; S.ctab = "today"; S.cs = null; render(); if (!kidsList()) await loadChild(null); celebrate(true);
  setTimeout(() => { if (S.screen === "child" && !dlg.open) A.cReminders({ ask: true }); }, 1800);   // v28 : rappels proposés une fois, sur le téléphone de l'enfant seulement
};

// Aujourd'hui (parent)
// Coches, validations et refus : écran changé tout de suite (instant), compteurs ajustés localement, retour arrière si le serveur refuse
const isDone = (c, rid, day) => c.routine_id === rid && c.day === day;
const earnStats = c => ({ pending_stars: -c.stars, pending_count: -1, earned: c.stars, done_count: 1 });
A.pToggle = async el => {
  const childId = el.dataset.child, rid = el.dataset.id, day = S.day;
  const cur = S.completions.find(c => isDone(c, rid, day));
  if (!cur) {
    const r = S.routines.find(x => x.id === rid), stars = r ? (effective(r, day) || r).stars : 0, me = S.session?.user.id;
    celebrate(false);
    return instant(() => { S.completions = [...S.completions, { child_id: childId, routine_id: rid, day, stars, source: "parent", validated_at: new Date().toISOString(), validated_by: me, created_by: me }]; bumpStats(childId, { earned: stars, done_count: 1 }); },
      async () => { const res = await sb.from("completions").insert({ family_id: S.family.id, child_id: childId, routine_id: rid, day, source: "parent" }); return res.error && res.error.code === "23505" ? {} : res; },
      ["x", "s"]);
  }
  if (!cur.validated_at) return A.validateOne({ dataset: { id: rid, day } });
  if (Date.now() - new Date(cur.validated_at).getTime() >= 5 * 60 * 1000) return toast(t("routine.alreadyValidated"), true);
  return instant(() => { S.completions = S.completions.filter(c => c !== cur); bumpStats(cur.child_id, { earned: -cur.stars, done_count: -1 }); },
    () => sb.from("completions").delete().eq("routine_id", rid).eq("day", day), ["x", "s"], t("routine.unchecked"));
};
A.validateOne = async el => {
  const { id, day } = el.dataset, now = new Date().toISOString(), me = S.session?.user.id;
  const cur = S.completions.find(c => isDone(c, id, day) && !c.validated_at); if (!cur) return;
  celebrate(false);
  return instant(() => { S.completions = S.completions.map(c => c === cur ? { ...c, validated_at: now, validated_by: me } : c); bumpStats(cur.child_id, earnStats(cur)); },
    () => sb.from("completions").update({ validated_at: now }).eq("routine_id", id).eq("day", day).is("validated_at", null), ["x", "s"], t("validate.done"));
};
A.refuseOne = async el => {
  const { id, day } = el.dataset;
  const cur = S.completions.find(c => isDone(c, id, day) && !c.validated_at); if (!cur) return;
  return instant(() => { S.completions = S.completions.filter(c => c !== cur); bumpStats(cur.child_id, { pending_stars: -cur.stars, pending_count: -1 }); },
    () => sb.from("completions").delete().eq("routine_id", id).eq("day", day).is("validated_at", null), ["x", "s"], t("validate.refused"));
};
A.validateAll = async () => {
  const now = new Date().toISOString(), me = S.session?.user.id, pend = pendingOf(); if (!pend.length) return;   // F05-03 CA9 : l'enfant affiché seulement
  const ids = [...new Set(pend.map(c => c.child_id))];
  celebrate(true);
  return instant(() => { S.completions = S.completions.map(c => c.validated_at || !ids.includes(c.child_id) ? c : { ...c, validated_at: now, validated_by: me }); pend.forEach(c => bumpStats(c.child_id, earnStats(c))); },
    () => sb.from("completions").update({ validated_at: now }).eq("family_id", S.family.id).in("child_id", ids).is("validated_at", null), ["x", "s"], t("validate.allDone"));
};
A.toggleAuto = async el => {
  const v = el.checked;
  const { error } = await sb.from("families").update({ auto_validate: v }).eq("id", S.family.id);
  if (error) { el.checked = !v; throw error; }
  S.autoValidate = v; toast(v ? t("validate.autoEnabled") : t("validate.manualOnly"));
};

// Jardin
function bloomCeremony(f) {
  const c = S.cs ? S.cs.child : null;
  const nm = SP[f.species] ? spName(f.species) : t("bloom.yourFlower");
  openSheet(`<div class="center"><h2>${t("bloom.title")}</h2><div class="stage-box">${stageSVG(13, f.species, c ? kidVar(c.color) : "var(--kid-1)", nm, f.grade)}</div>
    <p class="grade">${GRADE_NAME[f.grade]}</p><p>${t("bloom.text", { name: esc(nm), season: SEASON_NAME[f.season] })}</p>
    <div class="sheet-actions mid"><button class="btn" data-act="closeSheet">${t("bloom.see")}</button></div></div>`);
  celebrate(f.grade >= 2); S.ctab = "garden"; render();
}
// Badges en plus avec le Premium (côté parent uniquement)
function badgeTeaser(c) {
  if (isPremium()) return "";
  const v = viewFor(c), free = BADGES.filter(b => FREE_BADGE(b.k)), got = free.filter(b => hasBadge(v, b)).length, more = BADGES.length - free.length;
  return `<button class="teaser" data-act="upsell" data-key="badges" data-n="${more}"><span aria-hidden="true">${ic("tab.badges")}</span><span><b>${t("premium.badges.title", { n: more })}</b><small>${t("premium.badgesGot", { n: got, total: free.length, name: esc(c.name) })}</small></span></button>`;
}
A.showGarden = el => {
  const c = S.children.find(k => k.id === el.dataset.id), gd = S.gardens[c.id]; if (!gd) return;
  const n = gardenNow(gd), se = seasonOfISO(gd.today), yr = gardenYearOfISO(gd.today), fl = gd.flowers || [];
  openSheet(`<h2>${t("garden.gardenOf", { name: esc(c.name) })}</h2>
    <div class="scene narrow">${stageSVG(n.stage, n.species, kidVar(c.color))}<p>${n.waiting ? t("garden.firstFromDot", { date: fmtLong(n.start) }) : t("garden.status", { stage: STAGE_NAME[n.stage], d: n.dayIdx, len: n.len, n: n.good, date: fmtLong(n.end) })}</p></div>
    ${dots14(gd)}
    <h3 class="grp">${t("garden.bedOf", { season: SEASON_NAME[se] })}</h3><div class="scene">${parterreSVG(se, fl.filter(f => f.season === se && f.garden_year === yr), true)}</div>
    ${isPremium() ? `<h3 class="grp">${t("garden.gardenYear", { year: yr })}</h3><div class="scene">${gardenSVG(c.name, yr, fl.filter(f => f.garden_year === yr), { season: se })}</div>`
      : `<button class="teaser" data-act="upsell" data-key="garden" data-n="${fl.filter(f => f.garden_year === yr).length}" data-y="${esc(yr)}"><span aria-hidden="true">${ic("tab.garden")}</span><span><b>${t("premium.garden.title", { n: fl.filter(f => f.garden_year === yr).length, year: yr })}</b><small>${t("premium.tag")}</small></span></button>`}
    ${badgeTeaser(c)}
    <div class="sheet-actions"><button class="btn" data-act="closeSheet">${t("btn.close")}</button></div>`);
};
A.showYear = el => {
  const y = el.dataset.y, fl = (S.cs.garden.flowers || []).filter(f => f.garden_year === y);
  openSheet(`<h2>${t("kid.myGarden", { year: esc(y) })}</h2><div class="scene">${gardenSVG(S.cs.child.name, y, fl, null)}</div><p>${t("garden.yearCount", { n: fl.length, big: fl.filter(f => f.grade === 3).length })}</p><div class="sheet-actions"><button class="btn" data-act="closeSheet">${t("btn.close")}</button></div>`);
};
/* Pauses (v27) : modifiables comme une période. Une pause commencée (premier jour passé) et créée il y a plus
   de 24 h ne se supprime plus : son premier jour est figé, « Arrêter » fixe son dernier jour à hier.
   Même règle côté serveur (déclencheur pauses_check, code SF:pause_started). */
const pauseGrace = p => !p.created_at || Date.now() - Date.parse(p.created_at) < 864e5;
const pauseLocked = p => p.start_day < todayISO() && !pauseGrace(p);
const reasonSelect = cur0 => { const cur = cur0 === "sick" ? "rest" : cur0; return `<label class="f">${t("pause.reason")}<select id="pz-why">${PAUSE_REASONS.map(k => `<option value="${k}" ${k === cur ? "selected" : ""}>${t("pause.r." + k)}</option>`).join("")}${cur && !PAUSE_REASONS.includes(cur) ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : ""}</select></label>`; };
A.cAnyway = () => { S.kidAnyway = todayISO(); render(); };
A.newPause = () => {
  const td = todayISO();
  openSheet(`<h2>${ic("st.pause")} ${t("pause.new")}</h2><p class="muted">${t("pause.during")}</p>
    <div class="f"><span id="pz-kids-l">${t("family.children")}</span><ul class="tpl" id="pz-kids" role="group" aria-labelledby="pz-kids-l">${S.children.map(c => `<li><label><input type="checkbox" value="${c.id}" checked> ${icFor("child", c.emoji)} ${esc(c.name)}</label></li>`).join("")}</ul></div>
    <div class="f two"><label>${t("pause.from")}<input type="date" id="pz-from" value="${td}"></label><label>${t("pause.to")}<input type="date" id="pz-to" value="${addDays(td, 6)}"></label></div>
    ${reasonSelect("rest")}
    <div class="sheet-actions"><button class="btn" data-act="savePause">${t("btn.save")}</button></div>`);
};
A.savePause = async () => {
  const ids = $$(".tpl input:checked", dlg).map(i => i.value), a = $("#pz-from").value, b = $("#pz-to").value;
  if (!ids.length) return listError($("#pz-kids"), t("pause.needChild"));
  if (!a || !b || b < a) return fieldError($("#pz-to"), t("pause.badDates"));
  const { error } = await sb.from("pauses").insert(ids.map(id => ({ family_id: S.family.id, child_id: id, start_day: a, end_day: b, reason: $("#pz-why").value })));
  if (error) throw error; closeSheet(); await reloadParent(t("pause.saved"), ["pz"]);
};
// Modifier : dates (premier jour figé si la pause est verrouillée) et motif ; arrêter ou supprimer
A.editPause = el => {
  const p = (S.pauses || []).find(x => x.id === el.dataset.id); if (!p) return;
  const c = S.children.find(k => k.id === p.child_id) || { emoji: "", name: "" }, td = todayISO(), locked = pauseLocked(p);
  const help = locked ? t("pause.lockedHelp") : p.start_day < td ? t("pause.graceHelp") : "";
  openSheet(`<h2>${ic("st.pause")} ${t("pause.edit")}</h2><p class="muted">${icFor("child", c.emoji) + " " + esc(c.name)}${t("sep")}${t("pause.state." + holState(p))}</p>
    ${help ? `<p class="muted small">${help}</p>` : ""}
    <div class="f two"><label>${t("pause.from")}<input type="date" id="pz-from" value="${p.start_day}" ${locked ? "disabled" : ""}></label><label>${t("pause.to")}<input type="date" id="pz-to" value="${p.end_day}" ${locked ? `min="${addDays(td, -1)}"` : ""}></label></div>
    ${reasonSelect(p.reason)}
    <div class="actions"><button class="btn sm ghost danger" data-act="${locked ? "stopPause" : "delPause"}" data-id="${p.id}">${locked ? t("pause.stop") : t("btn.delete")}</button></div>
    <div class="sheet-actions"><button class="btn" data-act="savePauseEdit" data-id="${p.id}">${t("btn.save")}</button></div>`);
};
A.savePauseEdit = async el => {
  const p = (S.pauses || []).find(x => x.id === el.dataset.id); if (!p) return closeSheet();
  const locked = pauseLocked(p), a = locked ? p.start_day : $("#pz-from").value, b = $("#pz-to").value;
  if (!a || !b || b < a) return fieldError($("#pz-to"), t("pause.badDates"));
  if (locked && b < addDays(todayISO(), -1) && b < p.end_day) return fieldError($("#pz-to"), t("pause.endTooEarly"));
  const { error } = await sb.from("pauses").update({ start_day: a, end_day: b, reason: $("#pz-why").value }).eq("id", p.id);
  if (error) throw error; closeSheet(); await reloadParent(t("pause.saved"), ["pz"]);
};
// Arrêter : dernier jour = hier ; les jours déjà en pause restent neutres
A.stopPause = async el => {
  const p = (S.pauses || []).find(x => x.id === el.dataset.id); if (!p) return;
  const c = S.children.find(k => k.id === p.child_id) || { name: "" }, y = addDays(todayISO(), -1);
  if (!await confirmSheet(t("pause.stopTitle"), t("pause.stopText", { name: c.name, date: fmtLong(y) }), t("pause.stop"), true)) return A.editPause(el);
  const { error } = await sb.from("pauses").update({ end_day: y }).eq("id", p.id); if (error) throw error;
  await reloadParent(t("pause.stopped"), ["pz"]);
};
A.delPause = async el => {
  if (!await confirmSheet(t("pause.delTitle"), t("pause.delText"), t("btn.delete"), true)) return A.editPause(el);
  const { error } = await sb.from("pauses").delete().eq("id", el.dataset.id); if (error) throw error;
  await reloadParent(t("pause.deleted"), ["pz"]);
};
