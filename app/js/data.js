"use strict";
/* SoisFier : Données parent et enfant, rechargements, notifications */
/* ================= Données parent ================= */
// Familles du compte (EP-01, ADR-54, R01-07) : toutes sont lues ; la famille ouverte est la dernière ouverte sur ce téléphone (sf:family:<compte>),
// sinon la plus ancienne ; aucune famille : Bienvenue. Changer de famille recharge toute la page (changeFamily), jamais en place.
const famKey = uid => "family:" + uid;
async function loadParent() {
  const uid = S.session.user.id;
  const q = async () => {
    let r = await sb.from("family_members").select("family_id,display_name,role,created_at,families(name,created_by)").eq("user_id", uid).order("created_at");
    if (r.error) r = await sb.from("family_members").select("family_id,display_name,role,created_at,families(name)").eq("user_id", uid).order("created_at");   // base pas encore à jour : sans le créateur
    return r;
  };
  let { data: mem, error } = await q();
  if (error) throw error;
  // Réponse vide alors que ce compte avait une famille (plusieurs onglets du même profil, jeton en cours de renouvellement) : on contrôle la session et on relit une fois, sans afficher « Bienvenue » à tort
  if (!mem?.length && (S.family || store.get(famKey(uid)))) {
    const u = await sb.auth.getUser?.(); if (u && (u.error || !u.data?.user)) throw u.error || new Error("session");
    ({ data: mem, error } = await q()); if (error) throw error;
  }
  S.families = (mem || []).map(m => ({ id: m.family_id, name: m.families?.name || t("onboard.defaultName"), role: m.role, created_by: m.families?.created_by || null }));
  if (!mem || !mem.length) { if (S.family) toast(t("acct.famGone"), false, true); S.family = null; S.screen = "onboard"; store.del(famKey(uid)); return; }
  const want = store.get(famKey(uid)), pick = mem.find(m => m.family_id === want) || mem[0];
  if (S.family && S.family.id !== pick.family_id) {   // la famille ouverte n'est plus accessible (R01-07 CA3) : une autre s'ouvre, sans rien garder de l'ancienne
    if (!mem.some(m => m.family_id === S.family.id)) store.set("flash", "acct.famGone");   // DEC-09 : message avant d'ouvrir une autre famille
    store.set(famKey(uid), pick.family_id); store.del("parentCache"); return location.reload();
  }
  store.set(famKey(uid), pick.family_id);
  S.family = { id: pick.family_id, name: pick.families?.name || t("onboard.defaultName") }; S.me = pick;
  await refreshParent();
}
// Familles créées par ce compte (DEC-19) : 3 au plus ; le serveur refuse aussi la 4e (SF:family_limit)
const FAMILY_MAX = 3;
const familyLimitReached = () => (S.families || []).filter(f => f.created_by && f.created_by === S.session?.user.id).length >= FAMILY_MAX;
// Appareils et enfants reliés (EP-01, ADR-52) : la table de liaison est la seule source (child_devices.child_id n'est plus lue depuis v36, ADR-71)
async function devicesQuery(f) {
  const [a, b] = await Promise.all([
    sb.from("child_devices").select("id,created_at,last_seen,label").eq("family_id", f).order("created_at"),
    sb.from("child_device_children").select("device_id,child_id").eq("family_id", f)]);
  if (a.error) return a;
  const by = {}; if (!b.error) b.data.forEach(l => (by[l.device_id] = by[l.device_id] || []).push(l.child_id));
  return { data: a.data.map(d => ({ ...d, child_ids: by[d.id] || [] })), error: null };
}
/* Requêtes du parent, par partie : refreshParent recharge tout, refreshParts seulement ce qu'une action a changé */
const PQ = {
  c: f => sb.from("children").select("*").eq("family_id", f).order("position").order("created_at"),
  r: f => sb.from("routines").select("*").eq("family_id", f).or("active.eq.true,ended_at.gte." + new Date(Date.now() - 70 * 864e5).toISOString()).order("position").order("created_at"),   // actives + arrêtées depuis moins de 70 jours (jours passés à l'écran, DT05-03)
  rs: f => sb.from("routine_settings").select("routine_id,valid_from,days,is_bonus,stars").eq("family_id", f).order("valid_from"),   // réglages historisés (EP-09, ADR-42)
  w: f => sb.from("rewards").select("*").eq("family_id", f).eq("active", true).order("cost"),
  x: f => sb.from("completions").select("child_id,routine_id,day,stars,source,validated_at,validated_by,created_by").eq("family_id", f).gte("day", addDays(todayISO(), -62)),
  z: f => sb.from("redemptions").select("*").eq("family_id", f).gte("created_at", addDays(todayISO(), -30)).order("created_at", { ascending: false }),   // DT07-02 : 30 jours, pas un nombre de lignes
  s: f => sb.from("child_stats").select("*").eq("family_id", f),
  m: f => sb.from("family_members").select("user_id,display_name,relation,relation_key,role,created_at").eq("family_id", f),
  d: devicesQuery,
  f: f => sb.from("families").select("name,auto_validate,week_start,weekend_days,timezone,plan").eq("id", f),
  pe: f => sb.from("penalties").select("*").eq("family_id", f).eq("active", true).order("stars").order("created_at"),
  pv: f => sb.from("penalty_events").select("*").eq("family_id", f).gte("created_at", addDays(todayISO(), -30)).order("created_at", { ascending: false }),
  b: f => sb.from("child_badges").select("child_id,badge_key").eq("family_id", f),
  pz: f => sb.from("pauses").select("*").eq("family_id", f).gte("end_day", todayISO()).order("start_day"),
  g: f => sb.rpc("family_gardens", { p_family: f }),
  ot: f => sb.from("oneoff_templates").select("*").eq("family_id", f).order("use_count", { ascending: false }).order("last_used", { ascending: false }),
  hp: f => sb.from("holiday_periods").select("*").eq("family_id", f).eq("active", true).order("start_day"),
  ho: f => sb.from("holiday_overrides").select("*").eq("family_id", f)
};
const OPTIONAL = ["hp", "ho", "rs"];   // Mode vacances : facultatif si la base n'est pas encore à jour
async function fetchParts(keys) {
  if (keys.includes("r") && !keys.includes("rs")) keys = [...keys, "rs"];   // les réglages suivent les routines
  const fid = S.family.id, qs = await Promise.all(keys.map(k => PQ[k](fid))), o = {};
  keys.forEach((k, i) => { const q = qs[i]; if (q.error && !OPTIONAL.includes(k)) throw q.error; o[k] = q.error ? null : q.data; });
  return o;
}
// Réglages historisés rattachés à chaque routine ; S.routines = routines en cours, S.routinesAll = avec les arrêtées récentes (jours passés)
function attachSettings() {
  const by = {}; (S.rsets || []).forEach(x => (by[x.routine_id] = by[x.routine_id] || []).push(x));
  S.routinesAll = (S.routinesAll || []).map(r => by[r.id] ? { ...r, settings: by[r.id] } : r.settings ? { ...r, settings: undefined } : r);
  S.routines = S.routinesAll.filter(r => r.active !== false);
}
function applyParts(o) {
  const has = k => k in o;
  if (has("c")) S.children = o.c;
  if (has("r")) S.routinesAll = o.r;
  if (has("rs")) S.rsets = o.rs || [];
  if (has("r") || has("rs")) attachSettings();
  if (has("w")) S.rewards = o.w;
  if (has("x")) S.completions = o.x;
  if (has("z")) S.redemptions = o.z;
  if (has("s")) S.stats = Object.fromEntries(o.s.map(v => [v.child_id, v]));
  if (has("m")) { S.members = o.m; const me = o.m.find(v => v.user_id === S.session?.user.id); if (me) S.me = { ...S.me, ...me }; }
  if (has("d")) S.devices = o.d;
  if (has("f") && o.f[0]) { const f = o.f[0]; S.autoValidate = f.auto_validate; S.family.name = f.name; S.plan = f.plan || "founder"; setWeek(f); S.family.week = { ...WEEK }; }
  if (has("pe")) S.penalties = o.pe;
  if (has("pv")) S.pevents = o.pv;
  if (has("b")) { const badges = {}; o.b.forEach(v => (badges[v.child_id] = badges[v.child_id] || []).push(v.badge_key)); S.badges = badges; }
  if (has("pz")) S.pauses = o.pz;
  if (has("g")) S.gardens = o.g || {};
  if (has("ot")) S.oneoffTpl = o.ot || [];
  if (has("hp")) S.hp = o.hp || [];
  if (has("ho")) S.ho = o.ho || [];
  if (has("hp") || has("ho")) S.holidays = (S.hp || []).map(p => ({ ...p, ov: Object.fromEntries((S.ho || []).filter(v => v.period_id === p.id).map(v => [v.routine_id, v])) }));
  S.offline = false;
  if (!isParent() && S.tab === "routines") S.tab = "today";
  if (!S.children.find(k => k.id === S.currentChild)) S.currentChild = S.children[0]?.id || null;
  if (!S.shownRead) { S.shownRead = true; shownLoad(); }
}
// Cache du parent, rattaché au compte : affiché dès l'ouverture, puis remplacé par les données fraîches
function saveParentCache() {
  store.set("parentCache", { uid: S.session?.user.id, family: S.family, me: S.me, families: S.families, children: S.children, routines: S.routines, routinesAll: S.routinesAll, rsets: S.rsets, rewards: S.rewards, completions: S.completions, redemptions: S.redemptions, stats: S.stats, members: S.members, devices: S.devices,
    autoValidate: S.autoValidate, penalties: S.penalties, pevents: S.pevents, badges: S.badges, pauses: S.pauses, gardens: S.gardens, week: { ...WEEK }, plan: S.plan, holidays: S.holidays, hp: S.hp, ho: S.ho, oneoffTpl: S.oneoffTpl });
}
function parentCache() {
  const c = store.get("parentCache"), uid = S.session?.user.id;
  const want = uid ? store.get(famKey(uid)) : null;
  return c && c.family && uid && (c.uid || c.me?.user_id) === uid && (!want || c.family.id === want) ? c : null;   // jamais le cache d'un autre compte ni d'une autre famille que la famille ouverte
}
function useParentCache(c) {
  const { uid, ...rest } = c; Object.assign(S, rest);
  if (!c.week) return;
  const before = todayISO();   // DT05-08 : le jour affiché suit le fuseau de la famille, comme setWeek()
  Object.assign(WEEK, c.week);
  const now = todayISO();
  if (now !== before) { if (S.day === before) S.day = now; if (S.lastToday === before) S.lastToday = now; }
}
// Écritures en cours : une lecture qui croise une écriture est ignorée (pas de retour en arrière visible).
// Rechargement complet : relancé ; rechargement ciblé ou d'arrière-plan : abandonné, l'écriture en cours rechargera elle-même.
let WRITES = 0, PENDING = 0;
async function mutate(fn) {
  WRITES++; PENDING++;
  try { const res = await fn(); if (res && res.error) throw res.error; return res ? res.data : undefined; }
  finally { PENDING--; WRITES++; }
}
async function fresh(keys, tries = 1) {
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise(r => setTimeout(r, 300));
    if (PENDING) continue;
    const w = WRITES, o = await fetchParts(keys);
    if (w === WRITES && !PENDING) { applyParts(o); return true; }
  }
  return false;
}
// Badges : mérités et enregistrés par le serveur (EP-09, ADR-44) ; l'espace parent affiche ce qui est enregistré, sans calculer
async function refreshParent() {
  if (!await fresh(Object.keys(PQ), 6)) return;
  saveParentCache();
}
// Rechargement ciblé : seulement les parties qu'une action a changées ; compteurs, badges et jardins suivent en arrière-plan
async function refreshParts(keys, tries = 3) { if (await fresh(keys, tries)) saveParentCache(); bgRefresh(keys); }
const BG = ["s", "b", "g"];
let bgTimer = null; const bgKeys = new Set();
function bgRefresh(done = []) {
  BG.filter(k => !done.includes(k)).forEach(k => bgKeys.add(k));
  if (!bgKeys.size) return;
  clearTimeout(bgTimer);
  bgTimer = setTimeout(async () => {
    const keys = [...bgKeys]; bgKeys.clear();
    try { if (await fresh(keys)) { saveParentCache(); if (S.screen === "parent") render(); } } catch {}
  }, 700);
}
// Action à affichage immédiat : l'écran change tout de suite ; si le serveur refuse, il revient en arrière avec un message
async function instant(apply, write, parts, msg) {
  const snap = { completions: S.completions, redemptions: S.redemptions, pevents: S.pevents, stats: structuredClone(S.stats) };
  apply(); render(); if (msg) toast(msg);
  let data;
  try { data = await mutate(write); }
  catch (e) {
    console.error(e); Object.assign(S, snap); render();
    toast(/SF:\w+/.test((e && e.message) || "") ? errMsg(e) : t("common.undone"), true);
    refreshParts(parts, 1).then(render).catch(() => {});
    return { ok: false };
  }
  saveParentCache();
  refreshParts(parts, 1).then(render).catch(() => {});   // abandonné si une autre action écrit encore : elle rechargera après
  return { ok: true, data };
}
// Compteurs de l'enfant ajustés localement en attendant ceux du serveur
function bumpStats(childId, d) {
  const s = S.stats[childId] = { ...(S.stats[childId] || {}) };
  Object.entries(d).forEach(([k, v]) => { s[k] = Math.max(0, (s[k] || 0) + v); });
}
const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : null;
async function loadTip() {
  try {
    const lg = curLang();   // DT05-07 : astuces dans la langue en cours, anglais à défaut
    let { data } = await sb.from("tips").select("text").eq("locale", lg).order("id");
    if (!data || !data.length) ({ data } = await sb.from("tips").select("text").eq("locale", FALLBACK).order("id"));
    if (lg !== curLang()) return;   // la langue a changé pendant la lecture : la lecture suivante fait foi
    if (data && data.length) { const n = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5); S.tip = data[n % data.length].text; if (S.screen === "parent") render(); }
  } catch {}
}
// Ouverture : la dernière visite s'affiche tout de suite (même compte), les données fraîches suivent en arrière-plan
async function enterParent() {
  const cache = parentCache();
  if (cache) { useParentCache(cache); S.screen = "parent"; loadTip(); } else S.screen = "loading";
  render();
  try { await loadParent(); if (S.screen !== "onboard") { if (!cache) loadTip(); S.screen = "parent"; } }
  catch (e) {
    if (cache && isNetErr(e)) S.offline = true;
    else { S.screen = "error"; S.err = errMsg(e); }
  }
  render();
  if (typeof maybeIntro === "function") maybeIntro();
  maybeRename();
  if (S.screen === "parent") syncHereEndpoint();
}
async function reloadParent(msg, parts) { if (parts) await refreshParts(parts); else await refreshParent(); render(); if (msg) toast(msg); if (!parts || parts.includes("r")) priceNewcomers(); }

