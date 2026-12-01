"use strict";
/* SoisFier : Démarrage */
/* ================= Démarrage ================= */
// PI00-01 (DEC-15, ADR-67) : erreurs de l'application envoyées à la base (message, pile, version, navigateur) ; jamais de texte saisi ; 5 au plus par ouverture ; rien hors ligne
let loggedErrors = 0;
function logErr(message, stack) {
  try {
    if (!sb || !navigator.onLine || loggedErrors >= 5 || /Failed to fetch|NetworkError|Load failed/i.test(String(message))) return;
    loggedErrors++;
    sb.rpc("log_error", { p_message: String(message || "").slice(0, 500), p_stack: String(stack || "").slice(0, 1500), p_version: S.version || "", p_agent: navigator.userAgent.slice(0, 150) }).then(() => {}, () => {});
  } catch {}
}
window.addEventListener("error", e => logErr(e.message, e.error && e.error.stack));
window.addEventListener("unhandledrejection", e => logErr(e.reason && e.reason.message || e.reason, e.reason && e.reason.stack));
window.addEventListener("online", () => { flushQueue(); flushUnpair(); if (S.screen === "parent" && S.offline) enterParent(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  flushUnpair();
  if (S.screen === "child") { flushQueue().then(loadChild); }
  else if (S.screen === "parent" && S.family) {
    // DT15-01 : retour après minuit : on revient au jour en cours, sauf si l'adulte avait choisi un autre jour
    const nt = todayISO(); if (S.lastToday && S.lastToday !== nt && S.day === S.lastToday) S.day = nt; S.lastToday = nt;
    if (S.day > nt) S.day = nt; loadParent().then(render).catch(() => {}); }   // loadParent : une famille perdue ouvre une autre famille (R01-07 CA3)
});
// EP-14 (F01-12, ADR-39) : la base ferme une session trop ancienne ; une déconnexion non demandée ramène à la connexion avec un message, sauf sur l'écran enfant (qui n'en dépend pas)
function sessionLost() {
  ["parentCache", "pushOn", "pushFamily", "hereSync"].forEach(k => store.del(k));
  Object.assign(S, { session: null, family: null, families: [], children: [], routines: [], tab: "today", wk: null, authMsg: "auth.sessionExpired", screen: "auth" });
  closeSheet(); render();
}
if (sb) sb.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT" && !S.loggingOut && S.session && S.screen !== "child") return sessionLost();
  if (event === "PASSWORD_RECOVERY") {
    S.session = session;
    setTimeout(async () => {
      await I18N.ready;
      openSheet(`<h2>${t("auth.newPassword")}</h2><label class="f">${t("auth.passwordMin")}<input id="np" type="password" minlength="6" autocomplete="new-password"></label><div class="sheet-actions"><button class="btn" data-act="savePass">${t("btn.save")}</button></div>`);
    }, 300);
  }
});
A.savePass = async () => {
  const p = $("#np").value; if (p.length < 6) return fieldError($("#np"), t("auth.min6"));
  const { error } = await sb.auth.updateUser({ password: p }); if (error) throw error;
  closeSheet(); toast(t("auth.passwordChanged")); await enterParent();
};

// Mise à jour (v28c) : vérifiée à l'ouverture et à chaque retour dans l'app ; quand la nouvelle version prend la main,
// l'app se recharge une fois (après la fermeture d'une fenêtre ouverte, pour ne rien perdre d'une saisie ou d'un défi chrono).
function swSetup() {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker, had = !!sw.controller;
  let reloading = false;
  const askVersion = () => { if (sw.controller) sw.controller.postMessage("version"); };
  sw.addEventListener("message", e => { if (e.data && e.data.version) { S.version = e.data.version.replace(/^(apercu-)?soisfier-/, ""); if (S.screen === "parent" && S.tab === "family") render(); } });
  sw.addEventListener("controllerchange", () => {
    if (!had) return askVersion();   // première installation : rien à recharger
    if (reloading) return; reloading = true;
    const go = () => { if (dlg.open) return dlg.addEventListener("close", () => setTimeout(go, 50), { once: true }); location.reload(); };
    go();
  });
  sw.register("sw.js", { updateViaCache: "none" }).then(reg => {
    const check = () => reg.update().catch(() => {});
    check();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  }).catch(() => {});
  askVersion();
}
// Message gardé à travers un rechargement complet (famille rejointe)
function flashToast() { const f = store.get("flash"); if (f) { store.del("flash"); toast(t(f), false, f === "acct.famGone"); } }
async function boot() {
  swSetup();
  // F00-06 : annonce du nouveau nom, une fois par appareil, côté adulte d'un téléphone déjà utilisé ; sinon repère posé sans fenêtre (CA3, CA4)
  S.renameDue = !store.get("renameSeen") && !store.get("childToken") && (store.get("lang") != null || store.get("parentCache") != null);
  if (!store.get("renameSeen") && !S.renameDue) store.set("renameSeen", 1);
  await Promise.all([loadI18n(), loadIcons()]);   // textes et dessins avant le premier écran (EP-15)
  pinMigrate(); flushUnpair();   // ancien code parent converti en empreinte ; retraits d'appareil restés en attente
  if (!sb) { S.screen = "error"; S.err = CFG_OK ? t("error.noService") : t("error.noConfig"); return render(); }
  if (store.get("childToken")) {
    S.screen = "child"; S.childNow = null;   // appareil commun : toujours « Qui es-tu ? » à l'ouverture (R03-10)
    S.cs = kidsList() ? null : store.get("childCache"); S.kidPick = null; S.kidSeq = []; clearToast(); render();
    await flushQueue();
    if (kidsList() && await syncKids(store.get("childToken")) === false) return;   // appareil commun : liste à jour, déconnexion vue
    await loadChild(null); return;
  }
  const { data } = await sb.auth.getSession();
  S.session = data.session; if (S.session && S.session.user.email) store.set("lastEmail", S.session.user.email);
  if (!S.session) { S.screen = "auth"; render(); introFromLink(); return; }
  await enterParent(); introFromLink(); flashToast();
}
boot();
