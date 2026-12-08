/* SoisFier – service worker : hors ligne + notifications */
const CACHE = "soisfier-v38.1";
// Vitrine provisoire : jamais mise en cache, toujours servie en direct (retours des bêta-testeurs sur la dernière version).
const VITRINE = new URL("vitrine/", self.registration.scope).pathname;
// Page de relecture des traductions (EP-19, ADR-80) : hors service worker (sinon sa navigation remplacerait la copie hors ligne de l'application sous ./index.html), toujours servie par le réseau.
const RELECTURE = new URL("relecture/", self.registration.scope).pathname;
// Aperçu d'une branche (/preview/) : jamais servi par le service worker de la production (il a le sien).
const APERCU = new URL("preview/", self.registration.scope).pathname;
// Mode d'emploi (EP-09, DT14-09) : les 3 pages, le script et la feuille de style sont gardés pour le hors ligne ; réseau d'abord, copie seulement si le réseau manque.
const PREFIX = CACHE.slice(0, CACHE.indexOf("-v") + 1);   // « soisfier- » ; « apercu-soisfier- » dans l'aperçu
const GUIDE = new URL("guide/", self.registration.scope).pathname;
const GUIDE_FILES = ["./guide/", "./guide/en/", "./guide/ar/", "./guide/guide.js", "./guide/guide.css", "./guide/antiframe-2.js", "./guide/antiframe-2.css"];
const LANGCACHE = "soisfier-lang";   // langue de l'appareil (écrite par l'application, entrée ./sf-lang) : survit aux changements de version
const CORE = ["./", "./index.html", "./css/tokens.css", "./css/app.css", "./js/config.js", "./js/core.js", "./js/garden.js", "./js/rules.js", "./js/ui.js", "./js/premium.js", "./js/parent.js", "./js/child.js", "./js/data.js", "./js/forms.js", "./js/report.js", "./js/scan.js", "./vendor/supabase.min.js", "./vendor/qrcode.min.js", "./vendor/jsqr.min.js", "./js/antiframe-2.js", "./css/antiframe-2.css", "./js/actions.js", "./js/holidays.js", "./js/actions-parent.js", "./js/actions-family.js", "./js/boot.js",
  "./i18n/fr.json", "./i18n/en.json", "./manifest.webmanifest", "./icons/app-192.png", "./icons/app-512.png", "./icons/app.svg"];
