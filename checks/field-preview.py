"""Read-only checks of public imagery, redirects and auth contract. No user data."""

from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout
import sys, os, json

host = sys.argv[1].rstrip("/")
dest = Path(__file__).resolve().parents[1] / "reports"
targets = {
    "http://127.0.0.1:3973": "local-",
    "https://preview-qoon--harvexi.amplify.app": "preview-",
    "https://harvexi.com": "production-apex-",
    "https://www.harvexi.com": "production-www-",
}
if host not in targets or not __debug__:
    raise SystemExit("Use an approved Harvexi host and enable assertions.")
prefix = targets[host]
dest.mkdir(exist_ok=True)
env = {k: os.environ[k] for k in ("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY")}
if os.environ.get("NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN"):
    raise SystemExit("Run this check only with the public no-token basemap configuration.")
with sync_playwright() as pw:
    chrome = next(
        (
            str(x)
            for x in Path.home().glob(
                "Library/Caches/ms-playwright/chromium-*/chrome-*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
            )
        ),
        None,
    )
    b = pw.chromium.launch(executable_path=chrome, headless=True, args=["--disable-webgl"])
    p = b.new_page(viewport={"width": 1380, "height": 860}, service_workers="block")
    p.set_default_timeout(20000)
    errors = []
    tiles = {}
    proof = []

    def record(r):
        if r.ok and "image/" in r.headers.get("content-type", "") and not r.url.startswith(host):
            key = urlparse(r.url).hostname
            tiles[key] = tiles.get(key, 0) + 1

    def intercept(route):
        req = route.request
        if urlparse(req.url).hostname == "api.mapbox.com":
            return route.abort()
        if req.method == "OPTIONS" and req.url.startswith(env["NEXT_PUBLIC_SUPABASE_URL"]):
            return route.fulfill(
                status=204,
                headers={
                    "access-control-allow-origin": host,
                    "access-control-allow-headers": "apikey,authorization,content-type,x-client-info,x-supabase-api-version",
                    "access-control-allow-methods": "POST,OPTIONS",
                },
            )
        if req.method not in ["GET", "HEAD", "OPTIONS"]:
            proof.append(
                [
                    req.url.split("?")[0] == env["NEXT_PUBLIC_SUPABASE_URL"] + "/auth/v1/token",
                    req.headers.get("apikey") == env["NEXT_PUBLIC_SUPABASE_ANON_KEY"],
                ]
            )
            return route.fulfill(
                status=400,
                json={"error": "invalid_grant", "message": "Invalid login credentials"},
                headers={"access-control-allow-origin": host},
            )
        return route.continue_()

    p.route("**/*", intercept)
    p.on("response", record)
    p.on("pageerror", lambda e: errors.append(str(e).split("?")[0][:100]))

    def shot(n):
        p.evaluate("document.fonts.ready")
        p.wait_for_timeout(480)
        print(n, tiles, "runtime", errors, flush=True)
        p.screenshot(path=dest / (prefix + n + ".jpg"), quality=90)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    try:
        landing = p.goto(host + "/", wait_until="domcontentloaded", timeout=45000)
        assert landing.ok and p.url == host + "/"
        p.locator('main a[href="/map"]').first.wait_for()
        p.locator('a[href^="/auth/login"]').first.wait_for(state="attached")
        p.wait_for_function("() => [...document.images].some(i=>i.complete && i.naturalWidth>200)")
        shot("home")
        result = p.goto(host + "/map?lang=ar", wait_until="domcontentloaded", timeout=45000)
        assert result.ok and p.url == host + "/map?lang=ar"
        p.locator(".leaflet-tile-loaded").first.wait_for()
        try:
            p.wait_for_function(
                """() => {
                    const images = [...document.querySelectorAll("img.leaflet-tile")]
                    return images.length > 0 && images.every(i => i.complete && i.naturalWidth > 0)
                }""",
                timeout=45000,
            )
        except PlaywrightTimeout:
            print("Unloaded tiles by host", p.evaluate(
                """() => [...document.querySelectorAll('img.leaflet-tile')]
                   .filter(i => !i.complete || !i.naturalWidth)
                   .reduce((out, i) => {
                     const key = new URL(i.src).hostname + (i.complete ? " failed" : " pending")
                     out[key] = (out[key] || 0) + 1
                     return out
                   }, {})"""
            ), flush=True)
            shot("world-timeout")
            raise
        shot("world")
        assert p.locator(".hvExplorer").get_attribute("dir") == "rtl"
        p.locator(".hvWorld a").click()
        p.get_by_text("0.640", exact=True).wait_for()
        p.locator(".leaflet-overlay-pane svg image").first.wait_for(state="attached")
        p.wait_for_function(
            """()=>document.querySelector('path.leaflet-interactive')?.getBoundingClientRect().height>180 && document.querySelectorAll('img[src*="data.geopf.fr"].leaflet-tile-loaded').length>4"""
        )
        p.wait_for_timeout(1300)
        shot("archive")
        assert p.evaluate("""() => {
   const box=document.querySelector('.referenceMap').getBoundingClientRect()
   const p=document.querySelector('path.leaflet-interactive').getBoundingClientRect()
   return p.left>=box.left && p.right<=box.right && p.top>=box.top && p.bottom<box.bottom-22
  }""")
        p.locator("input[type=range]").focus()
        p.keyboard.press("Home")
        p.wait_for_function(
            """()=>document.querySelector('.leaflet-overlay-pane svg.leaflet-image-layer')?.style.opacity==='0' || [...document.querySelectorAll('.leaflet-overlay-pane svg')].some(s=>s.style.opacity==='0')"""
        )
        p.keyboard.press("End")
        assert p.locator(".leaflet-overlay-pane svg image").count() == 2
        assert p.locator(".leaflet-overlay-pane svg path.leaflet-interactive").count() == 6
        assert p.locator(".hvDates button").count() == 10
        p.locator("aside a").first.click()
        p.locator(".hvWorld").wait_for()
        p.locator(".hvWorld a").click()
        p.wait_for_function(
            """()=>document.querySelector('path.leaflet-interactive')?.getBoundingClientRect().height>180"""
        )
        p.locator(".leaflet-overlay-pane svg image").first.wait_for(state="attached")
        p.wait_for_timeout(450)
        assert p.locator("path.leaflet-interactive").first.bounding_box()["height"] > 180
        img = lambda: p.locator(".leaflet-overlay-pane svg image").first.get_attribute("href")
        prev = img()
        p.locator(".hvOptions button").nth(3).click()
        p.locator(".hvOptions button[aria-pressed=true]").filter(has_text="NDMI").wait_for()
        assert img() != prev
        p.locator(".hvOptions button").nth(1).click()
        p.locator('image[href="/field-archive/2025-06-18.png"]').first.wait_for(state="attached")
        p.locator(".hvDates button").nth(4).click()
        p.locator('image[href="/field-archive/2025-06-16.png"]').first.wait_for(state="attached")
        p.locator(".leaflet-control-zoom-out").click()
        p.wait_for_timeout(1500)
        shot("rgb")
        p.locator(".hvOptions button").first.click()
        p.locator(".leaflet-overlay-pane svg image").first.wait_for(state="detached")

        # Stress two rapid choices. Force the next field request to stay pending while a layer changes.
        def delay_field(route):
            p.wait_for_timeout(300)
            route.continue_()

        p.route("**/field-archive/f2.json", delay_field)
        p.locator("select").select_option("f2")
        p.locator(".hvOptions button").nth(2).click()
        p.locator(".hvValue bdi").first.wait_for()
        assert p.locator("select").input_value() == "f2", urlparse(p.url).query
        selected = parse_qs(urlparse(p.url).query)
        assert (selected["f"], selected["layer"], selected["date"]) == (["f2"], ["NDVI"], ["2025-06-16"])
        assert p.locator(".hvValue bdi").first.inner_text() == format(
            next(
                f
                for f in json.loads((dest.parent / "web/public/field-archive/f2.json").read_text())
                if f["date"] == "2025-06-16"
            )["layers"]["NDVI"]["summary"]["mean"],
            ".3f",
        )
        p.locator(".lang").click()
        p.locator("main[dir=ltr]").wait_for()
        p.set_viewport_size({"width": 390, "height": 844})
        p.locator(".hvFit").click()
        p.wait_for_timeout(1150)
        shot("archive-mobile")
        p.locator("header .hvPrimary").click()
        p.wait_for_url("**/auth/login**")
        p.locator("#password").wait_for()
        assert not p.locator("#password").get_attribute("minlength")
        assert parse_qs(urlparse(p.url).query)["next"] == ["/dashboard/fields"]
        p.locator("button[aria-controls=password]").click()
        assert p.locator("#password").get_attribute("type") == "text"
        p.locator("button[aria-controls=password]").click()
        p.evaluate('window.scrollTo({top:0,behavior:"instant"})')
        shot("sign-in-mobile")
        p.locator("#email").fill("contract@example.invalid")
        p.locator("#password").fill("only-intercepted")
        p.locator("form button[type=submit]").click()
        p.locator("form [role=alert]").wait_for()
        print("intercepted login endpoint and public key", proof, flush=True)
        assert proof == [[True, True]]
        unauthenticated = p.request.get(host + "/api/fields", max_redirects=0)
        assert unauthenticated.status == 401 and "no-store" in unauthenticated.headers.get("cache-control", "")
        for path in [
            "/dashboard/fields",
            "/dashboard/fields/map?layer=index",
            "/dashboard/fields/map?atlas=1&field_id=demo",
        ]:
            target = urlparse(p.request.get(host + path).url)
            assert target.netloc == urlparse(host).netloc
            assert target.path == "/auth/login" and parse_qs(target.query)["next"] == [path]
        r = p.request.get(host + "/dashboard/fields/map?atlas=1&lang=ar&f=f0&date=2025-06-18")
        assert r.ok and urlparse(r.url).path == "/map"
        expected = {"atlas": ["1"], "lang": ["ar"], "f": ["f0"], "date": ["2025-06-18"]}
        assert parse_qs(urlparse(r.url).query) == expected
        r = p.request.get(host + "/dashboard/fields/map?atlas=1&lang=en&f=invalid&other=ignored")
        assert r.ok and urlparse(r.url).path == "/map"
        assert parse_qs(urlparse(r.url).query) == {"atlas": ["1"], "lang": ["en"]}
        assert not errors
        assert tiles.get("tiles.maps.eox.at", 0) > 0 and tiles.get("data.geopf.fr", 0) > 0
        print("PASS", host, flush=True)
    finally:
        b.close()
