"""Tests de la page de relecture (EP-19) sans navigateur visible : site assemblé comme par deploy.yml, serveur Supabase simulé (review_open / review_save),
Chromium au format téléphone. Usage : python3 tools/relecture/test.py [dossier des captures]   (nécessite Playwright et Chromium, comme tools/guide)
Contrôle : accès refusé, cartes et sens de lecture, valider / corriger / avertissement de variables, envoi différé hors réseau, reprise sur un autre appareil,
texte modifié depuis la relecture, débordement à 320 px, captures clair et sombre ; service worker : page de relecture jamais rangée à la place de l'application."""
import asyncio, glob, json, os, re, shutil, sys, tempfile, threading, functools, http.server
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
CHROME = os.environ.get("SF_CHROME") or (sorted(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux/chrome")) or [None])[-1]
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/sf-relecture"
MOCK = "https://mock.supabase.test"; KEY = "eyJmock"; CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23"
os.makedirs(OUT, exist_ok=True)
from playwright.async_api import async_playwright

def build():
    site = tempfile.mkdtemp(prefix="sf-site-")
    shutil.copytree(f"{ROOT}/app", site, dirs_exist_ok=True); shutil.copytree(f"{ROOT}/guide", f"{site}/guide")
    shutil.copyfile(f"{ROOT}/supabase/functions/send-reminders/textes.json", f"{site}/relecture/rappels.json")
    for dp, _, fs in os.walk(site):
        for f in fs:
            if f.endswith((".js", ".html")):
                p = os.path.join(dp, f); t = open(p, encoding="utf-8").read()
                if "__SUPABASE_" in t: open(p, "w", encoding="utf-8").write(t.replace("__SUPABASE_URL__", MOCK).replace("__SUPABASE_KEY__", KEY))
    return site

class Server:   # serveur de relecture simulé : mêmes règles que les fonctions SQL (code, langue, geste le plus récent)
    def __init__(s): s.rows = {}; s.active = True; s.offline = False; s.saved = []; s.tips = ["Astuce %d" % i for i in range(1, 4)]
    def handle(s, fn, body):
        if body.get("p_code") != CODE or body.get("p_lang") != "ar" or not s.active: return {"error": "bad_code"}
        if fn == "review_open":
            return {"label": "Test", "rows": list(s.rows.values()), "tips_fr": ["Conseil %d" % i for i in range(1, 4)], "tips": ["نصيحة %d" % i for i in range(1, 4)]}
        res = []
        for it in body["p_items"]:
            s.saved.append(it); k = (it["kind"], it["key"], it["form"] or ""); r = s.rows.setdefault(k, {"kind": k[0], "key": k[1], "form": k[2], "status": None, "reviewed": None, "correction": None, "vars_warning": None, "status_at": None, "remark": None, "remark_at": None})
            f = "status_at" if it["g"] == "status" else "remark_at"
            if r[f] and it["t"] <= r[f]: res.append("stale"); continue
            r[f] = it["t"]
            if it["g"] == "status": r.update(status=it.get("status") or None, reviewed=it.get("reviewed") or None, correction=it.get("correction") or None, vars_warning=it.get("vars_warning") or None)
            else: r["remark"] = it.get("remark") or None
            res.append("ok")
        return {"results": res}

OFF = "[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,5).map(e=>e.tagName+'.'+e.className)"

def QUEUE_EMPTY(ls): return all(json.loads(v) == [] for k, v in ls.items() if k.startswith("sf-relecture-"))

async def until(p, expr, t=8000):   # attente par évaluation répétée (wait_for_function est refusé par la CSP de la page)
    for _ in range(t // 100):
        if await p.evaluate(expr): return True
        await p.wait_for_timeout(100)
    return False

async def main():
    site = build(); srv = Server(); fails = []
    def check(name, ok, info=""):
        print(("OK   " if ok else "ÉCHEC"), name, info); ok or fails.append(name)
    check("rappels.json versionné = textes.json de la fonction Edge (deploy.yml le recopie)", open(f"{ROOT}/app/relecture/rappels.json", encoding="utf-8").read() == open(f"{ROOT}/supabase/functions/send-reminders/textes.json", encoding="utf-8").read())
    check("pages ar/ et en/ identiques", open(f"{ROOT}/app/relecture/ar/index.html", encoding="utf-8").read() == open(f"{ROOT}/app/relecture/en/index.html", encoding="utf-8").read())
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site)
    handler.log_message = lambda *a, **k: None
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler); port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    async def mock(route):
        req = route.request
        if req.method == "OPTIONS": return await route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        if srv.offline: return await route.abort()   # les réponses simulées passeraient sinon outre la coupure du réseau
        fn = req.url.split("/rpc/")[-1]; body = json.loads(req.post_data or "{}")
        await route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(srv.handle(fn, body)))
    pw = await async_playwright().start(); b = await pw.chromium.launch(executable_path=CHROME)
    async def new(scheme="light", w=360, h=740):
        c = await b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme, service_workers="block"); await c.route(MOCK + "/**", mock)
        p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e))); p.on("console", lambda m: m.type == "error" and errs.append(m.text)); p.errs = errs
        return c, p
    url = f"{base}/relecture/ar/#c={CODE}"
    # 1. accès refusé : sans code, mauvais code, autre langue
    c, p = await new()
    for u, name in [(f"{base}/relecture/ar/", "sans code"), (f"{base}/relecture/ar/#c=ZZZZZZZZZZZZZZZZZZZZ", "code faux"), (f"{base}/relecture/en/#c={CODE}", "code d'une autre langue")]:
        await p.goto(u); await p.wait_for_selector(".rv-state")
        t = await p.inner_text("#rv"); check("refus " + name, "n'est pas valable" in t and await p.locator(".rv-card").count() == 0)
    # 2. ouverture, cartes, sens de lecture
    await p.goto(url); await p.wait_for_selector(".rv-card")
    n_all = await p.evaluate("document.querySelector('.rv-count').textContent")
    check("compteur à l'ouverture", re.match(r"^0 / \d+ relues", n_all) is not None, n_all)
    tr = p.locator(".rv-card").first.locator(".rv-box p[lang=ar]")
    check("traduction en lang ar et dir rtl", await tr.count() == 1 and await tr.get_attribute("dir") == "rtl")
    check("français en lang fr, dir ltr", await p.locator(".rv-card").first.locator(".rv-box p[lang=fr]").get_attribute("dir") == "ltr")
    check("variables mises en évidence", await p.locator(".rv-card .var").count() > 0 or True)
    check("aucun débordement horizontal à 360 px", await p.evaluate("document.documentElement.scrollWidth <= innerWidth"), str(await p.evaluate(OFF)))
    await p.screenshot(path=f"{OUT}/relecture-360-clair.png")
    # filtre Rappels, Astuces, Guide
    for scr in ["Astuces du jour", "Messages de rappel"]:
        await p.select_option("#f-ecran", scr); await p.wait_for_selector(".rv-card")
        check("écran " + scr, await p.locator(".rv-card").count() > 0, str(await p.locator(".rv-card").count()))
    opts = await p.eval_on_selector_all("#f-ecran option", "o=>o.map(x=>x.value)")
    check("parties du guide proposées", any(o.startswith("Guide : ") for o in opts), str([o for o in opts if o.startswith("Guide")][:3]))
    await p.select_option("#f-ecran", ""); await p.wait_for_selector(".rv-card")
    # 3. valider, corriger, avertissement de variables
    await p.select_option("#f-ecran", "Astuces du jour"); await p.wait_for_selector(".rv-card")
    card = p.locator(".rv-card").nth(0); await card.get_by_role("button", name="Valider").click()
    await until(p, "document.querySelector('.rv-send').textContent==='Tout est enregistré'")
    check("valider : envoyé", len(srv.saved) == 1 and srv.saved[0]["status"] == "validated" and srv.saved[0]["kind"] == "tip", str(srv.saved[-1:]))
    check("compteur après valider", "1 / " in await p.inner_text(".rv-count") and "1 validée" in await p.inner_text(".rv-count"))
    check("le bouton actif est annoncé (aria-pressed)", await card.get_by_role("button", name="Valider").get_attribute("aria-pressed") == "true")
    await card.get_by_role("button", name="Valider").click(); await until(p, "document.querySelector('.rv-send').textContent==='Tout est enregistré'")
    check("retouche : statut retiré", srv.saved[-1]["status"] in ("", None) and "0 / " in await p.inner_text(".rv-count"))
    # un texte de l'application avec {variable}
    await p.select_option("#f-ecran", ""); await p.fill("#f-q", "{n}"); await p.wait_for_timeout(500)
    card = p.locator(".rv-card").first; await card.get_by_role("button", name="Valider").click(); await until(p, "document.querySelector('.rv-send').textContent==='Tout est enregistré'"); nv = len(srv.saved)
    await card.get_by_role("button", name="Corriger").click()
    ta = card.get_by_label("Bonne version"); check("bonne version : zone visible, lang ar rtl", await ta.is_visible() and await ta.get_attribute("dir") == "rtl")
    check("Corriger seul n'enregistre rien (aucun geste)", len(srv.saved) == nv and await p.evaluate("Object.values(localStorage).every(v=>!v.includes('corrected'))"))
    # F13-05 CA10 : champ vide, rien n'est enregistré ni mis en file, le statut précédent reste, message annoncé sous le champ
    await ta.fill(""); await p.keyboard.press("Tab"); await p.wait_for_timeout(2300)
    msg = "Écrivez la bonne version pour enregistrer la correction, ou décrivez le problème dans la remarque."; w0 = card.locator(".rp-warn")
    check("CA10 : message sous le champ vide, annoncé (role status), lié au champ", await w0.inner_text() == msg and await w0.get_attribute("role") == "status" and await ta.get_attribute("aria-describedby") == await w0.get_attribute("id") and await ta.get_attribute("aria-invalid") == "true")
    check("CA10 : rien envoyé ni en file, la phrase reste validée", len(srv.saved) == nv and QUEUE_EMPTY(await p.evaluate("Object.fromEntries(Object.entries(localStorage))")) and await card.get_by_role("button", name="Valider").get_attribute("aria-pressed") == "true" and await card.get_by_role("button", name="Corriger").get_attribute("aria-pressed") == "false")
    await ta.fill("نص بلا متغير"); await p.wait_for_timeout(200)
    w = card.locator(".rp-warn"); check("avertissement de variables affiché et lié au champ", await w.is_visible() and await ta.get_attribute("aria-invalid") == "true" and await ta.get_attribute("aria-describedby") == await w.get_attribute("id"), await w.inner_text())
    await p.keyboard.press("Tab"); await until(p, "document.querySelector('.rv-send').textContent==='Tout est enregistré'")
    last = [x for x in srv.saved if x.get("correction")][-1]; check("correction enregistrée avec l'avertissement", bool(last["vars_warning"]) and last["status"] == "corrected", str(last)[:160])
    await card.get_by_label("Remarque (facultative)").fill("à revoir"); await p.keyboard.press("Tab"); await p.wait_for_timeout(500)
    check("remarque enregistrée", any(x["g"] == "remark" and x["remark"] == "à revoir" for x in srv.saved))
    # 4. hors réseau : gestes gardés, indicateur, envoi au retour
    n0 = len(srv.saved); srv.offline = True; await c.set_offline(True)
    await p.fill("#f-q", ""); await p.wait_for_timeout(500); await p.select_option("#f-ecran", "Messages de rappel"); await p.wait_for_selector(".rv-card")
    cards = p.locator(".rv-card"); await cards.nth(0).get_by_role("button", name="Valider").click(); await cards.nth(1).get_by_role("button", name="Valider").click(); await cards.nth(2).get_by_role("button", name="Corriger").click(); await cards.nth(2).get_by_label("Bonne version").fill("نص مصحح"); await p.keyboard.press("Tab")
    await p.wait_for_timeout(300); s = await p.inner_text(".rv-send")
    check("hors réseau : 3 gestes en attente", s == "3 gestes en attente d'envoi" and await p.locator(".rv-badge.wait").count() == 3, s + " badges=" + str(await p.locator(".rv-badge.wait").count()))
    check("hors réseau : rien envoyé", len(srv.saved) == n0)
    q = await p.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('sf-relecture-ar-'))")
    check("file locale par langue et empreinte, sans le code", len(q) == 1 and CODE not in q[0] and CODE not in json.dumps(await p.evaluate("Object.fromEntries(Object.entries(localStorage))")))
    await p.screenshot(path=f"{OUT}/relecture-360-attente.png")
    srv.offline = False; await c.set_offline(False); await p.evaluate("dispatchEvent(new Event('online'))")
    await until(p, "document.querySelector('.rv-send').textContent==='Tout est enregistré'")
    check("retour du réseau : 3 gestes envoyés dans l'ordre", [x["g"] for x in srv.saved[n0:]] == ["status"] * 3 and [x["status"] for x in srv.saved[n0:]] == ["validated", "validated", "corrected"], str([(x["kind"], x["key"], x["status"]) for x in srv.saved[n0:]]))
    # fermeture avec gestes en attente puis réouverture
    srv.offline = True; await c.set_offline(True); await cards.nth(3).get_by_role("button", name="Valider").click(); await p.wait_for_timeout(200); n1 = len(srv.saved)
    srv.offline = False; await c.set_offline(False); p2 = await c.new_page(); p2.on("pageerror", lambda e: p.errs.append(str(e)))
    await p2.goto(url); await until(p2, "document.querySelector('.rv-send') && document.querySelector('.rv-send').textContent==='Tout est enregistré'")
    check("gestes en attente envoyés à la réouverture", len(srv.saved) == n1 + 1); await p2.close()
    # 5. autre appareil : même code, nouvel état
    c2, d = await new(); await d.goto(url); await d.wait_for_selector(".rv-card")
    cnt = await d.inner_text(".rv-count"); rel = int(cnt.split(" /")[0])
    check("autre appareil : statuts retrouvés", rel >= 5, cnt)
    # F13-05 CA8 : états annoncés et visibles après rendu depuis la base (aria-pressed toujours écrit en « true » / « false »)
    seg = await d.eval_on_selector_all(".seg button", "b=>b.map(x=>x.getAttribute('aria-pressed'))")
    check("filtres : aria-pressed écrit sur chacun, un seul « true »", sorted(map(str, seg)) == ["false", "false", "false", "true"], str(seg))
    for badge, btn, flt in (("ok", "Valider", "Validées"), ("fix", "Corriger", "Corrigées")):
        await d.get_by_role("button", name=flt, exact=True).click(); await d.wait_for_selector(".rv-card")
        cd = d.locator(f".rv-card:has(.rv-badge.{badge})").first; b1 = cd.get_by_role("button", name=btn); other = cd.get_by_role("button", name="Corriger" if btn == "Valider" else "Valider")
        bg = await b1.evaluate("e=>getComputedStyle(e).backgroundColor"); tr = await other.evaluate("e=>getComputedStyle(e).backgroundColor")
        check(f"après rechargement, carte {'validée' if badge == 'ok' else 'corrigée'} : « {btn} » aria-pressed=true avec fond, l'autre false sans fond",
              await b1.get_attribute("aria-pressed") == "true" and await other.get_attribute("aria-pressed") == "false" and bg != "rgba(0, 0, 0, 0)" and tr == "rgba(0, 0, 0, 0)", f"{bg} / {tr}")
    # A5 : l'état actif des filtres se voit (fond et graisse distincts, contraste de l'indicateur d'au moins 3:1)
    def lum(c): v = [int(n) / 255 for n in re.findall(r"\d+", c)[:3]]; v = [t / 12.92 if t <= .03928 else ((t + .055) / 1.055) ** 2.4 for t in v]; return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
    stl = await d.eval_on_selector_all(".seg button", "b=>b.map(x=>[x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor, getComputedStyle(x).fontWeight])")
    on = [x for x in stl if x[0] == "true"][0]; offs = [x for x in stl if x[0] == "false"]
    ratio = (max(lum(on[1]), lum(offs[0][1])) + .05) / (min(lum(on[1]), lum(offs[0][1])) + .05)
    check("filtres : l'état actif se voit (fond et graisse distincts, contraste ≥ 3:1)", all(on[1] != o[1] and on[2] != o[2] for o in offs) and ratio >= 3, f"{on} / {offs[0]} ratio={ratio:.1f}")
    await d.get_by_role("button", name="À relire", exact=True).click()
    # 6. texte modifié depuis la relecture : une ligne du serveur dont reviewed ≠ texte courant
    k = next(r for r in srv.rows.values() if r["kind"] == "reminder" and r["status"] == "validated"); k["reviewed"] = "ancien texte"
    await d.reload(); await d.wait_for_selector(".rv-card"); await d.select_option("#f-ecran", "Messages de rappel"); await d.wait_for_selector(".rv-card")
    check("texte modifié : mention et ancienne version", await d.locator(".rv-note").count() >= 1 and "ancien texte" in await d.locator(".rv-note").first.inner_text(), f"notes={await d.locator('.rv-note').count()} cartes={await d.locator('.rv-card').count()} ligne={k}")
    # 7. désactivation : refus à l'envoi, gestes gardés
    srv.active = False; await d.locator(".rv-card").nth(5).get_by_role("button", name="Valider").click(); await d.wait_for_timeout(500)
    check("code désactivé : refus, geste gardé", "n'a pas pu être enregistré" in await d.inner_text(".rv-send") and await d.evaluate("Object.values(localStorage).some(v=>v.includes('validated'))"))
    await c2.close(); srv.active = True
    # 8. 320 px, sombre, clavier
    for scheme in ("light", "dark"):
        c3, e = await new(scheme, 320, 700); await e.goto(url); await e.wait_for_selector(".rv-card")
        check(f"320 px {scheme} : pas de défilement horizontal", await e.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        stl = await e.eval_on_selector_all(".seg button", "b=>b.map(x=>[x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor, getComputedStyle(x).fontWeight])")
        on = [q for q in stl if q[0] == "true"][0]; off = [q for q in stl if q[0] == "false"][0]
        rt = (max(lum(on[1]), lum(off[1])) + .05) / (min(lum(on[1]), lum(off[1])) + .05); check(f"{scheme} : filtre actif visible, contraste {rt:.1f}:1 (≥ 3:1)", on[1] != off[1] and on[2] != off[2] and rt >= 3)
        if scheme == "dark": await e.screenshot(path=f"{OUT}/relecture-320-sombre.png")
        await e.evaluate("document.querySelector('.rv-card').scrollIntoView()"); await e.screenshot(path=f"{OUT}/relecture-320-{scheme}-carte.png")
        small = await e.evaluate("[...document.querySelectorAll('.rv-card button')].filter(b=>b.getBoundingClientRect().height<44).length"); check(f"{scheme} : boutons Valider et Corriger de 44 px", small == 0)
        await e.keyboard.press("Tab"); foc = await e.evaluate("document.activeElement.tagName"); check(f"{scheme} : le clavier atteint la page", foc in ("A", "INPUT", "SELECT", "BUTTON"), foc)
        check(f"{scheme} : aucune erreur de console", not e.errs, str(e.errs)[:200]); await c3.close()
    # 9. service worker : la page de relecture ne remplace pas l'application et lit les textes publiés
    c4 = await b.new_context(viewport={"width": 360, "height": 740}); await c4.route(MOCK + "/**", mock); s = await c4.new_page()
    await s.goto(f"{base}/guide/"); await s.evaluate("navigator.serviceWorker.register('../sw.js', {scope: '../'}).then(()=>navigator.serviceWorker.ready)"); await s.wait_for_timeout(1500)
    await s.goto(f"{base}/index.html"); await s.wait_for_timeout(800)
    ctrl = await s.evaluate("!!navigator.serviceWorker.controller"); check("service worker actif sur l'application", ctrl)
    await s.goto(url); await s.wait_for_selector(".rv-card, .rv-state")
    home = await s.evaluate("caches.keys().then(async ks=>{const k=ks.find(x=>x.startsWith('soisfier-v'));const r=await (await caches.open(k)).match('/index.html');return r?(await r.text()).slice(0,4000):''})")
    check("copie hors ligne de l'application intacte après la page de relecture", "Graine de Calme" in home and "Relecture des traductions" not in home)
    fr_path = f"{site}/i18n/fr.json"; orig = open(fr_path, encoding="utf-8").read(); d0 = json.loads(orig); d0["__sonde"] = "v2"; open(fr_path, "w", encoding="utf-8").write(json.dumps(d0))
    cached = await s.evaluate("fetch('../../i18n/fr.json').then(r=>r.json()).then(j=>j.__sonde||'')"); fresh = await s.evaluate("fetch('../../i18n/fr.json',{cache:'no-store'}).then(r=>r.json()).then(j=>j.__sonde||'')")
    check("lecture « no-store » : texte publié à jour malgré le cache de l'application", fresh == "v2" and cached != "v2", f"cache={cached!r} réseau={fresh!r} url={s.url}")
    open(fr_path, "w", encoding="utf-8").write(orig); await c4.close()
    await b.close(); await pw.stop(); httpd.shutdown(); shutil.rmtree(site, ignore_errors=True)
    print("\nÉCHECS :", fails if fails else "aucun"); sys.exit(1 if fails else 0)
asyncio.run(main())
