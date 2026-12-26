import { readFileSync, writeFileSync } from "node:fs";
import { fromFile } from "geotiff";
import { reflectance, summarize } from "../src/lib/geospatial/spectral-math";
import { indexCatalog } from "../src/lib/geospatial/index-catalog";
import { rgbaPng } from "../src/lib/geospatial/png";
import { pairedChange } from "../src/lib/geospatial/field-comparison";
const fields = JSON.parse(
  readFileSync("work/observations.js", "utf8")
    .trim()
    .slice("window.publicScenes=".length, -1),
);
const catalog = JSON.parse(
  readFileSync("work/public/ls.json", "utf8"),
).features;
const previous = new Map();
async function run() {
  for (const n of [5, 2]) {
    const data = {},
      size = 342,
      k = 1024 / size;
    for (const b of [
      "nir08",
      "red",
      "blue",
      "green",
      "swir16",
      "qa_pixel",
      "qa_radsat",
    ]) {
      const file = await fromFile("work/public/" + n + b + ".tif"),
        im = await file.getImage();
      if (im.getWidth() !== size || im.getHeight() !== size)
        throw Error("Landsat grid");
      data[b] = (await im.readRasters())[0];
      await file.close();
    }
    function value(key, i) {
      return reflectance(
        data[key === "nir" ? "nir08" : key][i],
        0.0000275,
        -0.2,
        0,
      );
    }
    const rgba = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const rgb = ["red", "green", "blue"].map((b) =>
        Math.min(
          255,
          Math.round(255 * Math.pow((value(b, i) || 0) / 0.35, 0.82)),
        ),
      );
      rgba.set([...rgb, 255], 4 * i);
    }
    const photo = "media/L" + n + ".png";
    writeFileSync("preview/" + photo, rgbaPng(size, size, rgba));
    for (const f of fields) {
      const frame = {
        scene: catalog[n].id,
        date: catalog[n].properties.datetime.slice(0, 10),
        photo,
        layers: {},
      };
      for (const id of ["NDVI", "EVI", "SAVI", "MSAVI2", "NDMI"]) {
        const d = indexCatalog[id],
          x = Math.floor((f.x - f.r) / k),
          y = Math.floor((f.y - f.r) / k);
        const w = Math.ceil((f.x + f.r) / k) - x,
          h = Math.ceil((f.y + f.r) / k) - y,
          raw = new Float32Array(w * h).fill(NaN);
        let inside = 0;
        for (let r = 0; r < h; r++)
          for (let c = 0; c < w; c++) {
            if (
              Math.hypot((x + c + 0.5) * k - f.x, (y + r + 0.5) * k - f.y) > f.r
            )
              continue;
            inside++;
            const i = (y + r) * size + x + c;
            if ((data.qa_pixel[i] & 63) !== 0 || data.qa_radsat[i] !== 0)
              continue;
            const vs = d.bands.map((b) => value(b, i));
            if (!vs.includes(null)) raw[r * w + c] = d.calculate(...vs) ?? NaN;
          }
        const summary = summarize(raw, inside),
          prior = previous.get(f.id + id);
        const delta = prior
          ? summarize(pairedChange(prior, raw), inside).mean
          : null;
        previous.set(f.id + id, raw);
        const packed = Int16Array.from(raw, (v) =>
          Number.isFinite(v) && Math.abs(v) < 3.2767
            ? Math.round(v * 1e4)
            : -32768,
        );
        frame.layers[id] = {
          x0: x * k,
          y0: y * k,
          w,
          h,
          step: k,
          summary,
          delta,
          values: Buffer.from(packed.buffer).toString("base64"),
        };
      }
      console.log(
        f.id,
        frame.date,
        frame.layers.NDVI.summary.mean,
        frame.layers.NDVI.summary.coverage,
      );
      f.history.push(frame);
    }
  }
  for (const f of fields)
    f.history.sort((a, b) => a.date.localeCompare(b.date));
  writeFileSync("local/seed.json", JSON.stringify(fields));
  writeFileSync("preview/dem.bin", readFileSync("work/public/height.bin"));
}
run();
