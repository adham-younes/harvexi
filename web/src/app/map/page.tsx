"use client"

import Link from "next/link"
import dynamic from "next/dynamic"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { ArrowDownRight, ArrowUpRight, Crosshair, Globe2, LogIn, Satellite, ScanLine } from "lucide-react"
import { useTranslation } from "@/lib/i18n/use-language"
import { useNavigationSession } from "@/components/layout/use-navigation-session"
import { spectralGradient, type IndexName } from "@/lib/geospatial/spectral-math"
import type { ImageLayer } from "./reference-map"
import examples from "./examples.json"
import "./map.css"

const ReferenceMap = dynamic(() => import("./reference-map"), { ssr:false })
type Layer = "base" | "RGB" | IndexName
const options: Layer[] = ["base","RGB","NDVI","NDMI","NDRE","EVI"]
type Reading = {
  resolution: number
  overlay: ImageLayer
  summary: { mean:number; validPixels:number; insidePixels:number; coverage:number }
  change: { count:number; delta:number } | null
}
type Frame = { date:string; scene:string; rgb:ImageLayer; layers:Record<IndexName, Reading> }
const descriptions = {
  NDVI: ["كثافة الغطاء النباتي", "Vegetation greenness"],
  NDMI: ["مؤشر رطوبة الغطاء النباتي", "Canopy moisture index"],
  NDRE: ["استجابة النبات في نطاق الحافة الحمراء", "Red-edge vegetation index"],
  EVI: ["مؤشر الغطاء النباتي المحسّن", "Enhanced vegetation index"],
}
function shortDate(date:string, ar:boolean) {
  return new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", {month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(date))
}