/* ================= Données enfant ================= */
// Appareil commun (EP-01, ADR-52) : liste des enfants reliés gardée sur l'appareil (prénom, avatar, couleur, empreinte du code) ; copie, compteurs et coches par enfant
const kidsList = () => { const k = store.get("childKids"); return Array.isArray(k) && k.length > 1 ? k : null; };
const ckey = (k, id) => kidsList() ? k + ":" + id : k;
// Lit la liste des enfants reliés auprès du serveur (un seul appel suffit, quel que soit l'enfant) ; sans appareil commun, la liste est effacée
async function loadKids(tok, childId) {
  const { data, error } = await sb.rpc("child_state", { p_token: tok, p_child: childId }); if (error) throw error;
  if (data.common && Array.isArray(data.device_children) && data.device_children.length > 1) store.set("childKids", data.device_children); else store.del("childKids");
  return data;
}
// Un enfant relié a disparu (supprimé par le parent) : liste relue par un autre enfant ; faux si plus aucun ne répond (appareil retiré)
async function refreshKids(tok, failed) {
  for (const k of kidsList() || []) {
    if (k.id === failed) continue;
    try { await loadKids(tok, k.id); } catch { continue; }
    S.childNow = null; S.kidPick = null; S.cs = null; S.screen = "child";
    if (!kidsList()) await loadChild(null); else render();
    return true;
  }
  return false;
}
// À l'ouverture d'un appareil commun : liste des enfants relus auprès du serveur (enfant supprimé absent, un seul restant : son écran directement), déconnexion vue (F03-09 CA9, R03-05). Sans réseau : la liste gardée sert.
async function syncKids(tok) {
  let gone = true;
  for (const k of kidsList() || []) {
    try { await loadKids(tok, k.id); gone = false; break; }
    catch (e) { if (!/Appareil non reconnu|SF:device_unknown|SF:device_expired/.test(e.message || "")) return; }   // réseau absent ou autre erreur : on garde la liste
  }
  if (gone) { clearChildStore(); S.childNow = null; S.kidPick = null; S.cs = null; S.screen = "auth"; render(); toast(t("kid.disconnected"), true); return false; }
  return true;
}
async function loadChild(cid) {
  const tok = store.get("childToken");
  cid = cid || S.childNow || null;
  if (kidsList() && !cid) return render();   // appareil commun : « Qui es-tu ? » d'abord
  try {
    const { data, error } = await sb.rpc("child_state", { p_token: tok, p_child: cid });
    if (error) throw error;
    if (data.common && Array.isArray(data.device_children) && data.device_children.length > 1) store.set("childKids", data.device_children); else { store.del("childKids"); S.childNow = null; }
    S.cs = data; S.offline = false; setWeek(data.family);
    S.cs.badges = S.cs.badges || []; S.cs.penalties = S.cs.penalties || [];
    S.cs.holidays = (S.cs.holidays || []).map(p => ({ ...p, child_id: S.cs.child.id, ov: Object.fromEntries((p.overrides || []).map(o => [o.routine_id, o])) }));
    const id = S.cs.child.id;
    applyQueueToState();
    const last = store.get(ckey("lastEarned", id)), e = S.cs.stats.earned || 0;
    let gain = null;
    if (last != null && e > last) gain = { diff: e - last };
    store.set(ckey("lastEarned", id), e);
    const fls = (S.cs.garden && S.cs.garden.flowers) || [], seen = store.get(ckey("seenFlowers", id));
    const fresh = seen == null ? [] : fls.slice(seen);
    store.set(ckey("seenFlowers", id), fls.length);
    if (fresh.length) setTimeout(() => bloomCeremony(fresh[fresh.length - 1]), 900);
    const nb = S.cs.badges_new || [];   // badges mérités et pas encore annoncés (le serveur décide, ADR-44)
    if (nb.length) sb.rpc("child_badges_seen", { p_token: tok, p_child: id, p_keys: nb }).then(() => {}, () => {});
    store.set(ckey("childCache", id), S.cs);
    const shown = nb.map(k => visibleBadges().find(b => b.k === k)).filter(Boolean);
    if (gain || shown.length) setTimeout(() => {
      celebrate(true);
      const names = shown.map(b => b.n).join(t("sep"));
      toast(gain ? tp("kid.gain", { n: gain.diff }) : t("kid.newBadge", { names }));
      if (gain && shown.length) setTimeout(() => toast(t("kid.newBadge", { names })), 3000);
    }, 400);
  } catch (e) {
    if (/Appareil non reconnu|SF:device_unknown|SF:device_expired/.test(e.message || "")) {
      const expired = /SF:device_expired/.test(e.message || "");   // 3 mois sans usage : message propre, appareil retiré du serveur (sinon par la purge quotidienne)
      if (!expired && kidsList() && cid && await refreshKids(tok, cid)) return;   // un seul enfant retiré de l'appareil : les autres restent
      if (expired) await unpairDevice(tok);
      clearChildStore(); S.childNow = null;
      S.screen = "auth"; render(); toast(expired ? t("srv.device_expired") : t("kid.disconnected"), true); return;
    }
    S.cs = store.get(ckey("childCache", cid)); S.offline = true; if (S.cs) setWeek(S.cs.family);
    if (!S.cs) { S.screen = "error"; S.err = errMsg(e); }
  }
  render();
}
function applyQueueToState() {
  const q = store.get("queue", []), st = S.cs.stats, me = S.cs.child.id;
  for (const op of q) {
    if (op.cid && op.cid !== me) continue;   // coche d'un autre enfant du même appareil
    const i = S.cs.completions.findIndex(c => c.routine_id === op.rid && c.day === op.day);
    const r = S.cs.routines.find(x => x.id === op.rid); if (!r) continue;
    if (op.done && i < 0) { S.cs.completions.push({ routine_id: op.rid, day: op.day, stars: r.stars, source: op.source, validated: false }); st.pending_stars = (st.pending_stars || 0) + r.stars; st.pending_count = (st.pending_count || 0) + 1; }
    if (!op.done && i >= 0 && !S.cs.completions[i].validated) { st.pending_stars -= S.cs.completions[i].stars; st.pending_count--; S.cs.completions.splice(i, 1); }
  }
}
let flushing = false;
// Retrait d'un appareil de l'enfant (sortie du mode enfant, jeton périmé). Sans réseau : jeton gardé dans une file locale, envoyé au retour du réseau.
async function unpairDevice(tok) {
  if (!tok) return;
  try {
    const { error } = await sb.rpc("child_unpair", { p_token: tok });
    if (!error) return;
    if (!isNetErr(error)) return;
  } catch {}
  const q = store.get("unpairQueue", []); if (!q.includes(tok)) { q.push(tok); store.set("unpairQueue", q); }
}
let unpairing = false;
async function flushUnpair() {
  const q = store.get("unpairQueue", []); if (unpairing || !q.length || !navigator.onLine) return; unpairing = true;
  try {
    const rest = [];
    for (const tok of q) { try { const { error } = await sb.rpc("child_unpair", { p_token: tok }); if (error && isNetErr(error)) rest.push(tok); } catch { rest.push(tok); } }
    if (rest.length) store.set("unpairQueue", rest); else store.del("unpairQueue");
  } finally { unpairing = false; }
}
async function flushQueue() {
  if (flushing || !store.get("childToken")) return; flushing = true;
  try {
    let q = store.get("queue", []);
    while (q.length) {
      const op = q[0];
      let res;
      try { res = await sb.rpc("child_toggle", { p_token: store.get("childToken"), p_child: op.cid || null, p_routine: op.rid, p_day: op.day, p_done: op.done, p_source: op.source }); }
      catch (e) { res = { error: e }; }
      if (res.error && isNetErr(res.error)) { S.offline = true; break; }
      q.shift(); store.set("queue", q);
    }
    if (!q.length && S.offline) { S.offline = false; if (S.screen === "child" && (S.childNow || !kidsList())) await loadChild(); }
  } finally { flushing = false; }
}
function childToggle(rid, makeDone, source = "child") {
  const cs = S.cs, st = cs.stats, day = todayISO(), r = cs.routines.find(x => x.id === rid); if (!r) return;
  const i = cs.completions.findIndex(c => c.routine_id === rid && c.day === day);
  if (makeDone && i < 0) { cs.completions.push({ routine_id: rid, day, stars: r.stars, source, validated: false }); st.pending_stars = (st.pending_stars || 0) + r.stars; st.pending_count = (st.pending_count || 0) + 1; }
  else if (!makeDone && i >= 0) {
    if (cs.completions[i].validated) return toast(tp("kid.alreadyValidated"));
    st.pending_stars -= cs.completions[i].stars; st.pending_count--; cs.completions.splice(i, 1);
  }
  else return;
  store.set(ckey("childCache", cs.child.id), cs);
  const q = store.get("queue", []); q.push({ rid, day, done: makeDone, source, cid: cs.child.id }); store.set("queue", q);
  if (makeDone) {
    S.bump = true; render(); S.bump = false;
    const routines = cs.routines.map(x => ({ ...x, child_id: cs.child.id }));
    const main = ringOf(dueOn(routines, cs.child.id, day, cs.completions).filter(x => !x.is_bonus), day, cs.completions);
    const all = main.length && main.every(x => cs.completions.some(c => c.routine_id === x.id && c.day === day));
    celebrate(all);
    toast(all ? tp("kid.allDoneToast") : t("kid.bravoToast"));
  } else render();
  flushQueue();
}

