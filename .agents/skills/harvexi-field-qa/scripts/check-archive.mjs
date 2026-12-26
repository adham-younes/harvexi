// Public Harvexi archive only. No dependencies, network, credentials or writes.
import {readFileSync, readdirSync} from 'node:fs'
import {crc32, inflateSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {join} from 'node:path'

const dir = 'web/public/field-archive'
const read = file => readFileSync(join(dir, file))
const files = readdirSync(dir)
const plots = files.filter(x => /^f\d+\.json$/.test(x))
const images = new Set()
const indices = ['NDVI', 'NDRE', 'NDMI', 'EVI']
let frames = 0, layers = 0, changes = 0

function checkPng(buf, label, countPixels = false) {
  assert.equal(buf.subarray(0,8).toString('hex'), '89504e470d0a1a0a', label)
  const dat = []
  let offset = 8, width = 0, height = 0, end = false
  while (offset + 12 <= buf.length) {
    const n = buf.readUInt32BE(offset)
    const stop = offset+8+n
    assert(stop+4 <= buf.length, label+' truncated chunk')
    const kind = buf.toString('ascii',offset+4,offset+8)
    assert.equal(crc32(buf.subarray(offset+4,stop)),buf.readUInt32BE(stop),label+' '+kind+' CRC')
    const bytes = buf.subarray(offset+8,stop)
    if (kind === 'IHDR') {
      assert(offset === 8 && n === 13, label)
      width = bytes.readUInt32BE(0)
      height = bytes.readUInt32BE(4)
      assert(width && height && width*height <= 4_000_000, label+' invalid dimensions')
      assert.equal(bytes.subarray(8).toString('hex'),'0806000000',label+' expected non-interlaced RGBA8')
    }
    if (kind === 'IDAT') dat.push(bytes)
    offset = stop+4
    if (kind === 'IEND') { end = n === 0; break }
  }
  assert(end && width && offset === buf.length && dat.length, label+' incomplete PNG')
  const stride = width*4+1
  const pixels = inflateSync(Buffer.concat(dat), {maxOutputLength:stride*height})
  assert.equal(pixels.length,stride*height,label)
  if (!countPixels) return
  // PNG filters operate per channel. Only reconstruct alpha for the coverage mask.
  const row = new Uint8Array(width)
  let visible = 0
  for (let i=0; i<pixels.length; i+=stride) {
    const type = pixels[i]
    assert(type<=4,label+' unknown filter')
    let left=0, diagonal=0
    for (let x=0; x<width; x++) {
      const above = row[x]
      let pred = 0
      if (type===1) pred=left
      if (type===2) pred=above
      if (type===3) pred=(left+above)>>1
      if (type===4) {
        const p=left+above-diagonal
        const a=Math.abs(p-left), b=Math.abs(p-above), c=Math.abs(p-diagonal)
        pred=a<=b && a<=c ? left : b<=c ? above : diagonal
      }
      left=(pixels[i+4*(x+1)]+pred)&255
      row[x]=left
      diagonal=above
      if (left) visible++
    }
  }
  return visible
}

assert(plots.length,'Run from the Harvexi root with its public archive.')
for (const plot of plots) {
  let prior
  for (const frame of JSON.parse(read(plot))) {
    const {date,rgb,scene} = frame
    const tag = plot+' '+date
    assert(/^\d{4}-\d{2}-\d{2}$/.test(date) && (!prior || prior.date<date), tag)
    assert.equal(new Date(date).toISOString().slice(0,10),date,tag)
    assert(scene.includes(date.replaceAll('-','')),tag+' scene date')
    const file = date+'.png'
    assert.equal(rgb.dataUrl,'/field-archive/'+file,tag)
    if (!images.has(file)) { checkPng(read(file),file); images.add(file) }
    for (const index of indices) {
      const {overlay,summary,change} = frame.layers[index]
      const label = tag+' '+index
      assert(overlay.dataUrl.startsWith('data:image/png;base64,'),label)
      const png = Buffer.from(overlay.dataUrl.split(',')[1],'base64')
      const visible = checkPng(png,label,true)
      assert.equal(visible,summary.validPixels,label+' visible vs valid pixels')
      if (change) {
        assert(prior && change.count>0 && change.count<=Math.min(visible,prior.layers[index].summary.validPixels),label+' overlap count')
        assert(Math.abs(change.after-change.before-change.delta)<1e-6,label+' change')
        changes++
      }
      layers++
    }
    frames++
    prior=frame
  }
  assert(prior,plot+' empty')
}
assert.deepEqual([...images].sort(),files.filter(x=>x.endsWith('.png')).sort())
console.log(JSON.stringify({plots:plots.length, dates:images.size, frames, layers, changes}))
