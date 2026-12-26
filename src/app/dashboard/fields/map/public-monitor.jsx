"use client";
import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  Map,
  Layers,
  Menu,
  Box,
  NotebookPen,
  ChartNoAxesCombined,
  Satellite,
  ChevronLeft,
  ChevronRight,
  Globe,
  SplitSquareHorizontal,
  Image as Picture,
  Plus,
  Minus,
  LocateFixed,
  Mountain,
  Printer,
  ArrowUpLeft,
  X,
  Settings2,
  ArrowDown,
  Check,
  MapPin,
  Info,
} from "lucide-react";
import {
  spectralColor,
  spectralGradient,
} from "@/lib/geospatial/spectral-math";
import { indexCatalog } from "@/lib/geospatial/index-catalog";
import { withFieldId } from "@/lib/domain/field-tools";
import { Terrain } from "../../../../../local/terrain";
import { Sculpture } from "../../../../../local/sculpture";
const source = (s) =>
  s.scene.startsWith("S2")
    ? "Sentinel-2"
    : s.scene.startsWith("LC09")
      ? "Landsat 9"
      : "Landsat 8";
const format = (v) => (Number.isFinite(v) ? v.toFixed(3) : "—");
const archive = process.env.NEXT_PUBLIC_HARVEXI_ARCHIVE === "1";
const fetchJSON = async (url, opts) => {
  if (archive && opts) throw Error("Read only");
  const r = await fetch(
    archive ? "/sample/" + url + ".json" : "/api/v1/" + url,
    opts,
  );
  if (!r.ok) throw Error("API");
  return r.json();
};
const text = {
  NDVI: ["الغطاء النباتي", "Vegetation cover"],
  NDRE: ["الحافة الحمراء", "Red edge"],
  NDMI: ["رطوبة الغطاء النباتي", "Canopy moisture"],
  EVI: ["الغطاء النباتي المحسّن", "Enhanced vegetation"],
  SAVI: ["الغطاء المصحح للتربة", "Soil-adjusted vegetation"],
  MSAVI2: ["الغطاء المعدّل للتربة", "Modified soil adjustment"],
};
function Logo({ ar }) {
  return (
    <a href={ar ? "/?lang=ar" : "/?lang=en"} className="logo" dir="ltr">
      <img width="32" src="/mark.svg" alt="" />
      <span>
        HARVE<em>XI</em>
      </span>
    </a>
  );
}
function Btn({ label, children, active, ...props }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={active ? "tool on" : "tool"}
      {...props}
    >
      {children}
    </button>
  );
}
function View({
  f,
  scene,
  idx,
  opacity,
  point,
  move,
  zoom,
  pan,
  setPan,
  ar,
  three,
  boost,
  fail,
  base,
}) {
  const holder = useRef(),
    drag = useRef();
  const [surface, image] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  const layer = scene.layers[idx];
  const raw = useMemo(
    () =>
      new Int16Array(
        Uint8Array.from(atob(layer.values), (c) => c.charCodeAt(0)).buffer,
      ),
    [layer],
  );
  const dim = 2 * f.r;
  useEffect(() => {
    let cancel = false;
    const img = new Image();
    image(null);
    setUnavailable(false);
    img.onerror = () => {
      if (!cancel) setUnavailable(true);
    };
    img.onload = () => {
      if (cancel) return;
      const cvs = document.createElement("canvas");
      cvs.width = cvs.height = 2048;
      const g = cvs.getContext("2d");
      g.scale(2, 2);
      g.drawImage(img, 0, 0, 1024, 1024);
      if (!base && layer.summary.quality === "valid") {
        const c = document.createElement("canvas");
        c.width = layer.w;
        c.height = layer.h;
        const ctx = c.getContext("2d"),
          pixels = ctx.createImageData(layer.w, layer.h);
        raw.forEach((v, i) => {
          if (v !== -32768)
            pixels.data.set(spectralColor(v / 10000, idx), i * 4);
        });
        ctx.putImageData(pixels, 0, 0);
        g.save();
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.clip();
        g.globalAlpha = opacity / 100;
        g.imageSmoothingEnabled = false;
        g.drawImage(
          c,
          layer.x0,
          layer.y0,
          layer.w * layer.step,
          layer.h * layer.step,
        );
        g.restore();
      }
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.shadowBlur = 6;
      g.shadowColor = "#000";
      g.lineWidth = 0.95;
      g.strokeStyle = "#fff";
      g.stroke();
      if (point) {
        g.beginPath();
        g.arc(point.u, point.v, 2.2, 0, Math.PI * 2);
        g.fillStyle = "#142e2b";
        g.fill();
        g.stroke();
      }
      image(cvs);
    };
    img.src = "/" + scene.photo;
    return () => {
      cancel = true;
    };
  }, [f, scene, idx, opacity, point, base, retry]);
  const v = point
    ? raw[
        Math.floor((point.v - layer.y0) / layer.step) * layer.w +
          Math.floor((point.u - layer.x0) / layer.step)
      ]
    : null;
  const [rect, setRect] = useState([0, 0]);
  useEffect(() => {
    const ob = new ResizeObserver(([e]) =>
      setRect([e.contentRect.width, e.contentRect.height]),
    );
    ob.observe(holder.current);
    return () => ob.disconnect();
  }, []);
  const scale = ((Math.min(...rect) * 0.55) / dim) * zoom;
  const left = rect[0] / 2 - (f.x - pan.x) * scale,
    top = rect[1] / 2 - (f.y - pan.y) * scale;
  useEffect(() => {
    if (!surface || three) return;
    const el = holder.current.querySelector("canvas");
    if (el) el.getContext("2d").drawImage(surface, 0, 0);
  }, [surface, three]);
  const pick = (e) => {
    if (three || !drag.current) return;
    if (
      Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) < 5
    ) {
      const b = holder.current.getBoundingClientRect(),
        u = (e.clientX - b.left - left) / scale,
        v = (e.clientY - b.top - top) / scale;
      if (Math.hypot(u - f.x, v - f.y) < f.r) move({ u, v });
    }
    drag.current = null;
  };
  return (
    <div
      className="pane"
      dir="ltr"
      ref={holder}
      onPointerDown={(e) => {
        if (three) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, ...{ pan } };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || three) return;
        const cap = (n) => Math.max(-f.r * 1.5, Math.min(f.r * 1.5, n));
        setPan({
          x: cap(d.pan.x + (e.clientX - d.x) / scale),
          y: cap(d.pan.y + (e.clientY - d.y) / scale),
        });
      }}
      onPointerUp={pick}
      onPointerCancel={() => (drag.current = null)}
    >
      {unavailable ? (
        <div role="alert" className="image-error" dir={ar ? "rtl" : "ltr"}>
          {ar
            ? "تعذّر تحميل صورة هذا التاريخ."
            : "This image could not be loaded."}
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setRetry((n) => n + 1)}
          >
            {ar ? "أعد المحاولة" : "Try again"}
          </button>
        </div>
      ) : !surface ? (
        <div className="loading">…</div>
      ) : three ? (
        <Terrain surface={surface} field={f} boost={boost} onFailure={fail} />
      ) : (
        <canvas
          width="2048"
          height="2048"
          style={{ left, top, width: 1024 * scale, height: 1024 * scale }}
        />
      )}
      <span className="stamp">
        {source(scene)}　{scene.date} · {base ? "RGB" : idx}
      </span>
      {surface && !three && point && !base && (
        <span
          className="pin"
          style={{ left: left + point.u * scale, top: top + point.v * scale }}
        >
          {v === -32768 ? "—" : format(v / 10000)}
        </span>
      )}
      {!three && (
        <span
          className="scale"
          style={{ width: scale * (scale < 2.3 ? 50 : 20) }}
        >
          {scale < 2.3 ? "500 m" : "200 m"}
        </span>
      )}
    </div>
  );
}
function Monitor({ ar, switchLang }) {
  const t = (a, b) => (ar ? a : b);
  const [fields, setFields] = useState([]),
    [id, select] = useState(
      new URLSearchParams(location.search)
        .get("field_id")
        ?.match(/^demo-[123]$/)?.[0] || "demo-1",
    ),
    [frames, load] = useState([]),
    [i, date] = useState(3),
    [idx, index] = useState("NDVI"),
    [opacity, setOpacity] = useState(87),
    [zoom, setZoom] = useState(1),
    [point, move] = useState(() => {
      if (id !== "demo-1") return null;
      const site = new URLSearchParams(location.search).get("site");
      return site === "sw"
        ? { u: 544.5, v: 414.5 }
        : site === "ne"
          ? { u: 582.5, v: 365.5 }
          : null;
    }),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [base, rgb] = useState(false),
    [split, compare] = useState(false),
    [other, earlier] = useState(1),
    [three, terrain] = useState(false),
    [boost, height] = useState(12),
    [panel, tab] = useState("info"),
    [note, write] = useState(""),
    [visits, historyList] = useState([]),
    [err, error] = useState(""),
    [busy, wait] = useState(false),
    [status, stats] = useState(null);
  const f = fields.find((x) => x.id === id),
    scene = frames[i];
  const center = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  useEffect(() => {
    let stale = false;
    Promise.all([
      fetchJSON("fields"),
      fetchJSON("fields/" + id + "/observations"),
      archive ? [] : fetchJSON("fields/" + id + "/visits"),
      archive ? {} : fetchJSON("status"),
    ])
      .then(([ff, ss, v, z]) => {
        if (!stale) {
          setFields(ff);
          load(ss);
          historyList(v);
          stats(z);
        }
      })
      .catch(() => {
        if (!stale)
          error(
            t(
              "تعذّر تحميل العينة. حاول مرة أخرى.",
              "Sample unavailable. Please try again.",
            ),
          );
      });
    return () => {
      stale = true;
    };
  }, [id]);
  const fieldChange = (e) => {
    const key = e.target.value;
    load([]);
    select(key);
    const path = "/dashboard/fields/map" + (archive ? "/" : "");
    history.replaceState(
      {},
      "",
      withFieldId(path + "?lang=" + (ar ? "ar" : "en"), key),
    );
    move(null);
    write("");
    center();
    error("");
  };
  const changeDate = (n) => {
    date(n);
    if (!frames[n].layers[idx]) index("NDVI");
    if (n === reference) earlier(i);
  };
  const fieldName = (k) => t("حقل تجريبي ", "Demo field ") + k.slice(-1);
  if (!f || !scene)
    return (
      <div className="boot">
        <Logo ar={ar} />
        {err || t("تحميل الأرصاد…", "Loading observations…")}
        <a href={location.pathname + location.search}>
          {t("إعادة التحميل", "Reload")}
        </a>
      </div>
    );
  const d = scene.layers[idx],
    s = d.summary;
  const paired = idx;
  const reference =
    frames[other].layers[idx] && other !== i
      ? other
      : frames.findIndex((x, j) => j !== i && x.layers[idx]);
  const values = frames.map((x) => x.layers[idx]?.summary.mean);
  const save = async () => {
    if (!point || !note.trim() || busy) return;
    wait(true);
    error("");
    try {
      const row = await fetchJSON("visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          field: id,
          scene: scene.scene,
          layer: idx,
          ...point,
          note,
        }),
      });
      historyList((old) => [row, ...old]);
      write("");
      stats((z) => ({ ...z, visits: z.visits + 1 }));
    } catch {
      error(
        t("لم تُحفظ الملاحظة. أعد المحاولة.", "Note not saved. Try again."),
      );
    } finally {
      wait(false);
    }
  };
  const common = {
    f,
    opacity,
    point,
    move,
    zoom,
    pan,
    setPan,
    ar,
    boost,
    base,
    fail: () => {
      terrain(false);
      error(t("عرض التضاريس يحتاج إلى WebGL 2.", "Terrain needs WebGL 2."));
    },
  };
  const buttons = [
    ["info", t("تحليل الحقل", "Field analysis"), <ChartNoAxesCombined />],
    ["notes", t("سجل الزيارة", "Scouting log"), <NotebookPen />],
    ["admin", t("إدارة النسخة المحلية", "Local administration"), <Settings2 />],
    ["sources", t("دليل القراءة", "Map guide"), <Info />],
  ].filter(([k]) => !archive || !["notes", "admin"].includes(k));
  return (
    <div className="monitor">
      <header>
        <Logo ar={ar} />
        <span className="pageTitle">
          {t("مراقبة الحقول", "Field monitoring")}
        </span>
        <select
          disabled={busy}
          aria-label={t("الحقل", "Field")}
          value={id}
          onChange={fieldChange}
        >
          {fields.map((x) => (
            <option key={x.id} value={x.id}>
              {fieldName(x.id)}
            </option>
          ))}
        </select>
        <span className="local">
          {t(
            archive
              ? "عينة للقراءة فقط · حدود تقريبية"
              : "عينة بحفظ محلي · حدود تقريبية",
            archive
              ? "Read only · Sample boundaries"
              : "Local save · Sample boundaries",
          )}
        </span>
        <button onClick={switchLang}>{t("English", "العربية")}</button>
      </header>
      <div className="desk">
        <nav>
          {buttons.map(([key, title, icon]) => (
            <Btn
              key={key}
              label={title}
              active={panel === key}
              onClick={() => tab(panel === key ? "" : key)}
            >
              {icon}
            </Btn>
          ))}
          <Btn
            label={t("طباعة التقرير", "Print report")}
            onClick={() => window.print()}
          >
            <Printer />
          </Btn>
        </nav>
        <main className="work">
          <div className="toolbar">
            <select
              aria-label={t("المؤشر", "Index")}
              dir="ltr"
              value={idx}
              onChange={(e) => {
                index(e.target.value);
                rgb(false);
              }}
            >
              {Object.keys(scene.layers).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <Btn
              label={t("ألوان طبيعية", "Natural colour")}
              active={base}
              onClick={() => rgb(!base)}
            >
              <Picture />
            </Btn>
            <button
              className={split ? "on" : ""}
              onClick={() => {
                compare(!split);
                terrain(false);
                center();
              }}
            >
              <SplitSquareHorizontal />
              {t("قارن", "Compare")}
            </button>
            <button
              className={three ? "on" : ""}
              onClick={() => {
                terrain(!three);
                compare(false);
                error("");
              }}
            >
              <Mountain />
              3D
            </button>
            {three ? (
              <select
                value={boost}
                onChange={(e) => height(+e.target.value)}
                aria-label={t("المبالغة الرأسية", "Vertical scale")}
              >
                <option value="1">1×</option>
                <option value="12">12×</option>
                <option value="35">35×</option>
              </select>
            ) : (
              <label>
                <Layers />
                <input
                  aria-label={t("وضوح الطبقة", "Opacity")}
                  type="range"
                  value={opacity}
                  onChange={(e) => setOpacity(+e.target.value)}
                  disabled={base}
                />
              </label>
            )}
          </div>
          {err && <div role="alert">{err}</div>}
          <div className={"maps" + (split ? " split" : "")} dir="ltr">
            {split && (
              <View {...common} scene={frames[reference]} idx={paired} />
            )}
            <View {...common} scene={scene} idx={idx} three={three} />
            {!three && (
              <div className="tools">
                <Btn
                  label={t("تكبير", "Zoom in")}
                  onClick={() => setZoom(Math.min(4, zoom * 1.25))}
                >
                  <Plus />
                </Btn>
                <Btn
                  label={t("تصغير", "Zoom out")}
                  onClick={() => setZoom(Math.max(0.55, zoom / 1.25))}
                >
                  <Minus />
                </Btn>
                <Btn label={t("توسيط", "Recenter")} onClick={center}>
                  <LocateFixed />
                </Btn>
              </div>
            )}
            {split && (
              <select
                className="earlier"
                aria-label={t("تاريخ المقارنة", "Compare date")}
                value={reference}
                onChange={(e) => earlier(+e.target.value)}
              >
                {frames.map((x, j) => (
                  <option
                    key={j}
                    value={j}
                    disabled={j === i || !x.layers[idx]}
                  >
                    {x.date}
                  </option>
                ))}
              </select>
            )}
            {!base && (
              <div className="legend">
                −1 <i style={{ background: spectralGradient(idx) }} /> +1
              </div>
            )}
            <div className="credit">
              {three
                ? "Copernicus DEM · ×" +
                  boost +
                  " · " +
                  t("اسحب للتدوير", "Drag to orbit")
                : "Contains modified Copernicus Sentinel data (2024) · USGS Landsat"}
            </div>
          </div>
          <div className="timeline" dir="ltr">
            {frames.map((x, j) => (
              <button
                key={j}
                className={j === i ? "chosen" : ""}
                aria-pressed={i === j}
                onClick={() => changeDate(j)}
              >
                <img alt="" width="44" height="35" src={"/" + x.photo} />
                <span>
                  {x.date.slice(5).replace("-", " / ")}
                  <small>{source(x)}</small>
                </span>
              </button>
            ))}
          </div>
        </main>
        {panel && (
          <aside>
            <div className="title">
              <h2>{buttons.find((x) => x[0] === panel)[1]}</h2>
              <Btn label={t("إغلاق", "Close")} onClick={() => tab("")}>
                <X />
              </Btn>
            </div>
            {panel === "info" && (
              <>
                <small>
                  {fieldName(id)}　·　{f.ha.toFixed(1)} ha
                </small>
                <h3>{text[idx][ar ? 0 : 1]}</h3>
                <div className="big" dir="ltr">
                  {format(s.mean)} <small>{idx}</small>
                </div>
                <p>
                  {t(
                    "التغيّر عن الرصد السابق من نفس العائلة",
                    "Change from previous scene in this sensor family",
                  )}{" "}
                  <b dir="ltr">
                    {d.delta > 0 ? "+" : ""}
                    {format(d.delta)}
                  </b>
                </p>
                <div className="chart" dir="ltr">
                  <svg viewBox="0 0 280 94">
                    {["S", "L"].map((k) => (
                      <polyline
                        key={k}
                        fill="none"
                        stroke={k === "S" ? "#8ae2a1" : "#f0c77b"}
                        strokeWidth="2"
                        points={values
                          .map((v, j) =>
                            frames[j].scene[0] === k && v != null
                              ? 12 + j * 42 + "," + (47 - v * 43)
                              : "",
                          )
                          .join(" ")}
                      />
                    ))}
                    {values.map(
                      (v, j) =>
                        v != null && (
                          <circle
                            key={j}
                            cx={12 + j * 42}
                            cy={47 - v * 43}
                            r={i === j ? 6 : 4}
                            stroke={i === j ? "white" : "none"}
                            fill={
                              frames[j].scene[0] === "S" ? "#8ae2a1" : "#f0c77b"
                            }
                            onClick={() => changeDate(j)}
                          />
                        ),
                    )}
                  </svg>
                  <small>
                    ● Sentinel-2　<span>● Landsat</span>　2024
                  </small>
                </div>
                <dl>
                  {[
                    [t("تاريخ الصورة", "Acquired"), scene.date],
                    [
                      t("الدقة الاسمية", "Native resolution"),
                      Math.round(d.step * 10) + " m",
                    ],
                    [
                      t("التغطية الصالحة", "Valid coverage"),
                      (100 * s.coverage).toFixed(1) + "%",
                    ],
                    [
                      t("أدنى وأعلى قيمة", "Min / max"),
                      format(s.min) + " / " + format(s.max),
                    ],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd dir="ltr">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  {t(
                    "اختر نقطة داخل الدائرة لمعرفة قيمتها. لا يحدّد المؤشر وحده سبب التغيّر.",
                    "Select a point inside the circle to plan a visit. An index alone cannot explain the change.",
                  )}
                </p>
                {!archive && (
                  <button
                    className="cta"
                    onClick={() => {
                      tab("notes");
                      terrain(false);
                    }}
                  >
                    <MapPin />
                    {t("سجلّ الزيارة", "Open field log")}
                  </button>
                )}
              </>
            )}
            {panel === "notes" && (
              <>
                <p>
                  {t(
                    "اضغط داخل حدود الحقل لتثبيت نقطة. تُحفظ الملاحظات في قاعدة البيانات على هذا الجهاز.",
                    "Select a point inside the boundary. Notes stay in the database on this device.",
                  )}
                </p>
                <button onClick={() => move({ u: f.x, v: f.y })}>
                  <LocateFixed />
                  {t("اختر مركز الحقل", "Use field centre")}
                </button>
                <p>
                  {point ? "✓ " : ""}
                  {scene.date} · {idx} · {fieldName(id)}
                </p>
                <textarea
                  aria-label={t("ملاحظات الزيارة", "Field note")}
                  maxLength={1000}
                  value={note}
                  placeholder={t(
                    "ماذا رأيت عند هذه النقطة؟",
                    "What did you see here?",
                  )}
                  onChange={(e) => write(e.target.value)}
                />
                <button
                  disabled={!point || !note.trim() || busy}
                  className="cta"
                  hidden={archive}
                  onClick={save}
                >
                  <Check />
                  {t("حفظ الملاحظة", "Save note")}
                </button>
                <h3>
                  {t("الزيارات", "Visits")} ({visits.length})
                </h3>
                {visits.map((v) => (
                  <button
                    className="entry"
                    key={v.id}
                    onClick={() => {
                      changeDate(frames.findIndex((x) => x.scene === v.scene));
                      index(v.layer);
                      move({ u: v.u, v: v.v });
                      terrain(false);
                      rgb(false);
                      center();
                    }}
                  >
                    <small>
                      {v.created} UTC · {v.layer}
                    </small>
                    <br />
                    {v.note}
                  </button>
                ))}
              </>
            )}
            {panel === "admin" && (
              <>
                <p>
                  {t(
                    "للاختبار على هذا الجهاز فقط. لا توجد حسابات أو صلاحيات إنتاج.",
                    "Local testing only. No production accounts or roles.",
                  )}
                </p>
                <h3>SQLite · API v1</h3>
                {Object.entries(status).map(([k, v]) => (
                  <p key={k}>
                    {k}　{v}
                  </p>
                ))}
                <p>
                  {t(
                    "المزامنة السحابية والدفع والذكاء الاصطناعي غير مفعّلة.",
                    "Cloud sync, billing and live AI are disabled.",
                  )}
                </p>
              </>
            )}
            {panel === "sources" && (
              <>
                <p>
                  {t(
                    "صور مؤرشفة حقيقية من كانساس في الولايات المتحدة. الدوائر مرسومة للتجربة. الغطاء الأرضي والمحصول والملكية غير مؤكدة.",
                    "Archived imagery from Kansas, USA. Circles are illustrative. Crop and ownership are unverified.",
                  )}
                </p>
                <p dir="ltr">
                  {scene.scene}
                  <br />
                  {idx} ·{" "}
                  {source(scene).startsWith("L")
                    ? indexCatalog[idx].formula
                        .replaceAll("B8A", "NIR")
                        .replaceAll("B08", "NIR")
                        .replaceAll("B04", "RED")
                        .replaceAll("B11", "SWIR1")
                        .replaceAll("B02", "BLUE")
                    : indexCatalog[idx].formula}
                </p>
                <p>
                  {t(
                    "قارن القراءات داخل نفس عائلة المستشعر. يستخدم العرض الثلاثي نموذج ارتفاعات عامة مع إمكانية تضخيم الارتفاع.",
                    "Compare like sensors. The 3D view uses a public surface model with optional vertical exaggeration.",
                  )}
                </p>
                <p>
                  Copernicus Sentinel-2 L2A
                  <br />
                  USGS Landsat Collection 2 L2
                  <br />
                  Copernicus DEM GLO-30
                </p>
                <a href={ar ? "/sources.html" : "/sources.html#en"}>
                  {t("المنهجية وحقوق الاستخدام", "Data credits")}
                </a>
              </>
            )}
          </aside>
        )}
      </div>
      <div className="printout">
        <h2>
          {fieldName(id)} · {idx} · {format(s.mean)}
        </h2>
        {scene.scene}
        <p>{t("حدود تقريبية لأغراض العرض", "Illustrative field boundary")}</p>
        {visits.map((v) => (
          <p key={v.id}>
            {v.scene} · {v.layer} · {v.note}
          </p>
        ))}
      </div>
    </div>
  );
}
export default function PublicMonitor() {
  const [ar, lang] = useState(
    () => new URLSearchParams(location.search).get("lang") !== "en",
  );
  const start = location.pathname.startsWith("/dashboard/");
  const switchLanguage = () => {
    const next = new URL(location.href);
    next.searchParams.set("lang", ar ? "en" : "ar");
    history.replaceState({}, "", next);
    lang(!ar);
  };
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.title = ar
      ? "Harvexi · مراقبة الحقول"
      : "Harvexi · Field monitoring";
  }, [ar]);
  return start ? (
    <Monitor ar={ar} switchLang={switchLanguage} />
  ) : (
    <Story ar={ar} toggle={switchLanguage} />
  );
}
function Story({ ar, toggle }) {
  const t = (a, b) => (ar ? a : b);
  const [chapter, setChapter] = useState(0),
    [model, showModel] = useState(false),
    [open, menu] = useState(false);
  const [sample, setSample] = useState(null),
    [point, move] = useState(null),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [date, setDate] = useState(3),
    [error, err] = useState(false);
  const gallery = useRef(),
    study = useRef();
  useEffect(() => {
    let stopped = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        Promise.all([
          fetchJSON("fields"),
          fetchJSON("fields/demo-1/observations"),
        ])
          .then(([fields, scenes]) => {
            if (!stopped) setSample({ f: fields[0], scenes });
          })
          .catch(() => {
            if (!stopped) err(true);
          });
      },
      { rootMargin: "600px" },
    );
    observer.observe(study.current);
    return () => {
      stopped = true;
      observer.disconnect();
    };
  }, []);
  const stages = [
    [
      t("الرصد الفضائي", "Satellite monitoring"),
      t("هل يصلح المشهدان للمقارنة؟", "Can we compare these images?"),
      t(
        "نقارن الخلايا التي ظهرت بوضوح في التاريخين. فإذا غطّت السحب جزءًا من الحقل، قد يختلف المتوسط لمجرّد أن الحساب شمل مساحة مختلفة. جرّب تغيير التاريخ في الخريطة أدناه.",
        "Compare the pixels that were clear on both dates. A passing cloud can change the field average simply by hiding part of the field. Switch dates on the map below to explore the difference.",
      ),
    ],
    [
      t("فحص النبات", "Crop inspection"),
      t(
        "كيف تصوّر العلامة التي لفتت نظرك؟",
        "What should a field photo capture?",
      ),
      t(
        "صوّر النبات كاملًا أولًا، ثم اقترب من موضع التغيّر والتقط صورة للسطح السفلي للورقة. نطوّر مساعدًا يربط الصور بملاحظات المهندس ويقترح ما يحتاج إلى فحص. تحليل الصور بالذكاء الاصطناعي غير مفعّل في هذه التجربة.",
        "Photograph the whole plant, then the affected area and the underside of a leaf. Our planned AI assistant will connect those views with field notes and suggest what to examine. Photo analysis is unavailable in this preview.",
      ),
    ],
    [
      t("طقس الحقل", "Field weather"),
      t("ماذا حدث بين الصورتين؟", "What happened between observations?"),
      t(
        "راجع سجل الحرارة والأمطار في الأيام السابقة للتصوير. إذا جاءت القراءات من محطة بعيدة، تحقّق من الظروف في المزرعة قبل ربطها بتغيّر الغطاء النباتي. لا تتضمن التجربة أرصادًا جوية حيّة.",
        "Check temperatures and rainfall in the days before the image was taken. A distant station may have missed a local shower. Confirm conditions on site before attributing a change to weather. This preview has no live weather feed.",
      ),
    ],
    [
      t("مراجعة الري", "Irrigation checks"),
      t(
        "هل يتبع التغيّر مسار الري؟",
        "Does the pattern follow the irrigation system?",
      ),
      t(
        "قارن حدود المنطقة المتأثرة بتوزيع خطوط الري، ودوّن وقت آخر رية. افحص رطوبة التربة داخل المنطقة وخارجها على العمق نفسه. مؤشر رطوبة الغطاء النباتي لا يقيس رطوبة التربة مباشرة، ولا تتحكم التجربة في معدات الري.",
        "Compare the patch with irrigation lines and note the last watering time. Check soil moisture at the same depth inside and outside the patch. A canopy moisture index cannot measure soil water directly. Equipment control is disabled.",
      ),
    ],
  ];
  const map =
    "/dashboard/fields/map" +
    (archive ? "/" : "") +
    "?lang=" +
    (ar ? "ar" : "en");
  const select = (i) => {
    const n = (i + 4) % 4;
    setChapter(n);
    gallery.current.children[n].scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  };
  const layer = sample?.scenes[date].layers.NDVI;
  return (
    <div className="story" id="top">
      <header>
        <Logo ar={ar} />
        <div
          className={"links " + (open ? "expanded" : "")}
          onClick={() => menu(false)}
        >
          <a href="#journey">{t("المنصة", "Platform")}</a>
          <a href="#case">{t("قراءة الحقل", "Field study")}</a>
          <a href="#crop">{t("تحليل المحاصيل", "Crop intelligence")}</a>
        </div>
        <div className="controls">
          <button onClick={toggle}>
            <Globe />
            {t("English", "العربية")}
          </button>
          <a className="sampleBtn" href={map}>
            {t("افتح الخريطة", "Open map")}
            <ArrowUpLeft />
          </a>
          <button
            className="hamburger"
            aria-expanded={open}
            aria-label={t("القائمة", "Menu")}
            onClick={() => menu(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <section className="hero">
        <div className="intro">
          <div className="eyebrow">
            {t("الذكاء الزراعي", "Agricultural intelligence")}
          </div>
          <h1>
            {t("من المدار", "From orbit")}
            <br />
            {t("إلى حقلك", "to your field")}
            <em>.</em>
          </h1>
          <p>
            {t("تابع نموّ المحصول من ", "Track crop growth with ")}
            <em>{t("صور الأقمار الصناعية", "satellite imagery")}</em>
            {t(
              "، وقارن بين تاريخين لتعرف أين تبدأ جولتك في الحقل.",
              " and compare two dates to decide where to start your next field visit.",
            )}
          </p>
          <div className="actions">
            <a className="cta" href={map}>
              {t("استكشف حقلًا تجريبيًا", "Explore a sample field")}
              <ArrowUpLeft />
            </a>
            <button onClick={() => showModel(!model)} aria-pressed={model}>
              <Box />
              {model
                ? t("عودة إلى الرسم", "Illustration")
                : t("مجسّم تفاعلي", "3D model")}
            </button>
          </div>
        </div>
        <div className="orbital">
          {model ? (
            <Sculpture ar={ar} chapter={chapter} />
          ) : (
            <div className="modelArt">
              <img
                src="/media/orbit.webp"
                alt={t(
                  "تصوّر فني لرصد حقل من المدار",
                  "Illustration of a field seen from orbit",
                )}
              />
              <i />
            </div>
          )}
        </div>
      </section>
      <section id="journey">
        <div className="eyebrow">
          {t("منصة هارڤكسي", "The Harvexi platform")}
        </div>
        <h2>
          {t("أين تبدأ المعاينة اليوم؟", "Where should you scout today?")}
        </h2>
        <p>
          {t(
            "ابدأ بالخريطة، ثم راجع ما حدث للنبات والطقس والري. اختر خطوة لتعرف ما الذي تفحصه في كل منها.",
            "Start with the map, then look at the plants, weather and irrigation history. Choose a step to see what to check.",
          )}
        </p>
        <div className="gallery" ref={gallery}>
          {stages.map(([name], i) => (
            <button
              key={i}
              onClick={() => select(i)}
              aria-pressed={chapter === i}
              style={{
                "--tile": (i % 2) * 100 + "% " + (i > 1 ? 100 : 0) + "%",
              }}
            >
              <span>{name}</span>
              <small>
                {i === 0
                  ? t("جرّب الخريطة", "Map preview")
                  : t("دليل المعاينة", "Field guide")}
                <ArrowUpLeft />
              </small>
            </button>
          ))}
        </div>
        <div className="chapter" aria-live="polite">
          <div>
            <h3>{stages[chapter][1]}</h3>
            <p>{stages[chapter][2]}</p>
          </div>
          <div dir="ltr">
            <Btn
              label={t("السابق", "Previous")}
              onClick={() => select(chapter - 1)}
            >
              <ChevronLeft />
            </Btn>
            <Btn
              label={t("التالي", "Next")}
              onClick={() => select(chapter + 1)}
            >
              <ChevronRight />
            </Btn>
          </div>
        </div>
      </section>
      <section className="case" id="case" ref={study}>
        <div>
          <div className="eyebrow">
            {t("من الأرشيف  ·  يوليو ٢٠٢٤", "Field study  ·  July 2024")}
          </div>
          <h2>
            {t("ارتفع المتوسط،", "A greener field,")}
            <br />
            <em>{t("لكن أين قلّ النمو؟", "but where are the gaps?")}</em>
          </h2>
          <p>
            {t(
              "بين ٨ و٢٨ يوليو، ارتفع متوسط مؤشر الغطاء النباتي من 0.481 إلى 0.630. بقي التفاوت واضحًا داخل الحقل. جرّب الضغط على نقطتين في صورة ٢٨ يوليو، واحدة في الجنوب الغربي والأخرى في الشمال الشرقي.",
              "Mean NDVI rose from 0.481 to 0.630 between July 8 and 28. The average hides a contrast. Try selecting a point in the southwest and another in the northeast on the July 28 image.",
            )}
          </p>
          <a className="cta" href={map + "&site=sw"}>
            {t("افحص نقطة البداية", "Inspect the first site")}
            <ArrowUpLeft />
          </a>
        </div>
        <div className="excerpt">
          <div className="liveMap">
            {sample ? (
              <View
                f={sample.f}
                scene={sample.scenes[date]}
                idx="NDVI"
                opacity={86}
                zoom={1.26}
                point={point}
                move={move}
                pan={pan}
                setPan={setPan}
                base={false}
                three={false}
              />
            ) : error ? (
              t("تعذّر تحميل العينة", "Sample unavailable")
            ) : (
              "…"
            )}
          </div>
          <div className="dates">
            {[1, 3].map((i) => (
              <button
                key={i}
                aria-pressed={date === i}
                onClick={() => setDate(i)}
              >
                {i === 1 ? t("٨ يوليو", "Jul 8") : t("٢٨ يوليو", "Jul 28")}
              </button>
            ))}
            <strong dir="ltr">NDVI {format(layer?.summary.mean)}</strong>
          </div>
          <small>
            {t(
              "صورة حقيقية بحدود تقريبية. نوع المحصول غير مؤكّد.",
              "Archived image, illustrative boundary. Crop type unverified.",
            )}
          </small>
          <small dir="ltr">
            Contains modified Copernicus Sentinel data (2024)
          </small>
        </div>
      </section>
      <section className="roots" id="crop">
        <img
          loading="lazy"
          src="/media/root-scanner.webp"
          alt={t(
            "تصوّر فني للنبات والجذور",
            "Illustration of a plant and its roots",
          )}
        />
        <div>
          <div className="eyebrow">
            {t("تحليل المحاصيل", "Crop intelligence")}
          </div>
          <h2>
            {t("من ملاحظة عابرة", "From a change in colour")}
            <br />
            <em>{t("إلى سؤال محدّد.", "to a better question.")}</em>
          </h2>
          <p>
            {t(
              "هل بدأ الاصفرار على الأوراق القديمة أم الحديثة؟ وهل يتكرّر في الصف نفسه؟ دوّن ما تراه بجوار نقطة الفحص. يراجع المهندس هذه التفاصيل مع سجل الري، فالصورة وحدها لا تكشف ما يحدث عند الجذور.",
              "Did yellowing start on older leaves or on new growth? Does it follow a row? Record what you see at the inspection point. An agronomist can compare your notes with irrigation records. An image alone cannot reveal what is happening at the roots.",
            )}
          </p>
          <small>
            {archive
              ? t("العرض للقراءة فقط.", "Read-only preview.")
              : t(
                  "تُحفظ ملاحظات التجربة على هذا الجهاز فقط.",
                  "Sample notes stay on this computer.",
                )}
          </small>
          <a href={map + "&site=ne"} className="cta">
            {t("انتقل إلى نقطة المقارنة", "Open comparison site")}
            <MapPin />
          </a>
        </div>
      </section>
      <footer>
        <Logo ar={ar} />
        <small>
          {t(
            "المجسّمات توضيحية. الخريطة تعرض صورًا مؤرّخة بحدود تجريبية.",
            "Concept illustrations. The map uses dated imagery and sample boundaries.",
          )}
        </small>
        <a href={ar ? "/sources.html" : "/sources.html#en"}>
          {t("دليل قراءة الخريطة", "Map guide")}
        </a>
      </footer>
    </div>
  );
}
