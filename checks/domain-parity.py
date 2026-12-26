"""Read-only checks for Harvexi. Run on the same checkout as the release.
This script never follows redirects, sends cookies or submits forms.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import sys
from urllib.error import HTTPError
from urllib.parse import urljoin, urlparse, parse_qs
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


ROOT = Path(__file__).resolve().parents[1]
ORIGINS = {
    "local": "http://127.0.0.1:3973",
    "preview": "https://preview-qoon--harvexi.amplify.app",
    "www": "https://www.harvexi.com",
    "apex": "https://harvexi.com",
}
PUBLIC = ("/", "/map?lang=ar", "/map?atlas=1&lang=en", "/auth/login",
          "/auth/signup", "/auth/forgot-password", "/data-credits")
ASSETS = ("/field-archive/f0.json", "/field-archive/2025-06-18.png", "/sw.js")
GATED = ("/dashboard", "/dashboard/fields", "/dashboard/fields/map?field_id=demo")
APIS = ("/api/fields", "/api/farms", "/api/observations")
ARCHIVE = "/dashboard/fields/map?atlas=1&lang=ar&f=f0&date=2025-06-18"


def check(host, path):
    url = host + path
    req = Request(url, headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity"})
    try:
        result = build_opener(NoRedirect).open(req, timeout=30)
    except HTTPError as exc:
        result = exc
    except OSError as exc:
        return (path, type(exc).__name__, False)
    with result:
        status = result.status
        if path in PUBLIC:
            passed = status == 200 and result.headers.get_content_type() == "text/html"
            if passed:
                data = result.read(2_000_000)
                passed = b"/_next/static/" in data and b"Harvexi" in data
        elif path in ASSETS:
            expected = (ROOT / "web/public" / path.lstrip("/")).read_bytes()
            passed = status == 200 and sha256(result.read(len(expected)+1)).digest() == sha256(expected).digest()
        elif path in APIS:
            passed = status == 401 and "no-store" in result.headers.get("Cache-Control", "").lower()
        else:
            target = urlparse(urljoin(url, result.headers.get("Location", "")))
            passed = status in (302, 303, 307, 308) and target.scheme == urlparse(host).scheme and target.netloc == urlparse(host).netloc
            if path == ARCHIVE:
                passed = passed and target.path == "/map" and parse_qs(target.query) == parse_qs(urlparse(path).query)
            else:
                passed = passed and target.path == "/auth/login" and parse_qs(target.query) == {"next": [path]}
    return (path, status, passed)


if __name__ == "__main__":
    targets = sys.argv[1:] or ["www", "apex"]
    if set(targets) - ORIGINS.keys():
        sys.exit("Choose local, preview, www or apex.")
    failed = False
    with ThreadPoolExecutor(max_workers=3) as pool:
        for name in targets:
            paths = PUBLIC + ASSETS + GATED + APIS + (ARCHIVE,)
            rows = list(pool.map(lambda path: check(ORIGINS[name], path), paths))
            for path, status, ok in rows:
                print(name, status, "PASS" if ok else "FAIL", path)
                failed |= not ok
            print(name, sum(ok for _, _, ok in rows), "of", len(rows), flush=True)
    sys.exit(int(failed))
