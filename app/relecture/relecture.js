"use strict";
/* Page de relecture des traductions (EP-19 ; ADR-76 à ADR-79, ADR-80). Page en français seulement (R13-07) : les textes de la page sont ici, pas dans app/i18n.
   Rendu : textContent et éléments créés, jamais de HTML venu des fichiers ou de la base. Code de relecture : après # (jamais envoyé au site). */
(() => {
const LANG = (location.pathname.match(/\/relecture\/([a-z]{2,3})\/?(?:index\.html)?$/) || [])[1];
const RTL = new Set(["ar", "he", "fa", "ur"]);
const VAR = /\{\w+\}/g, PL = new Set(["zero", "one", "two", "few", "many", "other"]), SHOW = 40;
const root = document.getElementById("rv");
const CODE = ((location.hash.match(/^#c=([A-Za-z0-9]{10,64})$/) || [])[1] || "").toUpperCase();

/* ---------- petits outils ---------- */
const el = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (let [k, v] of Object.entries(attrs || {})) { if (k.startsWith("aria-") && typeof v === "boolean") v = String(v);   // aria-pressed="false" doit rester écrit
    if (v === false || v == null) continue; if (k === "text") e.textContent = v; else if (k === "class") e.className = v; else e.setAttribute(k, v === true ? "" : v); }
  for (const k of kids) if (k != null) e.append(k);
  return e;
};
const isObj = x => x && typeof x === "object" && !Array.isArray(x);
const norm = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const plural = (n, one, many) => n + " " + (n > 1 ? many : one);
let toastT;
function toast(msg, err) { const t = document.getElementById("toast"); t.textContent = msg; t.className = "show" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => { t.className = ""; }, 5000); }
function withVars(text) {   // texte en éléments : les {variables} sont mises en évidence
  const f = document.createDocumentFragment(); let i = 0;
  for (const m of text.matchAll(VAR)) { if (m.index > i) f.append(text.slice(i, m.index)); f.append(el("span", { class: "var", text: m[0] })); i = m.index + m[0].length; }
  if (i < text.length) f.append(text.slice(i));
  return f;
}
const vars = s => (String(s || "").match(VAR) || []).sort();
function varsWarning(fr, text) {
  const a = vars(fr), b = vars(text), miss = a.filter(v => { const i = b.indexOf(v); if (i < 0) return true; b.splice(i, 1); return false; });
  if (!miss.length && !b.length) return "";
  return "Les mots entre accolades ne sont pas les mêmes que dans le français" + (miss.length ? " ; il manque " + miss.join(", ") : "") + (b.length ? " ; en trop : " + b.join(", ") : "") + ".";
}
async function shortHash(s) {
  try { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].slice(0, 6).map(b => b.toString(16).padStart(2, "0")).join(""); }
  catch { let h = 5381; for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(16).padStart(12, "0"); }
}

/* ---------- accès au serveur (deux fonctions, aucune session) ---------- */
async function rpc(fn, body) {
  const h = { "Content-Type": "application/json", apikey: RCFG.key };
  if (RCFG.key.startsWith("eyJ")) h.Authorization = "Bearer " + RCFG.key;
  let r;
  try { r = await fetch(`${RCFG.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(body), cache: "no-store" }); }
  catch { throw { net: true }; }
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok) { const m = (j && j.message) || ""; if (m.includes("SF:code_locked")) throw { locked: parseInt(m.split(":").pop(), 10) || 15 }; throw { net: r.status >= 500 || r.status === 429, http: r.status }; }
  return j;
}
const getJSON = async u => { let r; try { r = await fetch(u, { cache: "no-store" }); } catch { throw { net: true }; } if (!r.ok) throw { http: r.status }; return r.json(); };
const getDoc = async u => { let r; try { r = await fetch(u, { cache: "no-store" }); } catch { throw { net: true }; } if (!r.ok) throw { http: r.status }; return new DOMParser().parseFromString(await r.text(), "text/html"); };

/* ---------- phrases à relire (R13-11) ---------- */
function* appRows(f, x, p = "") {   // même découpage que tools/i18n/review.py (rows)
  const pl = o => isObj(o) && Object.keys(o).length && Object.keys(o).every(k => PL.has(k));
  if (pl(x) && !isObj(f)) f = { other: f };
  if (pl(f)) { const xd = isObj(x) ? x : { other: x }; for (const [c, v] of Object.entries(xd)) yield [p, c, f[c] ?? f.other, v]; }
  else if (isObj(f)) { for (const k of Object.keys(f)) yield* appRows(f[k], isObj(x) ? x[k] : undefined, p ? p + "." + k : k); }
  else if (Array.isArray(f)) { for (let i = 0; i < f.length; i++) yield* appRows(f[i], Array.isArray(x) ? x[i] : undefined, `${p}[${i + 1}]`); }
  else yield [p, "", f, x];
}
const GUIDE_TIPS = "Astuces du jour", GUIDE_REM = "Messages de rappel";
function guideBlocks(doc) {
  const blocks = new Map(), titles = new Map();
  doc.querySelectorAll("[data-r]").forEach(e => { const c = e.cloneNode(true); c.querySelectorAll("ul,ol,.num,svg").forEach(n => n.remove()); blocks.set(e.dataset.r, norm(c.textContent)); });
  doc.querySelectorAll("section.part").forEach(s => { const h = s.querySelector("h2"); if (!h) return; const c = h.cloneNode(true); c.querySelectorAll(".num,svg").forEach(n => n.remove()); titles.set(s.id, norm(c.textContent)); });
  return { blocks, titles };
}
function buildCards(D) {
  const cards = [], scr = (D.ecrans && D.ecrans.ecrans) || {}, def = (D.ecrans && D.ecrans.defaut) || "Général";
  const add = (kind, key, form, screen, fr, tr, label) => cards.push({ id: `${kind}\u0001${key}\u0001${form}`, kind, key, form, screen, fr: fr == null ? "" : String(fr), tr: tr == null ? null : String(tr), label });
  for (const [k, form, f, x] of appRows(D.fr, D.xx)) if (typeof f === "string") add("app", k, form, scr[k.split(".")[0].split("[")[0]] || def, f, typeof x === "string" ? x : null, k + (form ? ` [${form}]` : ""));
  const n = Math.max(D.tipsFr.length, D.tips.length);
  for (let i = 0; i < n; i++) add("tip", String(i + 1), "", GUIDE_TIPS, D.tipsFr[i], D.tips[i], `Astuce n° ${i + 1}`);
  const rf = D.rappels.fr || {}, rx = D.rappels[LANG] || {};
  for (const k of Object.keys(rf)) add("reminder", k, "", GUIDE_REM, rf[k], rx[k], `Rappel : ${k}`);
  if (D.gfr) for (const [r, t] of D.gfr.blocks) add("guide", r, "", "Guide : " + (D.gfr.titles.get(r.split("-")[0]) || r.split("-")[0]), t, D.gx ? D.gx.blocks.get(r) : null, `Guide, repère ${r}`);
  return cards;
}

/* ---------- état : relectures du serveur + file locale (R13-12, R13-15) ---------- */
let CARDS = [], BYID = new Map(), REC = new Map(), QUEUE = [], QKEY = "", SEQ = 0, LAST_T = 0, REFUSED = false;
const pend = (id, g) => QUEUE.some(q => q.id === id && q.g === g);
function loadQueue() { try { const q = JSON.parse(localStorage.getItem(QKEY) || "[]"); if (Array.isArray(q)) QUEUE = q.filter(x => x && x.kind && x.key != null && x.g && x.t); } catch { QUEUE = []; } SEQ = QUEUE.reduce((m, x) => Math.max(m, x.n || 0), 0); QUEUE.forEach(q => { q.id = `${q.kind}\u0001${q.key}\u0001${q.form || ""}`; }); }
const saveQueue = () => { try { localStorage.setItem(QKEY, JSON.stringify(QUEUE.map(({ id, ...q }) => q))); } catch {} };
function applyItem(rec, q) {
  if (q.g === "status") { rec.status = q.status || null; rec.reviewed = q.reviewed ?? null; rec.correction = q.correction ?? null; rec.vars = q.vars_warning ?? null; }
  else rec.remark = q.remark || null;
}
function rebuildRec(rows) {
  REC = new Map();
  for (const r of rows) REC.set(`${r.kind}\u0001${r.key}\u0001${r.form}`, { status: r.status, reviewed: r.reviewed, correction: r.correction, vars: r.vars_warning, remark: r.remark });
  for (const q of QUEUE) { const rec = REC.get(q.id) || {}; applyItem(rec, q); REC.set(q.id, rec); }
}
function view(c) {   // état affiché d'une carte (R13-13 : texte modifié depuis la relecture)
  const r = REC.get(c.id) || {}, cur = c.tr == null ? "" : c.tr; let state = "todo", applied = false, stale = false;
  if (r.status) {
    if ((r.reviewed || "") === cur) state = r.status;
    else if (r.status === "corrected" && r.correction && r.correction === cur) { state = "corrected"; applied = true; }
    else stale = true;
  }
  return { r, state, applied, stale, cur };
}

/* ---------- gestes ---------- */
function gesture(c, g, fields) {
  LAST_T = Math.max(Date.now(), LAST_T + 1);
  const q = { n: ++SEQ, id: c.id, kind: c.kind, key: c.key, form: c.form, g, t: new Date(LAST_T).toISOString(), ...fields };
  QUEUE = QUEUE.filter(x => !(x.id === c.id && x.g === g)); QUEUE.push(q); saveQueue();
  const rec = REC.get(c.id) || {}; applyItem(rec, q); REC.set(c.id, rec);
  refreshCard(c); updateTop(); flush();
}
let flushing = false, needSync = false;
async function flush() {
  if (flushing || !QUEUE.length || REFUSED) return;
  flushing = true;
  try {
    while (QUEUE.length) {
      const batch = QUEUE.slice(0, 100); let res;
      try { res = await rpc("review_save", { p_code: CODE, p_lang: LANG, p_items: batch.map(({ n, id, ...q }) => q) }); }
      catch (e) { if (e.locked) toast(`Trop d'essais : réessayez dans ${plural(e.locked, "minute", "minutes")}.`, true); break; }
      if (res && res.error) { REFUSED = true; updateTop(); toast("Ce lien de relecture n'est plus valable.", true); break; }
      const done = new Set(batch.map(b => b.n)); QUEUE = QUEUE.filter(x => !done.has(x.n)); saveQueue();
      (res.results || []).forEach(r => { if (r === "stale") needSync = true; });
      batch.forEach(b => refreshCard(BYID.get(b.id))); updateTop();
    }
  } finally { flushing = false; }
  if (needSync) { needSync = false; sync(); }
}
async function sync() {   // un geste plus récent venu d'un autre appareil : relire l'état du serveur
  try { const o = await rpc("review_open", { p_code: CODE, p_lang: LANG }); if (o && !o.error) { rebuildRec(o.rows || []); CARDS.forEach(c => { if (CARDMAP.has(c.id)) refreshCard(c); }); updateTop(); } } catch {}
}

/* ---------- affichage ---------- */
let CARDMAP = new Map(), FILTER = { screen: "", status: "todo", q: "" }, IDS = [], SHOWN = 0, listEl, moreEl, countEl, barEl, sendEl, emptyEl, LNAME = "";
function updateTop() {
  let rel = 0, val = 0, cor = 0;
  for (const c of CARDS) { const v = view(c); if (v.state !== "todo") { rel++; if (v.state === "validated") val++; else cor++; } }
  countEl.textContent = `${rel} / ${CARDS.length} relues · ${plural(val, "validée", "validées")} · ${plural(cor, "corrigée", "corrigées")}`;
  barEl.style.width = (CARDS.length ? Math.round(100 * rel / CARDS.length) : 0) + "%";
  const n = QUEUE.length;
  sendEl.textContent = REFUSED ? `${plural(n, "geste n'a pas pu être enregistré", "gestes n'ont pas pu être enregistrés")} : ce lien n'est plus valable. Ils restent sur cet appareil.` : n ? `${plural(n, "geste", "gestes")} en attente d'envoi` : "Tout est enregistré";
}
function metaOf(c, v) {
  const m = el("p", { class: "rv-meta" });
  m.append(c.screen + " · " + c.label + " ");
  const b = (cls, t) => m.append(el("span", { class: "rv-badge " + cls, text: t }), " ");
  if (v.state === "validated") b("ok", "Validée"); else if (v.state === "corrected") b("fix", v.applied ? "Corrigée, appliquée" : "Corrigée"); else b("", "À relire");
  if (pend(c.id, "status") || pend(c.id, "remark")) b("wait", "en attente");
  return m;
}
function refreshCard(c) {
  const e = c && CARDMAP.get(c.id); if (!e) return;
  const v = view(c);
  e.querySelector(".rv-meta").replaceWith(metaOf(c, v));
  e.querySelector("[data-act=ok]").setAttribute("aria-pressed", v.state === "validated");
  e.querySelector("[data-act=fix]").setAttribute("aria-pressed", v.state === "corrected");
}
function cardEl(c) {
  const v = view(c), dir = RTL.has(LANG) ? "rtl" : "ltr", id = "c" + CARDMAP.size;
  const tr = c.tr == null || c.tr === "" ? el("p", { class: "rv-miss", text: "(manquant)" }) : el("p", { lang: LANG, dir }, withVars(c.tr));
  const e = el("article", { class: "card rv-card", "aria-labelledby": id + "m" });
  e.append(el("div", { id: id + "m" }, metaOf(c, v)));
  e.append(el("div", { class: "rv-pair" },
    el("section", { class: "rv-box" }, el("h3", { text: "Français" }), el("p", { lang: "fr", dir: "ltr" }, withVars(c.fr))),
    el("section", { class: "rv-box" }, el("h3", { text: "Traduction en " + LNAME }), tr)));
  if (v.stale) e.append(el("div", { class: "rv-note" }, "Texte modifié depuis votre relecture. Ancienne version :", el("q", { lang: LANG, dir }, v.r.reviewed || "(vide)")));
  const ok = el("button", { type: "button", class: "btn ghost ok", "data-act": "ok", "aria-pressed": v.state === "validated", text: "Valider" });
  const fix = el("button", { type: "button", class: "btn ghost", "data-act": "fix", "aria-pressed": v.state === "corrected", text: "Corriger" });
  e.append(el("div", { class: "rv-actions" }, ok, fix));
  // bonne version : visible tant que « Corriger » est actif
  const boxId = id + "fix", warnId = id + "w", ta = el("textarea", { id: boxId, lang: LANG, dir, rows: 3, "aria-describedby": warnId });
  const warn = el("div", { id: warnId, class: "rp-warn", role: "status", hidden: true });
  const fixWrap = el("div", { class: "f" }, el("label", { for: boxId, text: "Bonne version" }), ta, warn);
  fixWrap.hidden = v.state !== "corrected";
  ta.value = (v.r.correction || c.tr || "");
  const EMPTY = "Écrivez la bonne version pour enregistrer la correction, ou décrivez le problème dans la remarque.";   // R13-12, F13-05 CA10
  const showWarn = () => { const empty = !ta.value.trim(), w = empty ? "" : varsWarning(c.fr, ta.value), m = empty ? EMPTY : w; warn.textContent = m; warn.hidden = !m; ta.setAttribute("aria-invalid", m ? "true" : "false"); return { empty, w }; };
  if (v.state === "corrected") showWarn();
  let last = v.r.correction || "", t1;
  const commitFix = () => { clearTimeout(t1); const { empty, w } = showWarn(), text = ta.value, cur = c.tr || ""; if (empty || text === cur || text === last) return; last = text; gesture(c, "status", { status: "corrected", reviewed: cur, correction: text, vars_warning: w }); };
  ta.addEventListener("input", () => { showWarn(); clearTimeout(t1); t1 = setTimeout(commitFix, 2000); });
  ta.addEventListener("blur", commitFix);
  e.append(fixWrap);
  ok.addEventListener("click", () => { const s = view(c).state; gesture(c, "status", s === "validated" ? { status: "", reviewed: "", correction: "" } : { status: "validated", reviewed: c.tr || "" }); fixWrap.hidden = true; });
  fix.addEventListener("click", () => { const s = view(c).state; if (s === "corrected") { clearTimeout(t1); gesture(c, "status", { status: "", reviewed: "", correction: "" }); fixWrap.hidden = true; last = ""; }
    else if (!fixWrap.hidden) { clearTimeout(t1); fixWrap.hidden = true; }   // champ ouvert sans correction enregistrée : on le referme
    else { ta.value = c.tr || ""; last = ""; fixWrap.hidden = false; showWarn(); ta.focus(); } });
  // remarque facultative
  const rid = id + "r", rta = el("textarea", { id: rid, rows: 2, maxlength: 500 }); rta.value = v.r.remark || "";
  let rlast = rta.value, t2; const commitR = () => { clearTimeout(t2); if (rta.value === rlast) return; rlast = rta.value; gesture(c, "remark", { remark: rta.value }); };
  rta.addEventListener("input", () => { clearTimeout(t2); t2 = setTimeout(commitR, 2000); }); rta.addEventListener("blur", commitR);
  e.append(el("div", { class: "f" }, el("label", { for: rid, text: "Remarque (facultative)" }), rta));
  CARDMAP.set(c.id, e);
  return e;
}
function applyFilter() {
  const q = FILTER.q.toLowerCase();
  IDS = CARDS.filter(c => {
    if (FILTER.screen && c.screen !== FILTER.screen) return false;
    const s = view(c).state;
    if (FILTER.status === "todo" ? s !== "todo" : FILTER.status === "validated" ? s !== "validated" : FILTER.status === "corrected" ? s !== "corrected" : false) return false;
    return !q || c.fr.toLowerCase().includes(q) || (c.tr || "").toLowerCase().includes(q) || c.key.toLowerCase().includes(q);
  });
  listEl.replaceChildren(); CARDMAP = new Map(); SHOWN = 0; showMore();
}
function showMore() {
  const next = IDS.slice(SHOWN, SHOWN + SHOW); next.forEach(c => listEl.append(cardEl(c))); SHOWN += next.length;
  emptyEl.hidden = SHOWN > 0 || IDS.length > 0; moreEl.hidden = SHOWN >= IDS.length;
  moreEl.textContent = `Afficher la suite (${IDS.length - SHOWN} restantes)`;
}
function state(msg, retry) {
  root.replaceChildren(el("h1", { text: "Relecture des traductions" }), el("div", { class: "rv-state err", role: "status" }, el("p", { text: msg }), retry ? el("button", { type: "button", class: "btn", text: "Réessayer" }) : null));
  const b = root.querySelector("button"); if (b) b.addEventListener("click", () => location.reload());
}
function page() {
  const segs = [["todo", "À relire"], ["all", "Tout"], ["validated", "Validées"], ["corrected", "Corrigées"]];
  const seg = el("div", { class: "seg", role: "group", "aria-label": "Statut" });
  segs.forEach(([k, t]) => seg.append(el("button", { type: "button", "aria-pressed": FILTER.status === k, "data-s": k, text: t })));
  seg.addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; FILTER.status = b.dataset.s; seg.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); applyFilter(); });
  const sel = el("select", { id: "f-ecran" }, el("option", { value: "", text: "Tous les écrans" }));
  [...new Set(CARDS.map(c => c.screen))].forEach(s => sel.append(el("option", { value: s, text: s })));
  sel.addEventListener("change", () => { FILTER.screen = sel.value; applyFilter(); });
  const search = el("input", { id: "f-q", type: "search", autocomplete: "off" }); let ts;
  search.addEventListener("input", () => { clearTimeout(ts); ts = setTimeout(() => { FILTER.q = search.value.trim(); applyFilter(); }, 250); });
  countEl = el("p", { class: "rv-count" }); sendEl = el("p", { class: "rv-send" }); barEl = el("i");
  listEl = el("div", { id: "list" }); emptyEl = el("p", { class: "empty", text: "Aucune phrase ne correspond à ces filtres.", hidden: true });
  moreEl = el("button", { type: "button", class: "btn ghost rv-more" }); moreEl.addEventListener("click", showMore);
  const guide = `../../guide/${LANG}/`;
  root.replaceChildren(
    el("h1", { text: "Relecture de la traduction en " + LNAME }),
    el("div", { class: "rv-intro" }, el("p", { text: "Pour chaque phrase, lisez la traduction en face du français." }),
      el("ul", {}, el("li", { text: "Touchez « Valider » si elle est juste." }), el("li", { text: "Touchez « Corriger » et écrivez la bonne version si elle ne convient pas." }),
        el("li", {}, "Gardez les mots entre accolades, comme ", el("span", { class: "var", text: "{n}" }), ", tels quels : l'application les remplace."),
        el("li", { text: "Votre travail est enregistré en ligne au fur et à mesure : vous pouvez fermer la page et reprendre plus tard, sur un autre appareil, avec le même lien." })),
      el("p", {}, "Pour lire le mode d'emploi en entier : ", el("a", { href: guide, text: "ouvrir le mode d'emploi en " + LNAME }), ".")),
    el("div", { class: "card", "aria-live": "polite" }, countEl, el("div", { class: "bar" }, barEl), sendEl),
    el("div", { class: "rv-filters", role: "search" },
      el("label", { class: "f", for: "f-q" }, el("span", { text: "Rechercher (français, traduction ou clé)" }), search),
      el("label", { class: "f", for: "f-ecran" }, el("span", { text: "Écran" }), sel), seg),
    listEl, emptyEl, moreEl);
  updateTop(); applyFilter();
}

