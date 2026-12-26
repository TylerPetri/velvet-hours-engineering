(() => {
  const $ = id => document.getElementById(id)
  const all = selector => document.querySelectorAll(selector)
  const {run, services, serviceKeys} = LabModel
  const names = LabModel.scenarios
  const starting = {
    checkout: ['One item in stock','Play the trace to follow checkout 1042 through the services. You can pause or select any step.'],
    timeout: ['Lose the payment response','At step 5 the provider will have a successful charge, but Orders will have no answer.'],
    race: ['Two shoppers, one unit','A and B use different order references. Change the first request to test either arrival order.'],
    outage: ['Stop publication after commit','The order will be saved before the event can leave the outbox. Resume publishing when prompted.'],
    tenant: ['Same reference, different shops','Books requests order 1042 from Market. Inspect the records to see which order each shop can read.']
  }
  const rules = [
    f=>'Available + held + sold = '+f.stats[0]+' + '+f.stats[1]+' + '+f.sold+' = 1.',
    ()=>'At most one charge, tied to a valid reservation.',
    ()=>'A hold becomes a sale only after payment is known.',
    ()=>'Each confirmed order has a sale and one outbox row.',
    f=>'Processed '+f.deliveries+' '+(f.deliveries===1?'delivery':'deliveries')+' and issued '+f.receipts+' '+(f.receipts===1?'receipt.':'receipts.'),
    ()=>'A cross-shop lookup returns no order data.'
  ]
  const steps = $('steps')
  const dialog = $('dialog')
  const speeds = [1,1.5,2,0.5]
  const number = n=>String(n).padStart(2,'0')
  let kind='checkout', first='A', position=-1, frames=[], view='trace'
  let speed=0, playing=false, timer, lastFrame, isSimulator=true

  all('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
  const map = serviceMap(inspect)
  $('scenarios').innerHTML=Object.entries(names).map(([key,[label,symbol]])=>
    '<button data-kind="'+key+'">'+icon(symbol)+label+'</button>').join('')
  $('directory').innerHTML=serviceKeys.map((id,i)=>{
    const [name,tech,description]=services[id]
    return '<article><span class="index">'+number(i+1)+'</span><h3>'+name+'</h3><span class="tech">'+tech+'</span><p>'+description+'</p></article>'
  }).join('')

  function halt(){
    clearTimeout(timer)
    playing=false
  }
  function schedule(){
    clearTimeout(timer)
    if(playing)timer=setTimeout(()=>go(position+1,true),3100/speeds[speed])
  }
  function controls(){
    const frame=frames[position]
    const end=position===frames.length-1
    const label=playing?'Pause':end?'Replay':frame?.action||(position<0?'Play trace':'Resume')
    $('run').innerHTML=icon(playing?'pause':end?'reset':'play')+label
    $('reset').disabled=position<0
    $('step').disabled=end
    $('prev').disabled=position<0
    $('speed').textContent=speeds[speed]+'×'
    $('speed').setAttribute('aria-label','Speed '+speeds[speed]+' times. Change playback speed')
    $('badge').textContent=position<0?'Ready':end?'Complete':frame.action?'Your turn':playing?'Running':'Paused'
    $('badge').className=end?'finished':frame?.action?'attention':playing?'running':''
    $('count').textContent=number(position+1)+' / '+number(frames.length)
    $('seek').value=position+1
    $('seek').style.setProperty('--pct',(position+1)*100/frames.length+'%')
    $('seek').setAttribute('aria-valuetext',frame?frame.title:'Ready')
  }

  function renderInspector(){
    const current=frames[position]
    for (const key of ['trace','records','checks'])$(key).hidden=view!==key
    for (const btn of all('[data-view]'))btn.setAttribute('aria-pressed',btn.dataset.view===view)
    Array.from(steps.children).forEach((button,i)=>{
      const state=i===position?'here':i<position?'done':''
      button.className=state+(frames[i].warning&&state?' fault':'')
      if(i===position)button.setAttribute('aria-current','step')
      else button.removeAttribute('aria-current')
      button.firstElementChild.innerHTML=state&&frames[i].warning?'!':i<position?icon('check'):number(i+1)
    })
    if(view==='trace'){
      const area=$('trace'), currentButton=steps.children[position]
      if(!currentButton)area.scrollTop=0
      else if(area.scrollHeight>area.clientHeight){
        const r=currentButton.getBoundingClientRect(), box=area.getBoundingClientRect()
        if(r.bottom>box.bottom-6)area.scrollTop+=r.bottom-box.bottom+6
        if(r.top<box.top+6)area.scrollTop+=r.top-box.top-6
      }
      return
    }
    if(!current){
      $(view).innerHTML='<div class="empty">'+icon(view==='checks'?'success':'outbox')+'<h3>Waiting for the first step</h3><p>Play the trace or step forward to inspect '+(view==='checks'?'six state checks.':'data and local operations.')+'</p></div>'
      return
    }
    const heading='<div class="inspect-head"><span>STEP '+number(position+1)+'</span>'+current.title+'</div>'
    if(view==='checks'){
      $('checks').innerHTML=heading+current.invariants.map((check,i)=>
        '<div class="rule">'+icon(check.ok?'success':'warning')+'<div><b>'+check.name+'</b><p>'+rules[i](current)+'</p></div></div>').join('')+
        '<p class="fine">Checks apply to this model snapshot only.</p>'
    }else{
      const before=frames[position-1]?.records||[]
      const rows=current.records.map(row=>{
        const same=before.some(r=>r.store===row.store&&r.key===row.key&&r.value===row.value)
        return '<tr class="'+(same||!position?'':'changed')+'"><td>'+row.store+'</td><td>'+row.key+'</td><td>'+row.value+'</td></tr>'
      }).join('')
      const tx=current.tx?'<div class="label">Local operation · pseudocode</div><pre>'+current.tx.map(s=>'<code>'+s+'</code>').join('')+'</pre>':'<p class="fine">No local operation to display for this step.</p>'
      $('records').innerHTML=heading+tx+'<div class="label">Snapshot · changes in gold</div><table><thead><tr><th>Store</th><th>Key</th><th>Value</th></tr></thead><tbody>'+rows+'</tbody></table>'
    }
  }

  function draw(animate=true){
    const frame=frames[position]
    const totals=frame?[...frame.stats,frame.queued,frame.receipts]:[1,0,0,0,0,0]
    const labels=['Available','Held','Charges','Confirmed','Queued','Receipts']
    $('counters').innerHTML=labels.map((key,i)=>{
      const was=$('counters').children[i]?.lastElementChild.textContent
      const changed=position>=0&&was!==String(totals[i])
      return '<div><span>'+key+'</span><b class="'+(changed?'changed':'')+'">'+totals[i]+'</b></div>'
    }).join('')
    $('headline').textContent=frame?.title||starting[kind][0]
    $('note').textContent=frame?.detail||starting[kind][1]
    $('current').setAttribute('data-op',frame?.op||'')
    controls()
    renderInspector()
    if(frame!==lastFrame)map(frame,frames[position-1],animate)
    lastFrame=frame
  }
  function go(index,auto=false){
    if(index < -1 || index>=frames.length)return
    halt()
    position=index
    playing=auto && !frames[index]?.action && position<frames.length-1
    draw()
    schedule()
  }
  function toggle(){
    if(playing){halt();controls()}
    else go(position===frames.length-1?0:position+1,true)
  }
  function select(next,at=-1){
    halt()
    kind=next
    view='trace'
    frames=run(kind,first)
    $('summary').textContent=names[kind][2]
    $('race').hidden=kind!=='race'
    for(const el of all('[data-first]'))el.setAttribute('aria-pressed',el.dataset.first===first)
    for(const el of all('[data-kind]'))el.setAttribute('aria-pressed',el.dataset.kind===kind)
    $('seek').max=frames.length
    steps.innerHTML=frames.map((f,i)=>
      '<button aria-label="Step '+(i+1)+', '+f.title+'"><span class="marker"></span><span>'+f.title+'<code>'+f.op+'</code></span></button>').join('')
    Array.from(steps.children).forEach((button,i)=>button.onclick=()=>go(i))
    position=at
    draw(false)
  }
  $('run').onclick=()=>{
    // Fit the map and the transport in the phone viewport when possible.
    const panel=document.querySelector('.primary')
    const rect=panel.getBoundingClientRect()
    if(!playing&&innerWidth<=680&&rect.bottom>innerHeight&&rect.height<innerHeight-8){
      window.scrollBy({top:rect.bottom-innerHeight+6,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    }
    toggle()
  }
  $('step').onclick=()=>go(position+1)
  $('prev').onclick=()=>go(position-1)
  $('reset').onclick=()=>go(-1)
  $('seek').oninput=e=>go(Number(e.target.value)-1)
  $('speed').onclick=()=>{speed=(speed+1)%speeds.length;controls();schedule()}
  all('[data-kind]').forEach(el=>el.onclick=()=>select(el.dataset.kind))
  all('[data-first]').forEach(el=>el.onclick=()=>{first=el.dataset.first;select('race')})
  all('[data-view]').forEach(el=>el.onclick=()=>{view=el.dataset.view;renderInspector()})

  function expand(){
    const wide=$('simulator').classList.toggle('wide')
    const btn=$('expand')
    btn.setAttribute('aria-pressed',String(wide))
    btn.title=wide?'Restore split view':'Expand map'
    btn.setAttribute('aria-label',btn.title)
    btn.innerHTML=icon(wide?'shrink':'expand')
  }
  $('expand').onclick=expand

  function show(title,body){
    halt()
    controls()
    $('dialog-title').textContent=title
    $('content').innerHTML=body
    dialog.showModal()
  }
  $('close').onclick=()=>dialog.close()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
  function inspect(id){
    const frame=frames[position]
    const [name,type,description]=services[id]||['Outbox','PostgreSQL · Owned by Orders','A pending event is written with each confirmed order. The publisher marks the event as sent only after the broker acknowledges it.']
    const relevant={stock:['stock','holds'],order:['orders'],outbox:['outbox'],pay:['payments'],bus:['stream'],mail:['receipts']}
    const rows=(frame?.records||[]).filter(row=>relevant[id]?.includes(row.store))
    const operations=frames.flatMap((f,i)=>f.node===id||(id==='outbox'&&f.tx?.some(s=>s.includes('outbox')))?[i]:[])
    const related=operations.map(i=>'<button data-jump="'+i+'"><span>'+number(i+1)+'</span>'+frames[i].title+'</button>').join('')
    show(name,'<div class="tech">'+type+'</div><p>'+description+'</p>'+
      (relevant[id]?'<div class="label">Current records</div><pre>'+(rows.map(r=>'<code>'+r.key+'   '+r.value+'</code>').join('')||'No entries at this step')+'</pre>':'')+
      (related?'<div class="label">Jump to step</div>'+related:''))
    for(const btn of all('[data-jump]'))btn.onclick=()=>{dialog.close();go(Number(btn.dataset.jump))}
  }

  // Reuse only a shared prefix. Once a trace diverges, replay directly to
  // the selected fault and show the state that needs reconciliation.
  $('fault').onclick=()=>{
    show('Inject a fault','<p>Keep the checkout steps shared with the selected scenario. If the traces have diverged, jump to the failure snapshot.</p>'+
      '<button data-fault="timeout"><b>Lose the payment reply</b><small>The provider charges once. Orders gets no reply.</small></button>'+
      '<button data-fault="outage"><b>Stop the publisher</b><small>Keep the confirmation in the outbox after commit.</small></button>')
    for(const btn of all('[data-fault]'))btn.onclick=()=>{
      const next=btn.dataset.fault, target=run(next)
      const stop=target.findIndex(f=>f.action)
      const shared=position<stop&&frames.slice(0,position+1).every((f,i)=>f.op===target[i].op&&f.title===target[i].title)
      dialog.close()
      select(next,shared?position:stop)
      if(shared)toggle()
    }
  }
  $('help').onclick=()=>show('Simulator guide',
    '<p>This is a deterministic browser model with synthetic data. The benchmark results come from separate backend tests.</p>'+
    '<p>Select a scenario and play. At a fault, use the highlighted action to recover. Choosing another scenario resets the trace.</p>'+
    '<p>Records shows local operations and changed rows. Checks evaluates the state at each step. Queued counts pending outbox entries.</p>'+
    '<p>Select a component to inspect it. Dotted links carry events. The outbox belongs to Orders and shares its database transaction.</p>'+
    '<div class="label">Keyboard controls</div><p><kbd>Space</kbd> Play or pause &nbsp; <kbd>←</kbd> <kbd>→</kbd> Step &nbsp; <kbd>R</kbd> Reset</p>')
  document.addEventListener('keydown',e=>{
    if(dialog.open||!isSimulator||e.metaKey||e.altKey||e.ctrlKey||e.target.matches('input'))return
    if(e.key==='Escape'&&$('simulator').classList.contains('wide'))expand()
    if(e.key===' '&&!e.target.matches('button,a')){e.preventDefault();toggle()}
    if(e.key==='ArrowLeft')go(position-1)
    if(e.key==='ArrowRight')go(position+1)
    if(e.key.toLowerCase()==='r')go(-1)
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden){halt();controls()}})

  const measures=[
    ['Throughput','req/s',130.85,343.03,305.24],
    ['Median latency','ms',6.84,18.88,98.31],
    ['p95 latency','ms',16.72,61.77,200.31],
    ['p99 latency','ms',19.27,76.24,315.31]
  ]
  const clients=[1,8,32]
  function compare(n){
    for(const el of all('[data-n]'))el.setAttribute('aria-pressed',Number(el.dataset.n)===n)
    $('chart').innerHTML=measures.map(([label,unit,...values])=>
      '<div><span>'+label+'</span><b>'+values[clients.indexOf(n)].toFixed(2)+' <small>'+unit+'</small></b>'+
      values.map((v,i)=>'<div class="series '+(n===clients[i]?'chosen':'')+'"><code>'+clients[i]+'</code><div><i style="width:'+100*v/Math.max(...values)+'%"></i></div><code>'+v.toFixed(2)+'</code></div>').join('')+'</div>').join('')
    $('comparison').textContent=({
      1:'With one client the catalog had the lowest latency and the lowest throughput.',
      8:'Eight clients produced the highest throughput of the three tested levels.',
      32:'Going from 8 to 32 clients reduced throughput by 11% and more than tripled p95 latency.'
    })[n]
  }
  for(const n of clients){
    const button=document.createElement('button')
    button.textContent=n+(n===1?' client':' clients')
    button.dataset.n=n
    button.onclick=()=>compare(n)
    $('clients').append(button)
  }
  compare(8)
  function route(){
    const hash=location.hash.slice(1)
    const target=['services','benchmarks'].includes(hash)?hash:'simulator'
    isSimulator=target==='simulator'
    halt()
    if(dialog.open)dialog.close()
    for(const panel of all('main>section'))panel.hidden=panel.id!==target
    for(const a of all('nav a')){
      if(a.hash==='#'+target)a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    // Profile visitors land at the actual recovery decision, before any retry.
    if(hash==='recover'){
      const lost=run('timeout').findIndex(f=>f.op==='payments.timeout')
      select('timeout',lost)
      $('summary').textContent='The customer paid. Can you finish the order without charging twice?'
    }else if(Object.hasOwn(names,hash))select(hash)
    controls()
    window.scrollTo(0,0)
  }
  select('checkout')
  window.addEventListener('hashchange',route)
  route()
})()
