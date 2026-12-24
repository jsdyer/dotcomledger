import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {compare,csv,ratio,selection,shareKey,validate,years} from '../web/model.mjs'
const data=JSON.parse(fs.readFileSync(new URL('../web/data/ledger.json',import.meta.url)))
const get=(value='')=>compare(data,selection(data,value))
test('published source references and examples pass validation',()=>{
  assert.equal(validate(data),data)
  assert.ok(years(data).includes(2000))
  for(const p of data.presets) assert.equal(shareKey(selection(data,shareKey(p))),shareKey(p))
})
test('signed Amazon and eBay US$100 comparison',()=>{
  const [a,b]=get('#company=amazon&vs=ebay&year=2000&metric=net').pair
  assert.equal(a.value.toFixed(2),'-51.10')
  assert.equal(b.value.toFixed(2),'11.19')
  assert.equal(a.r.revenue,2761983)
  assert.equal(a.r.net,-1411273)
  assert.equal(a.r.operating,-863880)
  assert.ok(get('#company=amazon&year=2002&metric=operating').pair[0].value>0)
  assert.ok(get('#company=amazon&year=2002&metric=net').pair[0].value<0)
})
test('extreme losses are preserved and the comparison uses matching years',()=>{
  const q=get('#company=webvan&vs=google&year=2003')
  assert.deepEqual(q.available,[1999,2000])
  assert.equal(q.pair[0].r.year,2000)
  assert.ok(q.pair[0].value < -100)
  assert.equal(ratio({net:0,revenue:1},'net'),0)
  assert.ok(get('#year=2003').ranking.every(c=>c.id!=='webvan'))
  assert.equal(get('#year=2003').ranking[0].id,'ebay')
})
test('arbitrary fragments cannot create records or name a prototype property',()=>{
  const a=selection(data,'#company=foo&vs=%3Cscript%3E&year=1e999&metric=constructor')
  assert.equal(a.metric,'net')
  assert.ok(Number.isInteger(a.year))
  assert.ok(!shareKey(a).includes('script'))
  const b=selection(data,'#company=ebay&vs=ebay')
  assert.notEqual(b.company,b.vs)
})
test('number of companies can grow and all observed years are exported',()=>{
  const d=structuredClone(data)
  d.companies.push({...d.companies[0],id:'example',name:'Example, Inc.'})
  validate(d)
  const q=selection(d,'#company=example&vs=ebay&year=2000')
  const rows=compare(d,q).ranking
  assert.equal(rows.length,get().ranking.length+1)
  assert.equal(q.company,'example')
  const file=csv(d)
  assert.match(file,/"Example, Inc.",2000,2761983,-863880,-1411273/)
  assert.equal(file.trim().split('\r\n').length,d.companies.flatMap(c=>c.years).length+1)
})
test('incomplete, duplicate and malformed accounting inputs fail validation',()=>{
  for(const edit of [{revenue:0},{net:null},{operating:1.2},{source:'unknown'},{year:2026}]){
    const d=structuredClone(data)
    Object.assign(d.companies[0].years[0],edit)
    assert.throws(()=>validate(d))
  }
  const d=structuredClone(data)
  d.companies.push(d.companies[0])
  assert.throws(()=>validate(d))
})
