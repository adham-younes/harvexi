# Harvexi local integration

Run from the repository root with Node 26 and npm.

```sh
npm ci --prefix local --ignore-scripts --no-audit --no-fund
sh local/build.sh
node local/test.mjs
node local/server.mjs
```

Open http://127.0.0.1:8735/dashboard/fields/map in a browser. Only loopback is accepted. Do not publish this directory, run it behind a proxy, or attach sensitive data. No authentication. SQLite holds notes in local/monitor.sqlite. Tests use a temporary database. Public archived fixtures are ready for use. The optional GIS preparation scripts require separate, untracked source rasters and STAC manifests. Credits are in preview/sources.html. See local/icon-license.txt and preview/fonts.

Only the portable monitor, selected legacy modules and test fixtures belong in this repository. The adjacent recovered Next.js source, production environment, private datasets, AWS migration and local plans are excluded. No root npm build. The app is not configured for cloud deployment.

Use sh android/build.sh with JDK 17, Android platform 36 and Build Tools 36.0.0. This builds an unsigned Android sample for review. Its local-only network policy permits HTTP to localhost for development with adb reverse tcp:8735 tcp:8735. A signed development build is required to install. No signing or distribution is configured. Never release this build.

Workflows run tests and create review artifacts only. No provider credentials, deployments, generated signing keys or publishing steps.
