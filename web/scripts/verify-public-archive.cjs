const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const fields = require('../src/app/map/examples.json')
const root = path.join(__dirname,'..','public','field-archive')
const dims = png => {
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  return [png.readUInt32BE(16),png.readUInt32BE(20)]
}
const corners = c => {
  assert.equal(c.length,4)
  for (const [x,y] of c) assert.ok(Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)<180 && Math.abs(y)<90)
}
test('Public archive contains only six named reference plots and ten valid dates per field',()=>{
  assert.deepEqual(fields.map(f=>f.id),['f0','f1','f2','f3','f4','f5'])
  const expected = new Set()
  for (const f of fields) {
    assert.deepEqual(Object.keys(f).sort(),['ha','id','name','polygon'])
    expected.add(f.id+'.json')
    const ring=f.polygon.coordinates[0]
    assert.deepEqual(ring[0],ring.at(-1))
    const frames=JSON.parse(fs.readFileSync(path.join(root,f.id+'.json')))
    assert.equal(frames.length,10)
    assert.equal(new Set(frames.map(frame=>frame.date)).size,10)
    for (const [i,d] of frames.entries()) {
      if (i) assert.ok(d.date>frames[i-1].date)
      expected.add(d.date+'.png')
      assert.match(d.date,/^2025-\d{2}-\d{2}$/)
      assert.ok(d.scene.includes(d.date.replaceAll('-','')))
      assert.equal(d.rgb.dataUrl,'/field-archive/'+d.date+'.png')
      assert.deepEqual(dims(fs.readFileSync(path.join(root,d.date+'.png'))),[384,384])
      corners(d.rgb.corners)
      for(const [k,res] of Object.entries({NDVI:10,NDRE:20,NDMI:20,EVI:10})){
        const layer=d.layers[k],s=layer.summary
        assert.equal(layer.resolution,res)
        assert.ok(s.validPixels>0 && s.validPixels<=s.insidePixels)
        assert.ok(Math.abs(s.validPixels/s.insidePixels-s.coverage)<1e-6)
        assert.ok(s.mean>=s.min && s.mean<=s.max)
        assert.match(layer.overlay.dataUrl,/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/)
        const [w,h]=dims(Buffer.from(layer.overlay.dataUrl.split(',')[1],'base64'))
        assert.ok(w*h>=s.insidePixels)
        corners(layer.overlay.corners)
        if (layer.change) {
          assert.ok(i>0 && layer.change.count>0 && layer.change.count<=s.validPixels)
          assert.ok(Math.abs(layer.change.after-layer.change.before-layer.change.delta)<1e-6)
        }
      }
    }
  }
  assert.deepEqual(fs.readdirSync(root).sort(), [...expected].sort())
})
test('18 June reference reading matches the archived field and matched-pixel delta',()=>{
  const frames = require('../public/field-archive/f0.json')
  const target = frames.findIndex(d=>d.date==='2025-06-18')
  const layer = frames[target].layers.NDVI
  assert.equal(frames[target-1].date,'2025-06-16')
  assert.equal(layer.summary.mean.toFixed(3),'0.640')
  assert.equal(layer.change.delta.toFixed(3),'-0.090')
  assert.equal(layer.change.count,4183)
})
