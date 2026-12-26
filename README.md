# Harvexi • Field intelligence

Private integration baseline. The visual redesign stays on the developer machine for review. There is no website deployment, GitHub Actions workflow, AWS identity, signing key or production data in this branch.

## Local data service
With Node.js 26, run `node local/test.mjs`, then `node local/server.mjs`. Use http://127.0.0.1:8735/api/v1/status and /api/v1/fields. The website route is reserved for the local design branch. The API is restricted to loopback and has no user authentication. Never expose the server or upload its SQLite files. Tests use temporary storage.

The sample contains 3 illustrative areas and seven acquisition dates (21 field observations, 120 layers). Gaps are masked. The spectral calculations reuse selected legacy modules. Scene preprocessing requires separate source rasters and catalog files. The checked-in dataset runs without those inputs.

Contains modified Copernicus Sentinel data (2024), Landsat courtesy of USGS. Modified Copernicus DEM uses Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA. All rights reserved. Imagery sources include [Sentinel-2 L2A](https://registry.opendata.aws/sentinel-2-l2a-cogs/), [Landsat](https://planetarycomputer.microsoft.com/dataset/group/landsat) and [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/).

## Android
Run `sh android/build.sh` with JDK 17 and Android SDK platform 36, Build Tools 36.0.0. Output is unsigned and cannot be installed as-is. The native sample reads the local field list and latest NDVI. Development uses localhost port 8735 via adb reverse. No keystore or signing step.

## Hosting target for review
The proposal is a separate Amplify Gen 3 app named harvexi in eu-north-1. Review a prebuilt read-only archive on preview first. Never deploy the repository root or point the old app to this domain. The domain, storage, account access and publishing steps require separate review.