/* ================= Notifications ================= */
function urlB64(base64) {
  const p = "=".repeat((4 - base64.length % 4) % 4), b = (base64 + p).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b); return Uint8Array.from([...raw].map(ch => ch.charCodeAt(0)));
}
async function getPushSub() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error(t("push.unsupported"));
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(t("push.blocked"));
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { data: vk, error } = await sb.rpc("get_vapid_public"); if (error) throw error;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(vk) });
  }
  return sub.toJSON();
}
// Mode enfant ici (EP-01, ADR-57) : le serveur rattache l'adresse d'envoi des rappels de ce téléphone aux lignes « Mode enfant ici » dont il reçoit les jetons (`sameDevice`)
const hereTokens = () => [...new Set(Object.values(store.get("sameDevice", {})).filter(Boolean))];
async function curEndpoint() {   // adresse d'envoi de l'adulte de ce téléphone ; rien tant que ses rappels ne sont pas activés
  if (!store.get("pushOn") || !("serviceWorker" in navigator)) return null;
  try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); return sub ? sub.endpoint : null; } catch { return null; }
}
// Lignes « Mode enfant ici » créées avant ce lot : l'adresse est notée à la prochaine ouverture par le parent, avec les mêmes heures et la même famille que le réglage (jamais une autre famille)
async function syncHereEndpoint() {
  try {
    const toks = hereTokens(); if (!toks.length || !S.family || !navigator.onLine) return;
    const fam = store.get("pushFamily") || ((S.families || []).length <= 1 ? S.family.id : null); if (fam !== S.family.id) return;
    const ep = await curEndpoint(); if (!ep) return;
    const key = ep.slice(-24) + "|" + toks.map(x => x.slice(0, 8)).sort().join(","); if (store.get("hereSync") === key) return;
    const reg = await navigator.serviceWorker.getRegistration(), j = (await reg.pushManager.getSubscription()).toJSON();
    const { error } = await sb.rpc("parent_push_subscribe", { p_family: fam, p_endpoint: ep, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_times: store.get("pushTimes", ["07:30", "18:00"]), p_locale: curLang(), p_tokens: toks });
    if (!error) store.set("hereSync", key);
  } catch {}
}
const LAST_TIME = "23:45";   // DT11-04 : un rappel après 23:45 ne serait jamais envoyé (le quart d'heure passe minuit)
const tooLate = times => times.some(v => v > LAST_TIME);
const readTimes = () => [$("#t1")?.value, $("#t2")?.value].filter(v => /^\d{2}:\d{2}$/.test(v || ""));
