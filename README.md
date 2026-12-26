# Harvexi

[Web application](web/) · [Dashboard](web/src/app/dashboard/) · [API](web/src/app/api/) · [Field analytics](web/src/lib/geospatial/) · [Edge Functions](supabase/functions/)

[تقرير النشر الحي](docs/RELEASE-2026-12-26.ar.md) · [دليل التشغيل وسجل المشكلات](docs/WEB-OPERATIONS.ar.md) · [فحص النطاقات](checks/domain-parity.py)

## منصة الويب

داخل مجلد `web` توجد النسخة المستعادة من إصدار ٢٦ نوفمبر المنشورة على AWS. يشمل التطبيق تسجيل الدخول، وسجلات الحقول وحدودها، والخرائط، وقراءات الأقمار الصناعية، ومقارنة المشاهد والتقارير. يستخدم حسابات Supabase الأصلية. أي تعديل تحفظه على بيانات حسابك من الإنتاج أو المعاينة يظهر أيضًا في المنصة القديمة لأن قاعدة Supabase مشتركة. راجع مشكلة رابط تأكيد التسجيل في دليل التشغيل قبل اختبار حساب جديد.

[الموقع الحي](https://www.harvexi.com/) · [خريطة العالم](https://www.harvexi.com/map?lang=ar) · [حقل من الأرشيف](https://www.harvexi.com/map?atlas=1&lang=ar) · [الدخول إلى الحقول](https://www.harvexi.com/dashboard/fields) · [تسجيل الدخول](https://www.harvexi.com/auth/login)

[النطاق الجذري](https://harvexi.com/) · [معاينة AWS](https://preview-qoon--harvexi.amplify.app/)

## Interactive imagery

[Public map](web/src/app/map/) · [Private field workspace](web/src/app/dashboard/fields/) · [Measurement renderer](web/src/components/maps/projected-raster.tsx) · [Archive tests](web/scripts/verify-public-archive.cjs)

- `/map` opens the satellite basemap without a login. `/map?atlas=1&lang=ar` opens the public field archive. Change `ar` to `en` for English.
- Six illustrative field boundaries have ten usable observations apiece across eleven possible dates in 2025. The archive is derived from the public scenes in the supplied Harvexi design package. NDVI and EVI use a 10 m grid. NDRE and NDMI use a 20 m grid. Changes compare pixels that were valid on both dates. RGB and index images are clipped to the field boundary. Surrounding imagery has its own acquisition dates.
- The field archive includes modified Copernicus Sentinel data (2025). The public reference area can display © IGN BD ORTHO® aerial tiles via Géoplateforme. Other basemap credits and licenses are in [data credits](web/src/app/data-credits/page.tsx) and on the map.
- `/dashboard/fields` and private API routes require an authenticated session. The archive does not retrieve private fields. The root `src` directory belongs to the previous sample. Work on the full platform in `web/src`.

## Docker and Codex

[Codex Cloud setup](docs/CLOUD.ar.md) · [AWS settings snapshot](cloud/harvexi.json)

Run `bash cloud/web.sh setup` from a clean checkout for the locked web dependencies and tests. Use `node cloud/settings.mjs --require-env` to verify the two browser variables against the AWS snapshot without printing them.

[Local container and MCP guide](docs/DOCKER.ar.md) · [Compose](compose.yaml) · [MCP verification](checks/docker-mcp.py)

Build the isolated test image with `docker compose --profile tools build checks` and run `docker compose --profile tools run --rm -T --no-deps checks`. For the web service, provide the two public Supabase settings and run `containers/web.sh up`. Use an isolated Supabase project for write tests.

## Run the web application

Use Node.js 26 and npm. Start in the repository root. Supply `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in a private `web/.env.local` for a compatible project before building. The second variable is a browser key subject to user permissions. Never place a privileged key in a public variable. Use an isolated project for write tests.

```sh
cd web
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
npm start
```

Open [localhost](http://127.0.0.1:3003). The application and dependency lockfile live under `web/`. Commands in the [earlier offline sample](SAMPLE.md) operate on different code.

## Release scope

- Restored from the 26 November Vercel source. All 392 files in the original src tree matched Adham-AgriTech-AWS at c30a3c7 before adaptation. The initial AWS review package includes 57 page modules, 75 route modules and 14 verification scripts. The interactive map revision adds a public page and an archive verification suite. Some routes are intentionally restricted or disabled. Counts do not imply service availability.
- The [AWS configuration](web/amplify.jsonc) and [existing migration files](web/migrations/) preserve Amplify Gen 3 migration history, including public sample scenes. Do not apply them to the shared Supabase project.
- Five Supabase Edge Functions and two shared TypeScript files are preserved separately. No deployment, scheduler configuration, database dump, customer rows, user sessions or signing keys are included.
- Production and preview use email and password with the original Supabase project. Authentication requires an existing user session or a valid sign-in. New imagery retrieval, server-side observation storage, AI and weather each need their own runtime configuration. See [storage](web/src/lib/supabase/observations.ts) and [release checks](web/release-check.mjs) before enabling them.
- Mapbox requires an approved browser token. Public imagery remains available through [the map configuration](web/src/lib/maps/field-basemaps.ts). Treat the imagery used for navigation and a dated spectral reading as different products.
- Both AWS environments use manual deployments. A Git push does not deploy this application. No GitHub Actions workflow is enabled by this change.

## Browser regression check

The [domain check](checks/domain-parity.py) checks the homepage, public routes, private redirects, anonymous API responses and byte-level matches of three public assets against the local release. Use `python3 checks/domain-parity.py preview` or `python3 checks/domain-parity.py www apex` from the matching checkout.

The [Playwright script](checks/field-preview.py) opens the homepage and public archive in an isolated Chromium session. It checks desktop and mobile layouts, zoom and field selection, deliberately delays one image series, verifies the rendered value, and intercepts a synthetic sign-in before it can leave the browser. It requires the open imagery configuration. It does not prove that an individual account can sign in.

Use Python with Playwright 1.57 and its Chromium browser. Run the web build with the two public Supabase variables above available in the process environment. Start the server from `web` with `node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3973`. In another shell with the same public variables, run from the repository root.

```sh
python3 checks/field-preview.py http://127.0.0.1:3973
```

Screenshots are kept under the ignored `reports/` directory. Keep credentials and browser profiles out of the repository.
