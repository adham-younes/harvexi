import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fromFile } from "geotiff";
import proj4 from "proj4";
import { savedFieldBoundary } from "../src/lib/maps/saved-field-boundary";
import {
  pointInPolygon,
  validateFieldPolygon,
} from "../src/lib/geospatial/field-polygon";
import {
  indexCatalog,
  bandResolution,
} from "../src/lib/geospatial/index-catalog";
import {
  reflectance,
  summarize,
  isClearLand,
} from "../src/lib/geospatial/spectral-math";
import {
  utmProjection,
  pairedChange,
} from "../src/lib/geospatial/field-comparison";
const directory = "../harvexi-web/design/public/";
const catalog = JSON.parse(
  readFileSync(directory + "catalog.json", "utf8"),
).features;
const areas = [
  [566, 395, 60],
  [730, 236, 74],
  [414, 67, 63],
].map(([x, y, r], i) => {
  const ring = Array.from({ length: 96 }, (_, j) => [
    x + r * Math.cos((j * Math.PI) / 48),
    y + r * Math.sin((j * Math.PI) / 48),
  ]);
  ring.push(ring[0]);
  const boundary = savedFieldBoundary({
    type: "Polygon",
    coordinates: [
      ring.map(([u, v]) =>
        proj4(utmProjection(32614), "EPSG:4326", [
          260720 + u * 10,
          4162100 - v * 10,
        ]),
      ),
    ],
  });
  const ha = validateFieldPolygon(boundary).areaM2 / 1e4;
  return { id: "demo-" + (i + 1), x, y, r, ring, ha, history: [] };
});
const indices = ["NDVI", "NDMI", "NDRE", "EVI", "SAVI", "MSAVI2"] as const;
const previous = new Map();
async function collect() {
  for (const n of [37, 29, 21, 17, 11]) {
    const item = catalog[n],
      bands = {};
    for (const key of [
      "red",
      "nir",
      "scl",
      "blue",
      "nir08",
      "rededge1",
      "swir16",
    ]) {
      const file = directory + n + key + ".tif";
      if (!existsSync(file)) throw Error(file);
      const t = await fromFile(file);
      const im = await t.getImage();
      const [x, y] = im.getOrigin();
      if (
        x !== 260720 ||
        y !== 4162100 ||
        im.getWidth() !== im.getHeight() ||
        im.getWidth() !==
          (key === "scl" || bandResolution[key] === 20 ? 512 : 1024)
      )
        throw Error("Grid mismatch " + file);
      const plane = (await im.readRasters())[0];
      await t.close();
      if (!plane.some((v) => v > 0)) throw Error("Empty " + file);
      const meta = item.assets[key]["raster:bands"]?.[0];
      bands[key] = (u, v) => {
        const step = 1024 / im.getWidth();
        const sample =
          plane[Math.floor(u / step) + Math.floor(v / step) * im.getWidth()];
        return key === "scl"
          ? sample
          : reflectance(
              sample,
              meta.scale,
              item.properties["earthsearch:boa_offset_applied"]
                ? 0
                : meta.offset,
              meta.nodata,
            );
      };
    }
    for (const area of areas) {
      const { x, y, r, ring } = area;
      const frame = {
        scene: item.id,
        date: item.properties.datetime.slice(0, 10),
        photo: "media/" + n + ".webp",
        layers: {},
      };
      for (const idx of indices) {
        const def = indexCatalog[idx],
          step = bandResolution[def.grid] / 10;
        const x0 = Math.floor((x - r) / step) * step,
          y0 = Math.floor((y - r) / step) * step,
          w = Math.ceil((x + r - x0) / step),
          h = Math.ceil((y + r - y0) / step);
        const raw = new Float32Array(w * h).fill(NaN);
        let inside = 0;
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const u = x0 + (i + 0.5) * step,
              v = y0 + (j + 0.5) * step;
            if (!pointInPolygon(u, v, [ring])) continue;
            inside++;
            if (!isClearLand(bands.scl(u, v))) continue;
            const vs = def.bands.map((k) => bands[k](u, v));
            if (vs.includes(null)) continue;
            raw[j * w + i] = def.calculate(...vs) ?? NaN;
          }
        const summary = summarize(raw, inside);
        const prior = previous.get(area.id + idx);
        const delta = prior
          ? summarize(pairedChange(prior, raw), inside).mean
          : null;
        previous.set(area.id + idx, raw);
        const packed = Int16Array.from(raw, (v) =>
          Number.isFinite(v) && Math.abs(v) < 3.2767
            ? Math.round(v * 10000)
            : -32768,
        );
        frame.layers[idx] = {
          x0,
          y0,
          w,
          h,
          step,
          summary,
          delta,
          values: Buffer.from(packed.buffer).toString("base64"),
        };
      }
      area.history.push(frame);
      console.log(
        area.id,
        frame.date,
        frame.layers.NDVI.summary.mean,
        frame.layers.NDVI.summary.coverage,
      );
    }
  }
  writeFileSync(
    "work/observations.js",
    "window.publicScenes=" +
      JSON.stringify(areas.map(({ ring, ...a }) => a)) +
      ";",
  );
}
collect().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
