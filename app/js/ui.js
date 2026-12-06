"use strict";
/* SoisFier : Feuille, dialogues, célébration, rendu, connexion, membres */
/* ================= Feuille / dialogues ================= */
const dlg = $("#sheet");
// DT00-19 : la fenêtre est nommée par son titre (traduit), « Fenêtre » seulement à défaut de titre
function nameSheet() {
  const h = dlg.querySelector("h1,h2,h3");
  if (h) { h.id = "sheet-title"; dlg.setAttribute("aria-labelledby", "sheet-title"); dlg.removeAttribute("aria-label"); }
  else { dlg.removeAttribute("aria-labelledby"); dlg.setAttribute("aria-label", t("dialog")); }
}
let opener = null, openerSel = "";   // DT00-24 : le focus revient à l'élément qui a ouvert la fenêtre ; un rendu en arrière-plan peut le remplacer, on le retrouve par son action (et son id)
// Safari ne donne pas le focus au bouton touché, et un clic par script non plus : on retient le dernier élément à action touché (5 s) comme déclencheur de repli
let lastAct = null;
document.addEventListener("click", e => { const el = e.target.closest && e.target.closest("[data-act]"); if (el) lastAct = { el, at: Date.now() }; }, true);
function openSheet(html) { if (!dlg.open) { opener = document.activeElement; if ((!opener || opener === document.body || opener === $("#app")) && lastAct && Date.now() - lastAct.at < 5000 && document.contains(lastAct.el)) opener = lastAct.el; const d = opener && opener.dataset; openerSel = d && d.act ? `[data-act="${d.act}"]` + (d.id ? `[data-id="${d.id}"]` : "") : ""; } dlg.innerHTML = `<div class="sheet-in">${html}</div>`; nameSheet(); if (!dlg.open) dlg.showModal(); const f = dlg.querySelector("input:not([type=checkbox]),select"); if (f && f.dataset.autofocus !== undefined) f.focus(); }
function closeSheet() { if (dlg.open) dlg.close(); }
dlg.addEventListener("close", () => {
  let o = opener; const sel = openerSel; opener = null;
  const back = () => { if (dlg.open) return false; if (o && !document.contains(o) && sel) o = $("#app " + sel); if (o && o !== document.body && document.contains(o)) { o.focus(); return true; } return false; };
  setTimeout(() => {
    if (dlg.open) return;
    if (!back()) { const a = $("#app"); a.setAttribute("tabindex", "-1"); a.focus({ preventScroll: true }); }
    // un rendu juste après la fermeture recrée le bouton et perd le focus : on le rend une fois, tant que l'utilisateur n'a rien focalisé d'autre
    if (!sel) return; const ob = new MutationObserver(() => { const b = document.activeElement; if (!b || b === document.body || b === $("#app")) back(); }); ob.observe($("#app"), { childList: true, subtree: true }); setTimeout(() => ob.disconnect(), 1000);
  }, 0);
});
dlg.addEventListener("click", e => { if (e.target === dlg) closeSheet(); });
function confirmSheet(title, text, okLabel, danger = false) {
  return new Promise(res => {
    openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="sheet-actions"><button class="btn ghost" id="c-no">${t("btn.cancel")}</button><button class="btn ${danger ? "danger" : ""}" id="c-yes">${esc(okLabel)}</button></div>`);
    $("#c-no").onclick = () => { closeSheet(); res(false); };
    $("#c-yes").onclick = () => { closeSheet(); res(true); };
    dlg.addEventListener("close", () => res(false), { once: true });
  });
}

/* ================= Célébration ================= */
let audioCtx = null;
function chime(big) {
  if (store.get("sound", true) === false) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = big ? [523, 659, 784, 1047] : [659, 988];
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * .09;
      o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .4);
    });
  } catch {}
}
function celebrate(big = false) {
  chime(big);
  if (navigator.vibrate) navigator.vibrate(big ? [60, 40, 60] : 40);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"); c.id = "confetti"; document.body.appendChild(c);
  const dpr = window.devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const x = c.getContext("2d"); x.scale(dpr, dpr);
  const cs = getComputedStyle(document.documentElement), cols = ["--accent", "--kid-2", "--kid-1", "--kid-3", "--ill-pink"].map(k => cs.getPropertyValue(k).trim());   // couleurs du thème lues sur la page (un canvas ne lit pas var())
  const P = Array.from({ length: big ? 130 : 55 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45, vx: (Math.random() - .5) * 9, vy: -Math.random() * 11 - 4,
    r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: cols[(Math.random() * cols.length) | 0]
  }));
  const t0 = performance.now();
  (function frame(now) {
    const k = (now - t0) / 1600; x.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach(p => { p.vy += .32; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.globalAlpha = Math.max(0, 1 - k); x.fillStyle = p.c; x.beginPath(); x.ellipse(0, 0, p.r, p.r * .55, 0, 0, Math.PI * 2); x.fill(); x.restore(); });
    if (k < 1) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

/* ================= Rendu ================= */
function render() {
  const s = S.screen;
  if (s === "loading") app.innerHTML = `<div class="loading">${plantSVG(1)}</div>`;
  else if (s === "auth") renderAuth();
  else if (s === "pair") renderPair();
  else if (s === "onboard") renderOnboard();
  else if (s === "parent") renderParent();
  else if (s === "child") renderChild();
  else if (s === "error") app.innerHTML = `<main class="wrap"><div class="card center"><h2>${t("error.title")}</h2><p>${esc(S.err)}</p><button class="btn" data-act="reload">${t("btn.retry")}</button></div></main>`;
}

/* ---------- Langue et aide ---------- */
// F00-06 : fenêtre « SoisFier devient … », une seule fois par appareil ; fermée par « Compris », Échap ou un clic à côté (repère local, rien en base)
function maybeRename() {
  if (!S.renameDue || S.screen !== "parent" || dlg.open) return;
  S.renameDue = false;
  openSheet(`<h2 id="rn-t" tabindex="-1">${t("rename.title")}</h2><p>${t("rename.text")}</p><div class="sheet-actions"><a class="btn ghost" href="${guideHref()}#rename" target="_blank" rel="noopener">${t("rename.guide")}</a><button class="btn" id="rn-ok">${t("rename.ok")}</button></div>`);
  dlg.addEventListener("close", () => store.set("renameSeen", 1), { once: true });
  $("#rn-ok").onclick = closeSheet; dlg.querySelector("h2").focus();
}
const guideHref = () => curLang() === "fr" ? PATHS.guide : `${PATHS.guide}${curLang()}/`;
const langBtn = () => `<button class="lang-btn" data-act="pickLang" aria-label="${t("lang.title")}">${ic("ui.lang")}</button>`;
const topButtons = (help = true) => `<div class="help-float">${langBtn()}${help ? `<a class="help" href="${guideHref()}" aria-label="${t("help")}">?</a>` : ""}</div>`;

/* ---------- Connexion ---------- */
// DT02-09 (F02-03 CA10) : prénom proposé en rejoignant une autre famille = celui de la famille ouverte (modifiable), à défaut celui du compte
const myMemberName = () => { const me = (S.members || []).find(m => m.user_id === S.session?.user?.id); return (me && me.display_name) || S.session?.user?.user_metadata?.display_name || ""; };
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (S.screen === "auth" || (S.screen === "parent" && S.tab === "family")) render(); });
// F15-07, R15-08 : « Mettre à jour le nom et l'icône », une fois par appareil et par identité (repère local, rien en base) ; ID_VERSION + 1 à chaque nouvelle icône ou nouveau nom
const ID_VERSION = 2;
const idCanShow = () => S.screen === "parent" && matchMedia("(display-mode: standalone)").matches && (navigator.userAgentData ? navigator.userAgentData.platform === "Android" : /Android/i.test(navigator.userAgent));
const idUpdateDue = () => idCanShow() && store.get("idSeen", 0) < ID_VERSION;
window.addEventListener("appinstalled", () => store.set("idSeen", ID_VERSION));   // installation faite depuis la page (réinstallation du pas à pas comprise) : déjà la nouvelle icône
function idUpdateSheet() {
  const addr = new URL("./", location.href).href;
  openSheet(`<h2 tabindex="-1">${t("idupd.title")}</h2><p class="muted">${t("idupd.intro")}</p>
    <ol start="0" class="idu">
      <li>${t("idupd.s0")}</li>
      <li>${t("idupd.s1")}<p class="idu-addr"><bdi dir="ltr" id="idu-url">${esc(addr)}</bdi></p><button class="btn sm ghost" data-act="copyAddr">${t("idupd.copy")}</button> <span id="idu-msg" role="status" class="muted small"></span></li>
      <li>${t("idupd.s2")}</li><li>${t("idupd.s3")}</li><li>${t("idupd.s4")}</li><li>${t("idupd.s5")}</li><li>${t("idupd.s6")}</li>
    </ol>
    <div class="sheet-actions"><a class="btn ghost" href="${guideHref()}#rename-android" target="_blank" rel="noopener">${t("idupd.guide")}</a><button class="btn" data-act="closeSheet">${t("btn.close")}</button></div>`);
  dlg.querySelector("h2").focus();
}
const installBtn = () => installEvt ? `<button class="btn ghost wide" data-act="install">${t("auth.install")}</button>` : "";
function renderAuth() {
  const m = S.authMode;
  app.innerHTML = `<main class="wrap auth">${topButtons()}
    <div class="auth-hero">${plantSVG(4, "var(--kid-2)", t("app.name"))}<h1>${t("app.name")}</h1><p>${t("auth.tagline")}</p></div>
    <div class="seg wide" role="tablist">
      <button role="tab" aria-selected="${m === "login"}" class="${m === "login" ? "on" : ""}" data-act="authMode" data-v="login">${t("auth.login")}</button>
      <button role="tab" aria-selected="${m === "signup"}" class="${m === "signup" ? "on" : ""}" data-act="authMode" data-v="signup">${t("auth.signup")}</button>
    </div>
    ${S.authMsg ? `<p class="rp-warn" role="status">${ic("ui.alert")} ${t(S.authMsg)}</p>` : ""}
    <form class="card" novalidate>
      ${m === "signup" ? `<label class="f">${t("auth.firstName")}<input id="a-name" autocomplete="given-name" maxlength="40"></label>` : ""}
      <label class="f">${t("auth.email")}<input id="a-email" type="email" autocomplete="email" inputmode="email" required value="${esc(store.get("lastEmail", ""))}"></label>
      <label class="f">${t("auth.password")}<input id="a-pass" type="password" minlength="6" autocomplete="${m === "signup" ? "new-password" : "current-password"}" required></label>
      <button class="btn wide" data-act="${m === "signup" ? "signup" : "login"}">${m === "signup" ? t("auth.createAccount") : t("auth.connect")}</button>
      ${m === "login" ? `<p class="center"><button class="link" data-act="forgot">${t("auth.forgot")}</button></p>` : ""}
    </form>
    <div class="card alt"><p>${t("auth.childPhone")}</p><button class="btn ghost wide" data-act="goPair">${t("auth.haveCode")}</button></div>
    ${installBtn()}
  </main>`;
}
function renderPair() {
  app.innerHTML = `<main class="wrap auth">${topButtons(false)}<div class="auth-hero">${plantSVG(0)}<h1>${t("pair.title")}</h1><p>${t("pair.where")}</p></div>
    <form class="card" novalidate><label class="f">${t("pair.code")}<input id="p-code" class="pin" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <button class="btn wide" data-act="pair">${t("pair.connect")}</button></form>
    <p class="center"><button class="link" data-act="toAuth">${t("btn.back")}</button></p></main>`;
}
function renderOnboard() {
  if (!S.wk) S.wk = detectWeek();
  const another = !!S.family && S.onboardBack, limit = familyLimitReached();   // F01-04 CA8, CA9
  app.innerHTML = `<main class="wrap auth">${topButtons()}<div class="auth-hero">${plantSVG(1)}<h1>${t("onboard.welcome")}</h1><p>${t("onboard.intro")}</p></div>
    ${limit ? `<div class="card"><h2>${t("onboard.create")}</h2><p role="status">${t("srv.family_limit")}</p></div>` : `<form class="card" novalidate><h2>${t("onboard.create")}</h2><label class="f">${t("onboard.familyName")}<input id="o-name" placeholder="${t("onboard.familyPlaceholder")}" maxlength="40"></label><label class="f">${t("onboard.iAm")}<select id="o-rel">${RELATIONS().map(k => `<option value="${k}">${t("rel." + k)}</option>`).join("")}</select></label>
    <p class="muted small"><span id="o-week">${esc(weekSummary(S.wk))}</span> <button type="button" class="link" data-act="editWeek" data-mode="onboard">${t("btn.edit")}</button></p>
    <button class="btn wide" data-act="createFamily">${t("btn.create")}</button></form>`}
    <form class="card" novalidate><h2>${t("onboard.join")}</h2><label class="f">${t("onboard.yourName")}<input id="o-dn" maxlength="40" value="${esc(myMemberName())}" autocomplete="off"></label><label class="f">${t("onboard.inviteCode")}<input id="o-code" class="pin" maxlength="6" autocapitalize="characters" autocomplete="off" aria-describedby="o-code-h"></label><p class="muted small" id="o-code-h">${t("onboard.joinInfo")}</p>
    <button class="btn ghost wide" data-act="joinFamily">${t("onboard.continueBtn")}</button></form>
    <p class="center">${another ? `<button class="link" data-act="backFromOnboard">${t("btn.back")}</button> ` : ""}<button class="link" data-act="logout">${t("btn.logout")}</button></p></main>`;
}

/* ---------- Membres ---------- */
// Liens de parenté (v29) : enregistrés en texte, la base en déduit une clé (family_members.relation_key) traduite à l'affichage.
// Liste propre à chaque langue : l'arabe distingue oncle et tante côté père (عمّو, عمّتو) et côté mère (خالو, خالتو).
const REL_KEYS = { ar: ["dad", "mom", "grandpa", "grandma", "uncle_p", "uncle_m", "aunt_p", "aunt_m", "godfather", "godmother", "nanny"],
  def: ["dad", "mom", "grandpa", "grandma", "uncle", "aunt", "godfather", "godmother", "nanny"] };
const RELATIONS = () => REL_KEYS[curLang()] || REL_KEYS.def;
const relLabel = m => m ? (m.relation_key ? t("rel." + m.relation_key) : m.relation) : "";
const isParent = () => !S.me || S.me.role !== "helper";
