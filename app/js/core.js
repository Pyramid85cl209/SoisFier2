"use strict";
/* SoisFier : Outils, langues, dates et fuseau de la famille, état */
/* ================= Outils ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $("#app");
const store = {
  get(k, d) { try { const v = localStorage.getItem("sf:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("sf:" + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("sf:" + k); } catch {} }
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
/* ================= Code parent (EP-09, ADR-40) =================
   Empreinte PBKDF2 salée (100 000 itérations) gardée sur ce téléphone : le code n'est jamais gardé en clair.
   Attentes après 5 échecs : 1, 5 puis 30 minutes (DEC-22). Deux compteurs indépendants : le code (« pinGuard ») et le mot de passe de « Code oublié ? » (« pwdGuard », DEC-55). */
const b64 = u => btoa(String.fromCharCode(...u)), unb64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
async function pinDerive(code, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(code)), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, k, 256));
}
const hasPin = () => !!store.get("pinH");
async function pinSave(code) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  store.set("pinH", { s: b64(salt), h: b64(await pinDerive(code, salt)), i: 100000 });
  store.del("pin"); store.del("pinGuard");
}
async function pinCheck(code) {
  const o = store.get("pinH"); if (!o) return false;
  const h = await pinDerive(code, unb64(o.s)), e = unb64(o.h);
  return h.length === e.length && h.every((x, i) => x === e[i]);
}
// Ancien code (clé « pin », en clair) : converti en empreinte puis effacé à la première ouverture ; le même code continue de fonctionner (F03-07 CA5)
async function pinMigrate() {
  const old = store.get("pin"); if (old == null) return;
  if (!hasPin()) { try { await pinSave(old); } catch { return; } }
  store.del("pin");
}
const GUARD_SECONDS = [60, 300, 1800];
const guardLeft = k => { const g = store.get(k); return g && g.until > Date.now() ? Math.ceil((g.until - Date.now()) / 60000) : 0; };   // minutes restantes, 0 = libre
function guardFail(k) {
  const g = store.get(k, { f: 0, until: 0 }); g.f++;
  if (g.f >= 5) g.until = Date.now() + GUARD_SECONDS[Math.min(g.f - 5, 2)] * 1000;
  store.set(k, g); return guardLeft(k);
}
const guardReset = k => store.del(k);
/* ================= Code de l'enfant (EP-01, R03-11, ADR-53) =================
   Suite de 3 images touchées parmi 9. Empreinte PBKDF2 calculée sur le téléphone du Parent (salée, 100 000 itérations), vérifiée sur l'appareil, aussi sans réseau.
   Secret faible assumé (729 suites, DEC-17) : protège un enfant de ses frères et sœurs. 5 suites fausses de suite : 1 minute d'attente pour cet enfant (compteur gardé sur l'appareil). */
const KID_IMGS = ["1f436", "1f431", "1f438", "1f422", "code.1f34e", "1f34d", "1f347", "1f352", "1f41f"],   // clés de dessins (ordre = positions du code, ADR-53 ; 6e : ananas, 8e : cerises, 5e : pomme jaune)
   KID_LEN = 3, KID_WAIT = 60;