export default function PublicMapPage(){
  const {language, setLanguage} = useTranslation()
  const ar = language === "ar", signedIn = useNavigationSession()
  const params = useSearchParams()
  const sample = params?.get("atlas") === "1"
  const field = sample ? examples.find(row=>row.id===params?.get("f")) ?? examples[0] : undefined
  const layer:Layer = options.find(v=>v===params?.get("layer")) ?? "NDVI"
  const date = params?.get("date") ?? "2025-06-18"
  const [revision, recenter] = useState(0)
  const [reload, retry] = useState(0)
  const [opacity,setOpacity] = useState(100)
  const [archive,setArchive] = useState<{id:string; frames:Frame[]; failed?:boolean}>()
  useEffect(()=>{
    if(!field) return
    const c=new AbortController()
    fetch("/field-archive/"+field.id+".json",{signal:c.signal}).then(r=>{
      if (!r.ok) throw Error()
      return r.json()
    }).then((frames:Frame[])=>{
      if (!Array.isArray(frames) || !frames.length) throw Error()
      if (!c.signal.aborted) setArchive({id:field.id,frames})
    }).catch(()=>{if(!c.signal.aborted) setArchive({id:field.id,frames:[],failed:true})})
    return ()=>c.abort()
  },[field,reload])
  const frames = archive?.id===field?.id ? archive?.frames : undefined
  const frame = frames?.find(f=>f.date===date) ?? frames?.filter(f=>f.date<date).at(-1) ?? frames?.[0]
  const index = layer !== "RGB" && layer !== "base" ? layer : null
  const reading = index && frame ? frame.layers[index] : undefined
  const image = layer==="RGB" ? frame?.rgb : reading?.overlay
  const change = reading?.change
  const previous = frame && frames ? frames[frames.indexOf(frame)-1] : undefined
  const replace = (overrides:Record<string,string>)=>{
    // Read the last committed choice synchronously. A second click must not restore
    // the prior field while its imagery is still being downloaded.
    const current = new URLSearchParams(window.location.search)
    const q = new URLSearchParams({lang:language})
    if (field) {
      q.set("atlas","1")
      q.set("f",examples.find(f=>f.id===current.get("f"))?.id ?? field.id)
      q.set("layer",options.find(l=>l===current.get("layer")) ?? layer)
      q.set("date",current.get("date") ?? date)
    }
    for (const [name,value] of Object.entries(overrides)) q.set(name,value)
    window.history.replaceState(null, "", "/map?"+q.toString())
  }
  const pick=(id:string)=>{ if(id===field?.id) recenter(v=>v+1); else replace({f:id}) }
  const label = (l:Layer) => l==="base" ? (ar?"الخلفية":"Basemap") : l==="RGB" ? (ar?"ألوان طبيعية":"True colour") : l
  const login = signedIn ? "/dashboard/fields" : "/auth/login?next=%2Fdashboard%2Ffields"
  return <main id="main-content" className="hvExplorer" dir={ar?"rtl":"ltr"}>
    <header>
      <Link href="/" className="hvLogo" dir="ltr"><img src="/favicon.svg" alt="" width="31" height="31"/>Harvexi</Link>
      <span className="hvCaption">{ar?"خريطة الحقول":"Field map"}</span>
      <button className="lang" onClick={()=>{const lang=ar?"en":"ar"; setLanguage(lang); replace({lang})}}>{ar?"EN":"العربية"}</button>
      <Link href={login} className="hvPrimary" prefetch={false}><LogIn size={16}/>{signedIn?(ar?"حقولي":"My fields"):(ar?"تسجيل الدخول":"Sign in")}</Link>
    </header>
    <div className={"hvBody"+(field?" archive":"")}>
      <div className="hvCanvas" dir="ltr">
        {/* Recreate the Leaflet viewport only when crossing between the global and field layouts.
            Date and layer changes preserve the user's pan and zoom. */}
        <ReferenceMap key={field ? "fields" : "world"} ar={ar} active={field?.id??null} onPick={pick} revision={revision} image={image} opacity={opacity/100}/>
        <button className="hvFit" onClick={()=>recenter(v=>v+1)} aria-label={field ? (ar?"توسيط الحقل":"Centre field"):(ar?"إظهار العالم":"Fit world")}><Crosshair size={18}/></button>
      </div>
      {!field ? <div className="hvWorld">
        <div><h1>{ar?"استكشف صور الأقمار الصناعية":"Explore satellite imagery"}</h1>
          <p>{ar?"قرّب الخريطة أو اختر حقلًا من الأرشيف لمقارنة القراءات.":"Zoom in or open an example field to compare observations."}</p></div>
        <Link className="hvPrimary" href={"/map?atlas=1&lang="+language}><ScanLine size={18}/>{ar?"استكشف حقلًا من الأرشيف":"Open field archive"}</Link>
      </div> : <>
        <aside>
          <div className="hvRow">
            <h1><Satellite size={17}/>{ar?"مثال من الأرشيف":"Field archive"}</h1>
            <Link href={"/map?lang="+language}><Globe2 size={16}/>{ar?"العالم":"World"}</Link>
          </div>
          <select aria-label={ar?"حقل من الأرشيف":"Archive field"} value={field.id} onChange={e=>pick(e.target.value)}>
            {examples.map(f=><option key={f.id} value={f.id}>{f.name} · {f.ha.toFixed(1)} {ar?"هكتار":"ha"}</option>)}
          </select>
          <div className="hvOptions" role="group" aria-label={ar?"الطبقة":"Layer"}>
            {options.map(l=><button key={l} aria-pressed={l===layer} onClick={()=>replace({layer:l})}>{label(l)}</button>)}
          </div>
          {!frame && (archive?.id===field.id && archive.failed
            ? <button onClick={()=>retry(v=>v+1)}>{ar?"تعذّر تحميل الرصد. أعد المحاولة":"Observation unavailable. Retry"}</button>
            : <p role="status">{ar?"جارٍ تحميل الرصد…":"Loading observation…"}</p>)}
          {frame && <section aria-live="polite">
            {date!==frame.date && layer!=="base" && <p role="status">{ar?"لا تتوفر قراءة في التاريخ المطلوب. نعرض أقرب رصد سابق إن وُجد، وإلا فأول رصد متاح.":"No reading on that date. Showing the previous observation, or the earliest one available."}</p>}
            {reading && index ? <>
              <p>{descriptions[index][ar?0:1]} · {reading.resolution} {ar?"م":"m"}</p>
              <div className="hvValue"><bdi>{reading.summary.mean.toFixed(3)}</bdi>
              {change && previous && <span className={change.delta<0?"down":"up"} dir="ltr">
                {Math.abs(change.delta)>=.0005 && (change.delta<0?<ArrowDownRight size={17}/>:<ArrowUpRight size={17}/>)}
                {Math.abs(change.delta)<.0005?"≈ 0":(change.delta>0?"+":"")+change.delta.toFixed(3)}</span>}
              </div>
              {change && previous && <p>{ar?"مقارنةً برصد":"Since"} {shortDate(previous.date,ar)} · {change.count} {ar?"بكسل مشترك":"matched pixels"}</p>}
              <div className="hvLegend" style={{background:spectralGradient(index)}}/>
              <div className="hvRow ticks" dir="ltr"><span>−1</span><span>0</span><span>+1</span></div>
              <div className="hvRow"><span>{ar?"البكسلات الصالحة":"Valid pixels"}</span><bdi dir="ltr">{reading.summary.validPixels} / {reading.summary.insidePixels}</bdi></div>
              <div className="hvRow"><span>{ar?"التغطية الصالحة":"Valid coverage"}</span><bdi>{(reading.summary.coverage*100).toFixed(1)}%</bdi></div>
            </> : <p>{layer==="base"?(ar?"الخلفية مرجع لتحديد الحدود. يختلف تاريخ التصوير حسب الموقع.":"Use the basemap to locate boundaries. Image dates vary by location."):(ar?"داخل حدود الحقل تظهر الألوان الطبيعية يوم الرصد، بدقة ١٠ أمتار للبكسل.":"The field shows true colour on the observation date at 10 m per pixel.")}</p>}
            {image && <label className="hvRow">{ar?"وضوح الطبقة":"Opacity"}<input type="range" min="0" max="100" value={opacity} onChange={e=>setOpacity(+e.target.value)} dir="ltr"/><bdi>{opacity}%</bdi></label>}
          </section>}
          <small>{ar?"الحدود توضيحية. تاريخ الرصد يخصّ ما داخل الحقل فقط، وقد يختلف تاريخ الصورة المحيطة به.":"Illustrative boundaries. The observation date applies to the field only. Surrounding imagery may be older or newer."}</small>
          <Link href={signedIn?"/dashboard/fields":"/auth/login?next=%2Fdashboard%2Ffields"} prefetch={false} className="hvAccount">
            {ar?"افتح حقولي المحفوظة":"Open my saved fields"}</Link>
        </aside>
        {frames && frame && layer!=="base" && <div className="hvTimeline">
          <div className="hvRow"><strong><bdi>{label(layer)}</bdi> · <time dateTime={frame.date}>{shortDate(frame.date,ar)} {frame.date.slice(0,4)}</time></strong><small>{ar?"تاريخ الرصد":"Observation date"}</small></div>
          <div className="hvDates" dir="ltr">
            {frames.map(f=><button key={f.date} aria-pressed={f===frame} onClick={()=>replace({date:f.date})}
              ref={el=>{if(el && f===frame) el.parentElement!.scrollLeft=el.offsetLeft-(el.parentElement!.clientWidth-el.clientWidth)/2}}>
              {index && <span style={{height:Math.min(100,Math.max(4,50+50*f.layers[index].summary.mean))+"%"}}/>}
              <time dateTime={f.date} dir={ar?"rtl":"ltr"}>{shortDate(f.date,ar)}</time>
            </button>)}
          </div>
        </div>}
      </>}
    </div>
  </main>
}
