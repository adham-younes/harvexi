# Harvexi field monitor

This review branch contains the bilingual field map, public imagery archive, selected geospatial modules, a loopback-only notes service and an unsigned Android development client. There are no deployment workflows on this branch. No cloud credentials or third-party access tokens are required for these samples.

## Local review with notes

Use Node 26, npm and a POSIX shell from this repository's root. Install only the packages locked under `local/`.

```sh
npm ci --prefix local --ignore-scripts --no-audit --no-fund
sh local/build.sh
node local/test.mjs
node local/server.mjs
```

Open [the home page](http://127.0.0.1:8735/) or inspect the [southwest point](http://127.0.0.1:8735/dashboard/fields/map?lang=ar&site=sw). Switch to English using the language control. The July 28, 2024 NDVI sample at this point reads 0.203 and the field mean rounds to 0.630.

The API uses SQLite in `local/monitor.sqlite`. The service has no user authentication. Keep it on loopback, without a proxy, private farm data or production credentials. `HV_PORT` and `HV_DB` select an alternative local port and database. The test suite starts a disposable server and verifies that a note survives a restart, stays with its field and rejects invalid coordinates and inputs. Use SQLite's backup API to protect a real local review database before replacing a working directory. Keep that backup separate from every source archive.

## Read-only review build

Use the same local dependencies, Info-ZIP `zip` and `unzip`. Run from a clean checkout. The packaging command regenerates `delivery/dist` and the review ZIP. The verifier matches all extracted bytes to an explicit set of expected files, checks sample data, pixel statistics and terrain dimensions, and prints the archive SHA-256.

```sh
node delivery/package.mjs
node delivery/verify.mjs
python3 -m http.server 8736 --directory delivery/dist --bind 127.0.0.1
```

Open [the static map](http://127.0.0.1:8736/dashboard/fields/map/?lang=en). This variant fetches only bundled samples and has no note submission, administration, account or live provider connection. Visit the map directly and refresh it. Check that the field and language survive the refresh, that NDRE is unavailable on Landsat, and that changing dates, comparison, terrain and image retry work. Screen the archive again after every change. `delivery/amplify.jsonc` is a draft for a separate preview. No cloud hosting, roles or DNS settings are created by these steps. The only candidate for a future prebuilt upload is the verified ZIP. Do not upload the working tree.

The three circles in Kansas are illustrative. Dates and spectral values come from archived 2024 imagery. The map is limited to the sample area. The indicators do not establish disease, crop type or ownership. See `preview/sources.html` for data credits, `preview/fonts/NOTICES.txt` for font licenses and the generated `app.js.LEGAL.txt` for bundled library notices. Optional preparation scripts in `local/*.ts` need separate GIS rasters and STAC manifests. They are not dependencies of the sample build.

## Android development client

```sh
sh android/build.sh
```

Requires JDK 17, Android platform 36 and Build Tools 36.0.0. The output is an unsigned APK for `com.harvexi.localpreview`. It reads the most recent NDVI for each sample field from localhost on port 8735. An installed development build needs separate signing and a development link such as `adb reverse tcp:8735 tcp:8735`. No signing material or Play Console access is included. Never distribute this unsigned sample to users.
