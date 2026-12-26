# Harvexi

[Web application](web/) · [Dashboard](web/src/app/dashboard/) · [API](web/src/app/api/) · [Field analytics](web/src/lib/geospatial/) · [Edge Functions](supabase/functions/)

## منصة الويب

داخل مجلد `web` توجد النسخة المستعادة من إصدار ٢٦ نوفمبر مع إعدادات معاينة AWS. يشمل التطبيق تسجيل الدخول، وسجلات الحقول وحدودها، والخرائط، وقراءات الأقمار الصناعية، ومقارنة المشاهد والتقارير. يستخدم حسابات Supabase الأصلية. أي تعديل تحفظه على بيانات حسابك من المعاينة يظهر أيضًا في المنصة القديمة.

[الدخول إلى الحقول](https://preview-qoon--harvexi.amplify.app/dashboard/fields) · [تسجيل الدخول](https://preview-qoon--harvexi.amplify.app/auth/login)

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

## Review scope

- Restored from the 26 November Vercel source. All 392 files in the original src tree matched Adham-AgriTech-AWS at c30a3c7 before adaptation. The initial AWS review package includes 57 page modules, 75 route modules and 14 verification scripts. Some routes are intentionally restricted or disabled. Counts do not imply service availability.
- The [AWS configuration](web/amplify.jsonc) and [existing migration files](web/migrations/) preserve Amplify Gen 3 preview history, including public sample scenes. Do not apply them to the shared Supabase project.
- Five Supabase Edge Functions and two shared TypeScript files are preserved separately. No deployment, scheduler configuration, database dump, customer rows, user sessions or signing keys are included.
- The preview uses email and password with the original Supabase project. Authentication requires an existing user session or a valid sign-in. New imagery retrieval, server-side observation storage, AI and weather each need their own runtime configuration. See [storage](web/src/lib/supabase/observations.ts) and [release checks](web/release-check.mjs) before enabling them.
- Mapbox requires an approved browser token. Public imagery remains available through [the map configuration](web/src/lib/maps/field-basemaps.ts). Treat the imagery used for navigation and a dated spectral reading as different products.
- AWS preview publication is manual. A Git push does not deploy this application. No GitHub Actions workflow is enabled by this change.