async function kidDerive(seq, salt) { return pinDerive(seq.join(""), salt); }
async function kidVerifier(seq) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: b64(await kidDerive(seq, salt)), i: 100000 };
}
async function kidCheck(seq, v) {
  if (!v || !v.salt || !v.hash) return false;
  const h = await kidDerive(seq, unb64(v.salt)), e = unb64(v.hash);
  return h.length === e.length && h.every((x, i) => x === e[i]);
}
const kidGuardKey = id => "kidGuard:" + id;
const kidGuardLeft = id => { const g = store.get(kidGuardKey(id)); return g && g.until > Date.now() ? Math.ceil((g.until - Date.now()) / 1000) : 0; };   // secondes restantes, 0 = libre
function kidGuardFail(id) {
  const g = store.get(kidGuardKey(id), { f: 0, until: 0 }); g.f++;
  if (g.f >= 5) { g.until = Date.now() + KID_WAIT * 1000; g.f = 0; }
  store.set(kidGuardKey(id), g); return kidGuardLeft(id);
}
const kidGuardReset = id => store.del(kidGuardKey(id));
// Efface tout ce que l'appareil garde d'un enfant (copies, files, compteurs) : sortie du mode enfant, appareil retiré
const CHILD_KEYS = ["childToken", "childKids", "childCache", "queue", "childFromParent", "cpushOn", "lastEarned", "seenFlowers", "kidGuard"];
function clearChildStore() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sf:") && CHILD_KEYS.some(c => k === "sf:" + c || k.startsWith("sf:" + c + ":"))) localStorage.removeItem(k);
    }
  } catch {}
}
/* ================= Langues ================= */
// Textes dans i18n/<langue>.json ; « ?lang=qps » active une pseudo-langue de contrôle (textes déformés : tout texte resté en clair est un oubli).
const LANGS = ["fr", "ar", "en"];        // langues proposées (fichier i18n/<code>.json + ligne dans public.languages)
const RTL = ["ar"];                // écriture de droite à gauche
const REVIEW = ["ar", "en"];             // traduction encore à relire (mention dans le choix de la langue)
const FALLBACK = "en";               // langue de secours (R13-01, DEC-36) : un texte manquant, une langue du téléphone non proposée, une valeur « ?lang= » inconnue
const I18N = { lang: FALLBACK, d: {}, fr: {}, en: {} };
I18N.ready = new Promise(r => { I18N.done = r; });
const lget = (o, k) => k.split(".").reduce((a, p) => (a == null ? a : a[p]), o);
const REGION = { en: "en-GB" };   // variante régionale pour les dates et nombres (anglais britannique)
const loc = () => (I18N.lang === "qps" ? "fr" : REGION[I18N.lang] || I18N.lang) + "-u-ca-gregory-nu-latn";   // calendrier grégorien et chiffres 0123 imposés
const fmtNum = n => Number(n).toLocaleString(loc());
// Jetons d'icônes dans les textes (EP-15, ADR-59) : {star} (étoile, nom lu « étoile(s) »), {party}, {timer}, {check} (décoratifs).
// t() les remplace par le dessin et un nom masqué (HTML) ; tp() par le mot traduit ou rien (nom accessible, notification, toast : texte seul).
const TOKEN_IC = { star: "mk.star", party: "st.party", timer: "st.timer", check: "ui.check" };
function tx(k, p, plain) {
  let v = lget(I18N.d, k); if (v == null) v = lget(I18N.en, k); if (v == null) return k;
  if (v && typeof v === "object" && !Array.isArray(v) && "other" in v) v = v[new Intl.PluralRules(loc()).select(+p.n || 0)] ?? v.other;
  if (typeof v !== "string") return v;
  v = v.replace(/\{(\w+)\}/g, (m, x) => {
    if (TOKEN_IC[x] && p[x] == null) {
      const w = x === "star" ? tx("ic.star", { n: +p.n || 0 }, true) : "";
      return plain ? w : ic(TOKEN_IC[x]) + (w ? `<span class="vh">${w}</span>` : "");
    }
    return p[x] == null ? m : typeof p[x] === "number" ? fmtNum(p[x]) : p[x];
  });
  return plain ? v.replace(/\s{2,}/g, " ").trim() : v;
}
const t = (k, p = {}) => tx(k, p, false), tp = (k, p = {}) => tx(k, p, true);
const PSEUDO = { a: "å", e: "é", i: "î", o: "ô", u: "û", c: "ç", n: "ñ", y: "ý", A: "Å", E: "É", I: "Î", O: "Ô", U: "Û", C: "Ç", N: "Ñ" };
function pseudo(o) {
  if (typeof o === "string") return "[" + o.replace(/\{\w+\}|<[^>]*>|./gs, m => m.length > 1 ? m : (PSEUDO[m] || m)) + "]";
  if (Array.isArray(o)) return o.map(pseudo);
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pseudo(v)]));
  return o;
}
async function loadI18n() {
  const want = new URLSearchParams(location.search).get("lang"); if (want) store.set("lang", want);
  const nav = (navigator.language || FALLBACK).slice(0, 2).toLowerCase();
  const lang = store.get("lang", LANGS.includes(nav) ? nav : FALLBACK);
  I18N.lang = lang === "qps" ? "qps" : LANGS.includes(lang) ? lang : FALLBACK;
  const get = async l => { const r = await fetch(`i18n/${l}.json`); if (!r.ok) throw new Error(l); return r.json(); };
  // L'anglais (secours) est toujours chargé ; le français sert de base à la pseudo-langue ; une autre langue vient de son fichier
  try { I18N.en = await get("en"); } catch { I18N.en = I18N.en || {}; }
  I18N.fr = I18N.lang === "fr" || I18N.lang === "qps" ? await get("fr").catch(() => ({})) : {};
  I18N.d = I18N.lang === "qps" ? pseudo(I18N.fr) : I18N.lang === "fr" ? I18N.fr : I18N.lang === "en" ? I18N.en : await get(I18N.lang).catch(() => I18N.en);
  document.documentElement.lang = I18N.lang === "qps" ? "fr" : I18N.lang;
  document.documentElement.dir = RTL.includes(I18N.lang) ? "rtl" : "ltr";
  document.title = t("meta.title"); document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", tp("app.name"));
  document.querySelector('meta[name="description"]').setAttribute("content", t("meta.description"));
  $("#sheet").setAttribute("aria-label", t("dialog"));
  BADGES = buildBadges();
  rememberLang();
  I18N.done();
}
// Langue de l'appareil gardée pour le service worker (texte de secours d'une notification sans texte, DT11-02) : entrée « ./sf-lang » du cache
async function rememberLang() {
  try { if (!("caches" in window)) return; const c = await caches.open("soisfier-lang"); await c.put("./sf-lang", new Response(I18N.lang === "qps" ? "fr" : I18N.lang)); } catch {}
}
// Nom de la famille : le nom par défaut de la base (« Ma famille ») s'affiche dans la langue de l'appareil tant qu'il n'a pas été changé (DT13-02)
const DEFAULT_FAMILY = "Ma famille";
const famName = f => (f && f.name && f.name !== DEFAULT_FAMILY ? f.name : t("onboard.defaultName"));