/* ---------- ouverture ---------- */
async function main() {
  if (!LANG || LANG === "fr" || !CODE) return state("Ce lien de relecture n'est pas valable. Demandez un nouveau lien à la personne qui vous l'a envoyé.");
  if (!RCFG.url.startsWith("http")) return state("La page n'est pas configurée.");
  if (location.pathname.includes("/preview/")) document.body.append(el("div", { class: "preview-flag", text: "APERÇU" }));
  try { LNAME = new Intl.DisplayNames(["fr"], { type: "language" }).of(LANG) || LANG; } catch { LNAME = LANG; }
  QKEY = `sf-relecture-${LANG}-${await shortHash(CODE)}`; loadQueue();
  let o;
  try { o = await rpc("review_open", { p_code: CODE, p_lang: LANG }); }
  catch (e) { return e.locked ? state(`Trop d'essais avec un code qui n'est pas valable. Réessayez dans ${plural(e.locked, "minute", "minutes")}.`) : state("Pas de connexion : réessayez quand vous aurez du réseau.", true); }
  if (!o || o.error) return state("Ce lien de relecture n'est pas valable. Demandez un nouveau lien à la personne qui vous l'a envoyé.");
  const D = { tipsFr: o.tips_fr || [], tips: o.tips || [], rappels: {}, ecrans: null, gfr: null, gx: null };
  try {
    [D.fr, D.xx] = await Promise.all([getJSON("../../i18n/fr.json"), getJSON(`../../i18n/${LANG}.json`)]);
  } catch (e) { return e.net ? state("Pas de connexion : réessayez quand vous aurez du réseau.", true) : state("Cette langue n'est pas encore publiée : la relecture n'est pas disponible pour le moment."); }
  await Promise.all([getJSON("../ecrans.json").then(j => { D.ecrans = j; }).catch(() => {}), getJSON("../rappels.json").then(j => { D.rappels = j; }).catch(() => {}),
    Promise.all([getDoc("../../guide/"), getDoc(`../../guide/${LANG}/`)]).then(([a, b]) => { D.gfr = guideBlocks(a); D.gx = guideBlocks(b); }).catch(() => {})]);
  CARDS = buildCards(D); BYID = new Map(CARDS.map(c => [c.id, c]));
  rebuildRec(o.rows || []);
  page();
  flush();
  addEventListener("online", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") flush(); });
  if (navigator.serviceWorker) { let once = false; navigator.serviceWorker.addEventListener("controllerchange", () => { if (once) return; once = true; document.activeElement && document.activeElement.blur(); location.reload(); }); }
}
main();
})();
