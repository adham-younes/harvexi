---
name: harvexi-field-qa
description: Check Harvexi field-monitoring regressions in its public archive, dated imagery, spectral layers, coverage and matched-pixel comparisons. Use for Harvexi map QA and visual review, including Arabic requests about خريطة الحقل وصور الرصد ومؤشر الغطاء النباتي.
---

# Harvexi field monitoring

The application is under `web/`. Work from the Harvexi repository root. For the public reference data, run the two independent offline checks with the Node version in `.nvmrc`. They need no packages, Docker, accounts, map tokens, uploads or database access.

```sh
node --test web/scripts/verify-public-archive.cjs
node .agents/skills/harvexi-field-qa/scripts/check-archive.mjs
```

The first checks dated scene metadata, resolutions, numeric summaries and the reference NDVI comparison. The second checks PNG integrity and matches visible pixels against the recorded counts. It reads only the public examples. A passing archive check cannot establish live provider availability or sign-in.

For a requested UI review, distinguish these layers in the evidence:
- A continuous basemap should cover the viewport when panning or zooming out. A dated RGB crop has a finite footprint. Show the difference clearly and check required attribution.
- Select a field and date, change the date and pan during loading. A delayed response must never replace the current selection. Check zoom, opacity, legend, no-data and provider failure. Use public sample plots for demonstrations.
- Compare the index delta over the common valid pixels. Subtracting the two whole-field averages can mislead when coverage changes. A greenness change alone cannot identify a disease or irrigation deficit.
- Review Arabic RTL and English LTR on desktop and mobile. Report exactly which sizes, routes and data paths were exercised. Leave any untested part explicit.

For account-level tests use isolated fixtures. The original site and Harvexi can share real records. Do not use private field coordinates in provider tests or modify customer data.

Where the local geospatial Python environment is available, use the following optional check with GeoMaster. It writes a small synthetic GeoTIFF inside a temporary directory and checks index values, georeferencing and missing pixels. It does not test an external imagery service.

```sh
"$HOME/.local/share/harvexi/skills/geo312/bin/python" -I -B .agents/skills/harvexi-field-qa/scripts/check-raster.py
```
