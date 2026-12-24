// All stored dollars are signed, in thousands of US dollars. Only format for display.
export const labels = { net: 'Net', operating: 'Operating' }
export const record = (c, year) => c.years.find(r => r.year === year)
export const ratio = (r, metric) => 100 * r[metric] / r.revenue
export const firm = (d, id) => d.companies.find(c => c.id === id)
export const years = d => [...new Set(d.companies.flatMap(c => c.years.map(r => r.year)))].sort((a,b) => a-b)
export const shared = (a, b) => a.years.map(r => r.year).filter(y => record(b,y)).sort((x,y) => x-y)
export const shareKey = ({company, vs, year, metric}) => '#' + new URLSearchParams({company,vs,year,metric})
export function selection(d, raw) {
  const fallback = d.presets[0]
  const opt = typeof raw === 'string' ? Object.fromEntries(new URLSearchParams(raw.replace(/^#/, ''))) : raw
  const a = firm(d,opt.company) || firm(d,fallback.company)
  const choices = d.companies.filter(c => c !== a && shared(a,c).length)
  const b = choices.find(c => c.id === opt.vs) || choices.find(c => c.id === fallback.vs) || choices[0]
  const valid = shared(a,b)
  const wanted = Number(opt.year) || fallback.year
  const year = valid.reduce((x,y)=> Math.abs(wanted-x)<=Math.abs(wanted-y) ? x : y)
  const metric = Object.hasOwn(labels, opt.metric) ? opt.metric : fallback.metric
  return {company:a.id,vs:b.id,year,metric}
}
export function compare(d, state) {
  const a = firm(d,state.company), b = firm(d,state.vs)
  const row = c => ({...c, r:record(c,state.year), value:ratio(record(c,state.year),state.metric)})
  const ranking = d.companies.filter(c=>record(c,state.year)).map(row).sort((x,y)=>y.value-x.value || x.name.localeCompare(y.name))
  return {pair:[row(a),row(b)], available:shared(a,b), ranking}
}
export function validate(d) {
  const require = (x,msg) => { if (!x) throw Error(msg) }
  require(/^\d{4}-\d\d-\d\d$/.test(d.reviewed) && d.units==='US$ thousands','Missing date or units')
  const ids = new Set()
  for(const c of d.companies) {
    require(/^[a-z][a-z0-9-]*$/.test(c.id) && !ids.has(c.id) && c.name && c.model && c.note,'Company identity')
    ids.add(c.id)
    let prior = 0
    for(const r of c.years) {
      require(Number.isInteger(r.year) && r.year>prior && r.year>=1900 && r.year<=Number(d.reviewed.slice(0,4)), 'Year order')
      prior=r.year
      require([r.revenue,r.net,r.operating].every(Number.isSafeInteger) && r.revenue>0,'Invalid financial data')
      const src=d.sources[r.source]
      require(src?.label && /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/[0-9]+\/[0-9]+\/[a-zA-Z0-9_.-]+$/.test(src.url),'Invalid source')
      require(d.companies.some(other=>other!==c && record(other,r.year)),'A year needs a comparison')
    }
    require(prior, 'Empty coverage')
  }
  require(d.presets.length && ids.size>1,'Set at least one example')
  for(const p of d.presets) require(p.label && shareKey(selection(d,p))===shareKey(p),'Invalid example')
  return d
}
export function csv(d) {
  const cell = v => typeof v==='number' ? String(v) : '"'+String(v).replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"'
  const rows = d.companies.flatMap(c=>c.years.map(r=>[c.name,r.year,r.revenue,r.operating,r.net,
    Number(ratio(r,'operating').toFixed(4)),Number(ratio(r,'net').toFixed(4)),d.sources[r.source].url,d.reviewed]))
  return ['company,year_ended_dec_31,revenue_usd_thousands,operating_result_usd_thousands,net_result_usd_thousands,operating_per_100,net_per_100,source,reviewed',
    ...rows.map(r=>r.map(cell).join(','))].join('\r\n')+'\r\n'
}
