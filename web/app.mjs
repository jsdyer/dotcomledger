import {csv, compare, labels, ratio, record, selection, shareKey, validate, years} from './model.mjs'

const $ = id => document.getElementById(id)
function el(tag, cls='', text='') {
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  return node
}
const num=(value,n=0)=>Math.abs(value).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n})
const money = (value,n=2,plus=false) => (value<0?'−':value>0&&plus?'+':'')+'$'+num(value,n)
const shade = value => value>0 ? 'plus' : value<0 ? 'minus' : 'flat'
const scale = rows => Math.max(0.01,...rows.map(r=>Math.abs(r.value)))
const amount = v => Math.abs(v)<1000 ? money(v*1000,0) : money(v/1000,2)+'m'
function bar(v,max) {
  const box=el('div','bar '+shade(v))
  const fill=el('i')
  fill.style.width=(50*Math.abs(v)/max)+'%'
  box.setAttribute('aria-hidden','true')
  box.append(fill)
  return box
}
function anchor(url,label) {
  const a=el('a','',label+' ↗')
  a.href=url
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function button(text, action) {
  const x=el('button','',text)
  x.onclick=action
  return x
}
function stat(k,v) {
  const row=el('div','row stat')
  row.append(el('span','',k),el('b','',v))
  return row
}
function options(id, choices, chosen) {
  const select=$(id)
  select.replaceChildren(...choices.map(([key,name])=>new Option(name,key)))
  select.value=String(chosen)
}
function ledger(d) {
  const calendar=years(d)
  const all=d.companies
  const count=all.reduce((n,c)=>n+c.years.length,0)
  $('range').textContent=' · '+calendar[0]+'–'+calendar.at(-1)
  $('total').textContent=count
  $('review').textContent='Reviewed '+d.reviewed+' · '+all.length+' companies · '+count+' annual records. This fixed edition preserves the figures in the linked filings. Later restatements may differ.'
  $('download').href=URL.createObjectURL(new Blob([csv(d)],{type:'text/csv;charset=utf-8'}))
  $('download').textContent='All '+count+' records · CSV ↓'
  let state
  const presets=d.presets.map(p=>button(p.label,()=>show(p)))
  $('presets').append(...presets)
  function show(raw, jump=false) {
    state=selection(d,raw)
    const {year,company,vs,metric}=state
    const {pair,available,ranking}=compare(d,state)
    const key=shareKey(state)
    if (location.hash!==key) history.replaceState(null,'',key)
    $('link').hidden=true
    $('share').textContent='Copy comparison link'
    options('company',all.map(c=>[c.id,c.name]),company)
    options('vs',all.filter(c=>c.id!==company && c.years.some(r=>record(pair[0],r.year))).map(c=>[c.id,c.name]),vs)
    options('year',available.map(y=>[y,y]),year)
    $('metric').value=metric
    presets.forEach((p,i)=>p.setAttribute('aria-pressed',String(shareKey(d.presets[i])===key)))
    const requested=typeof raw==='string'?Object.fromEntries(new URLSearchParams(raw.replace(/^#/,''))):raw
    const notice=[]
    if(requested.year && +requested.year!==year) notice.push('No shared record for that year. Showing '+year+'.')
    if((requested.vs && requested.vs!==vs)||(requested.company && requested.company!==company)) notice.push('Showing a pair with overlapping coverage.')
    if(available.length<calendar.length) notice.push('Shared years only · '+available.join(', ')+'.')
    $('notice').textContent=notice.join(' ')
    $('caption').textContent=labels[metric]+' result per US$100 of revenue'
    $('tag').textContent=year
    $('cards').replaceChildren()
    $('originals').replaceChildren()
    for(const c of pair) {
      const card=el('article','sheet '+shade(c.value))
      const src=d.sources[c.r.source]
      card.append(el('div','sector',c.model),el('h3','',c.name),
        el('strong','value',money(c.value,2,true)),
        el('div','verdict',c.value<0?'Loss':c.value>0?'Profit':'Break-even'),
        bar(c.value,scale(pair)),stat('Revenue',amount(c.r.revenue)),
        stat(labels[metric]+(c.value<0?' loss':' income'),amount(c.r[metric])),
        anchor(src.url,'SEC filing'))
      $('cards').append(card)
      const original=el('article','source')
      original.append(el('h3','',c.name+' · '+year),
        stat('Revenue',money(c.r.revenue,0)),stat('Operating result',money(c.r.operating,0)),stat('Net result',money(c.r.net,0)),
        el('p','',c.note),anchor(src.url,src.label))
      $('originals').append(original)
    }
    const [high,low]=[...pair].sort((a,b)=>b.value-a.value)
    const delta=high.value-low.value
    $('difference').textContent=delta===0?'The margins are equal.':high.name+' led '+low.name+' by '+(delta<0.005?'less than 0.01':num(delta,2))+' percentage points on '+labels[metric].toLowerCase()+' margin.'
    $('explain').textContent=(metric==='net'?'Net income includes taxes and non-operating items.':'Operating income measures results before interest, income tax and other non-operating items.')+' Figures marked “m” are in millions. Both bars share one scale.'
    $('historyCaption').textContent=labels[metric]+' result per US$100 · '+pair.map(c=>c.name).join(' and ')
    $('history').replaceChildren()
    function histRow(label,data,action,current=false) {
      const row=action?button('',action):el('div')
      row.className='history-row'
      if(action) row.setAttribute('aria-pressed',String(current))
      row.append(el('span','',label))
      for(const [v,cls] of data) row.append(el('span',cls,v))
      $('history').append(row)
    }
    histRow('Year',pair.map(c=>[c.name,'']))
    for(const y of calendar){
      const info=pair.map(c=>{
        const r=record(c,y)
        if(!r) return ['—','muted']
        const value=ratio(r,metric)
        return [money(value,2,true),shade(value)]
      })
      const choose=available.includes(y)?()=>show({...state,year:y},true):null
      histRow(y,info,choose,y===year)
    }
    $('peers').textContent='Across the web in '+year
    $('rankingNote').textContent=labels[metric]+' result per US$100, highest first. Bars share a separate scale for this list. Choose a company to compare it with '+pair[0].name+'.'
    $('ranking').replaceChildren()
    for(const c of ranking){
      const row=c.id===company?el('div'):button('',()=>show({...state,vs:c.id},true))
      row.className='peer'
      if(c.id!==company) row.setAttribute('aria-pressed',String(c.id===vs))
      row.append(el('span','',c.name+(c.id===company?' · Base':'')),bar(c.value,scale(ranking)),el('b',shade(c.value),money(c.value,2,true)))
      $('ranking').append(row)
    }
    const absent=all.filter(c=>!record(c,year)).map(c=>c.name)
    $('absent').textContent=absent.length?'No record in this selection for '+absent.join(', ')+' in '+year+'.':''
    if(jump) {
      $('spread').focus({preventScroll:true})
      $('spread').scrollIntoView({block:'start'})
    }
  }
  for (const id of ['company','vs','year','metric']) $(id).onchange=()=>{
    const v=$(id).value
    const next={...state,[id]:v}
    if(id==='company'&&v===state.vs) next.vs=state.company
    show(next)
  }
  $('swap').onclick=()=>show({...state,company:state.vs,vs:state.company})
  $('share').onclick=async()=>{
    const link=location.href
    try {
      await navigator.clipboard.writeText(link)
      if(location.href===link) $('share').textContent='Link copied'
    } catch {
      $('link').hidden=false
      $('link').value=location.href
      $('link').select()
    }
  }
  window.addEventListener('hashchange',()=>show(location.hash))
  show(location.hash)
  $('tool').hidden=false
  $('status').hidden=true
}
try {
  const res=await fetch('./data/ledger.json')
  if (!res.ok) throw Error('Dataset unavailable')
  ledger(validate(await res.json()))
} catch {
  $('status').textContent='The ledger could not load. Reload this page or use the source link to read the records.'
}