/* ================= Dates, semaine et fuseau de la famille ================= */
const WEEK = { start: 1, weekend: [6, 7], tz: "Europe/Paris" };   // remplacé par les réglages de la famille au chargement
// DT05-08 : « aujourd'hui » est la date de la famille ; S.day était calculé au démarrage au fuseau de Paris, avant que celui de la famille soit connu :
// si le jour affiché était l'ancien « aujourd'hui », on le recalcule au nouveau fuseau (le soir, Tokyo est déjà le lendemain)
function setWeek(f) {
  if (!f) return;
  const before = todayISO();
  WEEK.start = f.week_start || 1; WEEK.weekend = f.weekend_days || []; WEEK.tz = f.timezone || "Europe/Paris";
  const now = todayISO();
  if (typeof S !== "undefined" && now !== before) { if (S.day === before) S.day = now; if (S.lastToday === before) S.lastToday = now; }
}
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Jour (AAAA-MM-JJ) d'un instant, dans le fuseau de la famille
// Formateurs de dates gardés en mémoire (en créer un par appel est lent sur une longue liste)
const FMT = new Map();
const fmtr = (locale, opts) => { const k = locale + JSON.stringify(opts); let f = FMT.get(k); if (!f) { f = new Intl.DateTimeFormat(locale, opts); FMT.set(k, f); } return f; };
function isoInTz(d) { try { return fmtr("en-CA", { timeZone: WEEK.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch { return iso(d); } }
const todayISO = () => isoInTz(new Date());
const parseISO = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const dowOf = s => { const g = parseISO(s).getDay(); return g === 0 ? 7 : g; };
const DAYS = () => t("days.short");           // 1 = lundi … 7 = dimanche
const DAYS_LONG = () => t("days.long");
const weekOrder = () => Array.from({ length: 7 }, (_, i) => ((WEEK.start - 1 + i) % 7) + 1);
const workDays = () => weekOrder().filter(d => !WEEK.weekend.includes(d));
const weekendDays = () => weekOrder().filter(d => WEEK.weekend.includes(d));
const dayName = d => DAYS_LONG()[d - 1];
// Réglages proposés à la création : déduits de la région du téléphone
function detectWeek() {
  const out = { start: 1, weekend: [6, 7], tz: "Europe/Paris" };
  try { const l = new Intl.Locale(navigator.language || "fr-FR"); const w = (l.getWeekInfo && l.getWeekInfo()) || l.weekInfo;
    if (w && w.firstDay) { out.start = w.firstDay; out.weekend = [...(w.weekend || [])].sort((a, b) => a - b); } } catch {}
  try { out.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || out.tz; } catch {}
  return out;
}
const tzList = () => { try { return Intl.supportedValuesOf("timeZone"); } catch { return ["Europe/Paris"]; } };
const tzLabel = z => z.replace(/_/g, " ");
const listFmt = a => { try { return new Intl.ListFormat(loc(), { type: "conjunction" }).format(a); } catch { return a.join(", "); } };
const CAP_DAYS = ["en"];   // langues où les noms de jours gardent leur majuscule en milieu de phrase
const lower = s => CAP_DAYS.includes(I18N.lang) ? s : s.toLocaleLowerCase(loc());
function weekSummary(w) {
  const first = w.weekend.find(d => !w.weekend.includes(((d + 5) % 7) + 1)) || w.weekend[0];   // début du bloc de week-end
  const we = w.weekend.length ? listFmt(w.weekend.slice().sort((a, b) => ((a - first + 7) % 7) - ((b - first + 7) % 7)).map(d => lower(dayName(d)))) : t("week.noWeekend");
  return t("week.summary", { first: lower(dayName(w.start)), weekend: we, tz: tzLabel(w.tz) });
}

/* ================= Icônes dessinées (EP-15, R00-11, R00-13, ADR-59) =================
   Un seul fichier de symboles (img/icons-1.svg) inséré une fois dans la page ; la valeur enregistrée (colonne `emoji`) sert de clé et n'est jamais réécrite. */
const ICONS = new Set();
const ICONS_FILE = "img/icons-1.svg";
const cpId = e => [...String(e || "")].map(c => c.codePointAt(0).toString(16)).filter(h => h !== "fe0f").join("-");
const ICON_DEFAULT = { routine: "2b50", reward: "1f381", child: "1f9d2", penalty: "1f494" };
// Clé de dessin d'une valeur enregistrée : type obligatoire (il porte le repli) ; récompenses : « w.<id> » d'abord (pique-nique, DEC-37) ; valeur inconnue : dessin par défaut du type
function iconId(type, v) {
  const pc = cpId(v), tries = type === "reward" ? ["w." + pc, pc] : [pc];
  return tries.find(k => ICONS.has(k)) || ICON_DEFAULT[type];
}
// Dessin : avec `name`, nom accessible traduit (X-ACC-04) ; sans, ignoré des lecteurs d'écran. Arabe : « ar.<clé> » s'il existe (« أ ب ت », DEC-36).
function ic(key, name, cls) {
  const k = I18N.lang === "ar" && ICONS.has("ar." + key) ? "ar." + key : key;
  if (!ICONS.has(k)) return "";
  return `<svg class="ic${cls ? " " + cls : ""}" ${name ? `role="img" aria-label="${esc(name)}"` : 'aria-hidden="true"'} focusable="false"><use href="#${k}"/></svg>`;
}
// Nom traduit d'un dessin de grille (clé « icon.name.<clé> ») ; à défaut un nom générique
const iconName = id => { const k = "icon.name." + id; return lget(I18N.d, k) ?? lget(I18N.en, k) ?? t("icon.generic"); };
// Nombre d'étoiles avec son dessin et le mot masqué « étoile(s) » (X-ACC-04) : « 3 [étoile] » ; starL : dessin avant le nombre
const starCount = n => parseInt(String(n).replace(/\D/g, ""), 10) || 0;   // valeur absolue : le pluriel ne dépend pas du signe ni du séparateur
const starN = n => `${typeof n === "number" ? fmtNum(n) : n} ${ic("mk.star")}<span class="vh">${tp("ic.star", { n: starCount(n) })}</span>`;
const starL = n => `${ic("mk.star")} ${typeof n === "number" ? fmtNum(n) : n}<span class="vh"> ${tp("ic.star", { n: starCount(n) })}</span>`;
const icFor = (type, v, name, cls) => ic(iconId(type, v), name, cls);
async function loadIcons() {
  try {
    const r = await fetch(ICONS_FILE); if (!r.ok) throw new Error("icons");
    const txt = await r.text(), box = document.createElement("div");
    box.id = "icons"; box.innerHTML = txt.replace(/ style="[^"]*"/, ""); document.body.prepend(box);   // CSP : pas d'attribut style (position : #icons dans app.css)
    for (const m of txt.matchAll(/<symbol id="([^"]+)"/g)) ICONS.add(m[1]);
  } catch (e) { try { console.warn("Graine de Calme : dessins indisponibles", e); } catch {} }
}
// CSP (DT00-17) : aucun attribut style dans le HTML produit ; les valeurs qui varient (anneau, barre de progression) sont posées ici par l'objet de style, que la politique permet
function applyDyn(root) {
  for (const e of [root, ...root.querySelectorAll("[data-p],[data-w]")]) {
    if (e.dataset.p !== undefined) e.style.setProperty("--p", e.dataset.p);
    if (e.dataset.w !== undefined) e.style.width = e.dataset.w + "%";
  }
}
const dynObserver = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) applyDyn(n); });
dynObserver.observe(document.body, { childList: true, subtree: true });
const MOMENTS_K = [["matin", "mo.matin"], ["midi", "mo.midi"], ["journee", "mo.journee"], ["soir", "mo.soir"]];
// [clé, libellé de groupe, libellé court, clé du dessin]
const MOMENTS = () => MOMENTS_K.map(([k, e]) => [k, t(`moment.${k}.group`), t(`moment.${k}.short`), e]);
const momentLabel = k => t(`moment.${(MOMENTS_K.find(m => m[0] === k) || MOMENTS_K[0])[0]}.short`);
// Lieux d'une routine (R13-04, DT04-15, ADR-62) : la colonne `place` garde la clé, le nom vient du dictionnaire ; la base n'accepte que ces clés (routines_place_check)
const PLACE_KEYS = ["bedroom", "bathroom", "kitchen", "living", "hallway", "outside", "school"];
const placeLabel = v => t("place." + v);
const COLORS = ["#2E8B57", "#E8484F", "#3D7BD9", "#F29E1F", "#8E5BD0", "#1FA5A0"];
// Couleur d'enfant enregistrée = clé (DEC-25, F03-02 CA4) : les 6 codes de COLORS donnent --kid-1 à --kid-6 ; toute autre valeur (ex. #2E9E5B) donne --kid-1 ; la base n'est pas modifiée
const kidN = col => { const i = COLORS.indexOf(col); return i >= 0 ? i + 1 : 1; };
const kidVar = col => `var(--kid-${kidN(col)})`;
// Nom traduit d'une couleur de pot (DT00-24)
const colorName = col => { const i = COLORS.indexOf(col), n = t("child.colorNames"); return i >= 0 && Array.isArray(n) && n[i] ? n[i] : col; };
const EMO_R = [
  ["hygiene", ["🪥", "🧼", "🛁", "🚿", "🧴", "💇", "🚽", "🧻", "🤧", "✂️", "💅", "🦷"]],
  ["dressing", ["👕", "👖", "🧦", "👟", "🧥", "🧢", "🧤", "🩳", "👗", "🩴", "🥾", "🎽"]],
  ["meals", ["🥣", "🍽️", "🥛", "💧", "🍎", "🍌", "🥕", "🥦", "🥪", "🍳", "🥄", "🧃"]],
  ["tidying", ["🛏️", "🧸", "🧺", "🧹", "🧽", "🗑️", "📦", "🪣", "🧦", "👞", "🪑", "🚪"]],
  ["school", ["🎒", "✏️", "📚", "📖", "🖍️", "📝", "🧮", "🔤", "🔢", "📏", "🎹", "🎻"]],
  ["home", ["🪴", "🌱", "🐟", "🐶", "🐱", "🐹", "🐰", "🐦", "🔑", "📬", "🧑‍🍳", "🛒"]],
  ["activities", ["⚽", "🚲", "🏃", "🤸", "🧘", "🏊", "🎨", "🧩", "🎵", "🥁", "🏀", "🛴"]],
  ["night", ["🌙", "😴", "🛌", "⏰", "🦉", "⭐", "📖", "🧸", "💤", "🕯️", "🌜", "🛋️"]],
  ["kindness", ["😊", "🤗", "💛", "🙋", "🤝", "👋", "💬", "🙌", "🫶", "👂", "🎁", "🌈"]]
];
const EMO_W = [
  ["treats", ["🍦", "🍫", "🍭", "🍬", "🧁", "🍰", "🍪", "🍩", "🍿", "🥞", "🍕", "🍔"]],
  ["shared", ["🎲", "🧩", "🎨", "🖍️", "📖", "🎬", "📺", "🎮", "🎤", "🎵", "🏕️", "🛁"]],
  ["outside", ["🌳", "🧺", "🛝", "🏞️", "🏖️", "🚲", "🛴", "⚽", "🏀", "🪁", "🦆", "🌻"]],
  ["outings", ["🏊", "🎢", "🎡", "🎠", "🐐", "🐠", "🦁", "🦒", "🏛️", "📚", "🎪", "🎟️"]],
  ["big", ["🎁", "🧸", "🚲", "👑", "🎉", "🎈", "🚂", "✈️", "🚗", "🏰", "🎂", "🌟"]],
  ["perks", ["⏰", "🌙", "🍽️", "🎧", "🎵", "📱", "🛋️", "👕", "🥤", "⭐", "🏆", "💌"]]
];
// Grille de dessins (R00-11 CA4) : rond de 56 px, anneau et coche sur le choisi ; la valeur écrite reste l'emoji enregistré (clé, ADR-59). Valeur inconnue : aucun dessin coché.
function emoPicker(target, groups, type = "routine", cur = "") {
  const curId = cur ? cpId(cur) : "";
  return `<div class="emo-box">${groups.map(([lbl, list]) => `<div class="emo-grp">${lbl ? `<small>${t("emoGroup." + lbl)}</small>` : ""}<div class="emo-row" role="group" aria-label="${lbl ? t("emoGroup." + lbl) : t("child.avatar")}">${[...new Set(list)].map(e => { const id = iconId(type, e), on = curId && cpId(e) === curId; return `<button type="button" class="emo ${on ? "on" : ""}" data-act="pickEmoji" data-target="${target}" data-e="${e}" aria-pressed="${!!on}" aria-label="${esc(iconName(id))}">${ic(id)}<span class="emo-ck" aria-hidden="true">${ic("ui.check")}</span></button>`; }).join("")}</div></div>`).join("")}</div>`;
}
const EMO_K = ["🧒", "👧", "👦", "👶", "🐻", "🦊", "🐰", "🦁", "🐼", "🦄", "🐸", "🐯", "🐱", "🐶"];
function fmtDay(s) { const td = todayISO(); if (s === td) return t("day.today"); if (s === addDays(td, -1)) return t("day.yesterday"); return t("day.nameNum", { day: dayName(dowOf(s)), num: parseISO(s).getDate() }); }
// Une date seule (AAAA-MM-JJ) reste ce jour-là ; un instant est affiché dans le fuseau de la famille
function fmtDate(ts) {
  const s = String(ts);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return parseISO(s).toLocaleDateString(loc(), { day: "numeric", month: "short" });
  try { return new Date(ts).toLocaleDateString(loc(), { day: "numeric", month: "short", timeZone: WEEK.tz }); } catch { return new Date(ts).toLocaleDateString(loc(), { day: "numeric", month: "short" }); }
}
const fmtTime = ts => { try { return fmtr(loc(), { hour: "2-digit", minute: "2-digit", timeZone: WEEK.tz }).format(new Date(ts)); } catch { return new Date(ts).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }); } };
function daysLabel(days) {
  const set = [...new Set(days || [])], same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  if (set.length === 7) return t("days.all");
  if (WEEK.weekend.length && same(set, workDays())) return t("days.week");
  if (WEEK.weekend.length && same(set, weekendDays())) return t("days.weekend");
  return weekOrder().filter(d => set.includes(d)).map(d => t("days.abbr")[d - 1]).join(" ");
}
// durable : reste lisible jusqu'à un geste (armé après 1 s, pour que le geste qui a ouvert l'écran ne l'efface pas) ou 20 s (F01-10 CA5, F02-05 CA5)
function toast(msg, err = false, durable = false) {
  const el = $("#toast"); clearToast(); el.textContent = msg; el.className = "show" + (err ? " err" : "");
  const ac = toast._ac = new AbortController();
  const hide = () => { if (toast._ac === ac) clearToast(); };
  toast._t = setTimeout(hide, durable ? 20000 : 2800);   // texte effacé : pas de message périmé ni dans l'ancienne langue
  if (durable) setTimeout(() => { if (!ac.signal.aborted) ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, hide, { signal: ac.signal, once: true })); }, 1000);
}
function clearToast() { const el = $("#toast"); clearTimeout(toast._t); if (toast._ac) toast._ac.abort(); toast._ac = null; el.className = ""; el.textContent = ""; }
const curLang = () => (I18N.lang === "qps" ? "fr" : I18N.lang);
function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  const lk = /SF:code_locked:(\d+)/.exec(m); if (lk) return t("srv.code_locked", { n: lk[1] });
  const code = /SF:(\w+)/.exec(m); if (code) return lget(I18N.en, "srv." + code[1]) != null ? t("srv." + code[1]) : t("srv.unknown");
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(m)) return t("err.network");
  if (/Invalid login credentials/i.test(m)) return t("err.badLogin");
  if (/Email not confirmed/i.test(m)) return t("err.notConfirmed");
  if (/already registered/i.test(m)) return t("err.alreadyRegistered");
  if (/Password should be at least/i.test(m)) return t("err.passwordShort");
  if (/rate limit/i.test(m)) return t("err.rateLimit");
  // DT00-01 : jamais de texte technique à l'écran ; le détail reste dans la console
  try { console.warn("Graine de Calme : erreur non reconnue :", m); } catch {}
  return t("err.generic");
}
const isNetErr = e => /Failed to fetch|NetworkError|Load failed|fetch/i.test((e && e.message) || String(e)) || !navigator.onLine;

/* ================= État ================= */
const S = {
  screen: "loading", tab: "today", day: todayISO(), lastToday: todayISO(), authMode: "login",
  session: null, family: null, me: null, children: [], routines: [], rewards: [], completions: [], redemptions: [],
  stats: {}, members: [], devices: [], currentChild: null, viewAll: true, tip: null, offline: false,
  penalties: [], pevents: [], badges: {}, autoValidate: true, pauses: [], gardens: {}, oneoffTpl: [],
  cs: null, ctab: "today", form: {}, childNow: null, kidPick: null, kidSeq: []
};
