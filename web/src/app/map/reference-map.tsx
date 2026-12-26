"use client"

import { useEffect, useState } from "react"
import { GeoJSON, MapContainer, ScaleControl, TileLayer, useMap } from "react-leaflet"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { PhotographicTiles } from "@/components/maps/photographic-tiles"
import { ProjectedRaster } from "@/components/maps/projected-raster"
import { MapCredits } from "@/components/maps/map-credits"
import { mapboxSatellite } from "@/lib/maps/field-basemaps"
import type { Polygon } from "geojson"
import examples from "./examples.json"

export type ImageLayer = { dataUrl: string; corners: [number, number][] }
type Props = {
  active: string | null
  onPick: (id: string) => void
  revision: number
  ar: boolean
  image?: ImageLayer
  opacity: number
}

// Keep the aerial reference separate from the satellite measurements, including at low zoom.
const ortho = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg"
const credit = '<a href="/data-credits">© IGN BD ORTHO® · Géoplateforme</a>'
const area = L.latLngBounds([47.6, 0.8], [48.7, 2.4])

function Scene({ active, onPick, revision, ar, image, opacity }: Props) {
  const map = useMap()
  const selected = examples.find(item => item.id === active)
  const [failed, setFailed] = useState(false)
  const [tokenFailed, setTokenFailed] = useState(false)
  const useCommercial = !!mapboxSatellite && !tokenFailed
  useEffect(() => {
    const el = map.getContainer()
    const fit = () => {
      map.invalidateSize({pan:false})
      const {x,y} = map.getSize()
      if (!x || !y) return
      const min = Math.max(0, Math.ceil(10 * Math.log2(Math.max(x,y) / 256)) / 10)
      // setMinZoom can schedule a late animated zoom that overrides fitBounds.
      // Lower the previous limit before fitting, then lock the new limit in place.
      if (min < map.getMinZoom()) map.setMinZoom(min)
      if (!selected) map.setView([16,0], min, {animate:false})
      else map.fitBounds(L.geoJSON(selected.polygon as Polygon).getBounds(), {
        animate:false, paddingTopLeft:[x<520?55:70,48], paddingBottomRight:[x<520?26:70,x<520?84:80], maxZoom:17
      })
      map.setMinZoom(min)
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(el)
    return () => resize.disconnect()
  }, [map, selected, revision])
  return <>
    {useCommercial && mapboxSatellite ?
      <TileLayer url={mapboxSatellite.url} attribution={mapboxSatellite.attribution} maxZoom={19}
        referrerPolicy="origin" eventHandlers={{ tileerror: () => setTokenFailed(true) }} /> :
      <>
        <PhotographicTiles onBaseError={() => setFailed(true)}/>
        {active && <TileLayer url={ortho} bounds={area} attribution={credit} zIndex={6}
          minZoom={13} maxNativeZoom={19} maxZoom={19} referrerPolicy="no-referrer" />}
      </>}
    {active && examples.map(field =>
      <GeoJSON key={field.id} data={field.polygon as Polygon}
        eventHandlers={{click: () => onPick(field.id)}}
        style={{color:field.id === active ? "#5dffbd" : "#ffffff", fillOpacity:.02,
          weight:field.id === active ? 2.5 : 1, opacity:field.id === active ? 1 : .82}} />)}
    {selected && image && <ProjectedRaster url={image.dataUrl} corners={image.corners}
      polygon={selected.polygon as Polygon} opacity={opacity} />}
    <ScaleControl imperial={false} position="topright"/>
    <MapCredits mapbox={useCommercial} ar={ar} measurement={!!image}/>
    {failed && <div role="status" dir={ar?"rtl":"ltr"} className="mapNotice">
      {ar ? "تعذّر تحميل بعض الصور." : "Some imagery tiles did not load."}
      <button onClick={() => location.reload()}>{ar ? "إعادة التحميل" : "Reload"}</button></div>}
  </>
}

export default function ReferenceMap(props: Props) {
  const initial = examples.find(f => f.id === props.active)
  const center = initial ? L.geoJSON(initial.polygon as Polygon).getBounds().getCenter() : L.latLng(16,0)
  return <MapContainer className="referenceMap" center={center} zoom={initial ? 15 : 2} minZoom={0} maxZoom={19}
    zoomSnap={0.1} zoomDelta={1} maxBounds={[[-85.051, -180],[85.051,180]]}
    maxBoundsViscosity={1} worldCopyJump={false} scrollWheelZoom={true}>
    <Scene {...props} />
  </MapContainer>
}
