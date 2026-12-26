# Harvexi web

The live Next.js application and its lockfile are in `web/`. The root `src/`, `local/` and `preview/` belong to earlier examples. The deployment configuration is [web/amplify.jsonc](web/amplify.jsonc).

For a fresh Codex Cloud checkout, run `bash cloud/web.sh setup` at the repository root to install the locked dependencies and run the web tests. Use `bash cloud/web.sh test` for repeat checks and rerun setup after lockfile changes. The tests work without AWS credentials, browser keys, Docker or a database connection. See [Cloud setup](docs/CLOUD.ar.md) for the separate connected build and local Docker options.

Production, preview and the original platform use the same Supabase data. Keep automated write tests on isolated fixtures. Keep variable values and local credentials out of Git and logs. GitHub changes and AWS deployments are separate operations.

Project skills live in `.agents/skills/`. Setup checks the bundled files and restores two pinned Markdown files directly from their author. To prepare just the skills, run `python3 cloud/skills.py --restore`. To verify only the Git files offline, use `python3 cloud/skills.py --bundled`. Review [sources and notices](cloud/licenses/README.md) before changing the lock. Keep downloaded engines, virtual environments and personal skill settings out of Git. The optional raster check uses the separate environment described in [Cloud setup](docs/CLOUD.ar.md).