// EP-15 : dessins et polices, fichiers immuables (nom = version), aussi gardés pour le hors ligne ; à l'installation, recopiés de l'ancien cache s'ils y sont, sinon téléchargés
const IMMUTABLE = ["./img/icons-1.svg", "./fonts/baloo-2-latin-600-normal.woff2", "./fonts/atkinson-hyperlegible-next-latin-400-normal.woff2", "./fonts/atkinson-hyperlegible-next-latin-700-normal.woff2",
  "./fonts/baloo-bhaijaan-2-arabic-400-normal.woff2", "./fonts/baloo-bhaijaan-2-arabic-600-normal.woff2", "./fonts/baloo-bhaijaan-2-arabic-700-normal.woff2"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE.map(u => new Request(u, { cache: "reload" })));   // v28c : jamais depuis le cache HTTP du navigateur (fichiers de la livraison précédente)
    for (const u of IMMUTABLE) {
      let hit = null;
      for (const k of await caches.keys()) if (k !== CACHE && k.startsWith(PREFIX)) { hit = await (await caches.open(k)).match(u); if (hit) break; }
      if (hit) await c.put(u, hit); else await c.add(new Request(u, { cache: "reload" }));
    }
    // Le français et l'anglais (langue de secours) sont préchargés ; les autres langues déjà utilisées sur l'appareil sont reprises, à jour.
    const used = new Set();
    for (const k of await caches.keys()) if (k !== CACHE) for (const r of await (await caches.open(k)).keys()) if (/\/i18n\/\w+\.json$/.test(new URL(r.url).pathname)) used.add(r.url);
    for (const u of used) try { await c.add(u); } catch (_) {}
    for (const u of GUIDE_FILES) try { await c.add(new Request(u, { cache: "reload" })); } catch (_) {}   // hors de la portée (domaine futur) ou absent : sans effet sur l'installation
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== LANGCACHE && k.startsWith(PREFIX)) await caches.delete(k);   // seulement les anciennes versions de CETTE application (l'aperçu, préfixe « apercu- », n'efface jamais la production)
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return; // données : toujours en direct
  if (url.origin === self.location.origin && url.pathname.startsWith(VITRINE)) return; // vitrine : hors service worker
  if (url.origin === self.location.origin && url.pathname.startsWith(APERCU)) return; // aperçu : hors service worker de la production
  if (url.origin === self.location.origin && url.pathname.startsWith(RELECTURE)) return; // relecture : hors service worker (ADR-80)
  if (req.cache === "no-store") return; // lecture demandée sans cache (textes publiés lus par la page de relecture) : toujours le réseau
  const cacheable = url.origin === self.location.origin;   // EP-14 : plus aucune ressource externe (DT00-06)
  if (!cacheable) return;
  // Mode d'emploi : réseau d'abord (jamais une version périmée en ligne), copie gardée seulement hors ligne
  if (url.origin === self.location.origin && url.pathname.startsWith(GUIDE) && (req.mode === "navigate" || /\.(js|css)$/.test(url.pathname))) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), key = url.origin + url.pathname;
      const net = fetch(req).then(res => { if (res && res.ok) c.put(key, res.clone()); return res; }).catch(() => null);
      const late = new Promise(r => setTimeout(() => r(null), 4000));
      const res = await Promise.race([net, late]);
      if (res) return res;
      const hit = await c.match(key);
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || Response.error();
    })());
    return;
  }
  // v28c : la page (navigation) vient du réseau d'abord, pour annoncer tout de suite une nouvelle version ; cache en secours (hors ligne ou réseau lent)
  if (req.mode === "navigate" && url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const net = fetch(req, { cache: "no-store" }).then(res => { if (res && res.ok) c.put("./index.html", res.clone()); return res; }).catch(() => null);
      const late = new Promise(r => setTimeout(() => r(null), 3000));
      const res = await Promise.race([net, late]);
      if (res) return res;
      const hit = (await c.match(req, { ignoreSearch: true })) || (await c.match("./index.html"));
      if (hit) { e.waitUntil(net); return hit; }
      return (await net) || Response.error();
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: req.mode === "navigate" });
    const net = fetch(req).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (req.mode === "navigate") return (await c.match("./index.html")) || Response.error();
    return Response.error();
  })());
});

// v28c : l'app demande la version qui la sert (affichée dans Famille › Compte et sauvegarde)
self.addEventListener("message", e => { if (e.data === "version" && e.source) e.source.postMessage({ version: CACHE }); });

// Textes de secours d'une notification (DT11-02) : clés push.fallback (texte) et app.name (titre) du dictionnaire de la langue de l'appareil (lue dans ./sf-lang), anglais à défaut
async function fallbackText() {
  const NEUTRAL = { body: "Today's routines", title: "Gentle Seed" };
  try {
    const l = await (await caches.open(LANGCACHE)).match("./sf-lang");
    const lang = l ? (await l.text()).trim() : "en";
    const c = await caches.open(CACHE); const out = {};
    for (const code of [/^\w{2}$/.test(lang) ? lang : "en", "en"]) {
      const r = await c.match("./i18n/" + code + ".json"); if (!r) continue;
      const j = await r.json();
      if (!out.body && j.push && j.push.fallback) out.body = j.push.fallback;
      if (!out.title && j.app && j.app.name) out.title = j.app.name;
    }
    return { body: out.body || NEUTRAL.body, title: out.title || NEUTRAL.title };
  } catch (_) {}
  return NEUTRAL;
}

// Dessin de la routine dans la notification (ADR-63) : icon_key (identifiant résolu, éventuellement ar.<id>) → img/notif/<clé>.png ; forme vérifiée, sinon logo
const ICON_KEY = /^(ar\.)?[0-9a-f]{1,6}(-[0-9a-f]{1,6}){0,6}$/;

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const fb = d.body && d.title ? null : await fallbackText();
    const body = d.body || fb.body, icon = typeof d.icon_key === "string" && ICON_KEY.test(d.icon_key) ? "img/notif/" + d.icon_key + ".png" : "icons/app-192.png";
    await self.registration.showNotification(d.title || fb.title, {
      body, icon, badge: "icons/badge-96.png", tag: "soisfier-rappel", renotify: true, vibrate: [80, 40, 80]
    });
  })());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  })());
});
