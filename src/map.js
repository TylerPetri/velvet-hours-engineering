// Small inline symbols keep the map usable from file:// and at high zoom.
const symbols = {
  store: 'M3 10v11h18V10M2 9l2-6h16l2 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 9ZM9 21v-6h6v6',
  gateway: 'M3 5h6v5H3zM15 14h6v5h-6zM9 7.5h5a4 4 0 0 1 4 4V14M6 10v2.5a4 4 0 0 0 4 4h5M14 3h7v5M21 3v5h-7ZM3 16v5h6',
  order: 'M5 4h4m6 0h4v17H5V4M9 2h6v4H9zM9 11h6m-6 4h6',
  stock: 'M3 7 12 2l9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  pay: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4',
  outbox: 'M4 6a8 3.3 0 1 0 16 0 8 3.3 0 1 0-16 0v12a8 3.3 0 0 0 16 0V6M4 12a8 3.3 0 0 0 16 0',
  bus: 'M2 10v4M6 6v12m4-15v18m4-14v10m4-12v14m4-9v4',
  mail: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 6l9 7 9-7',
  fault: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  clock: 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  help: 'M12 2a10 10 0 1 0 .01 0M9 9a3 3 0 1 1 4.3 2.7Q12 12 12 14m0 3h.01',
  check: 'm4 12 5 5L20 6',
  success: 'M12 2a10 10 0 1 0 .01 0M7.5 12l3 3 6-6',
  warning: 'M12 2a10 10 0 1 0 .01 0M12 7v6m0 4h.01',
  close: 'M6 6l12 12M18 6 6 18',
  play: 'M6 4l13 8-13 8z',pause: 'M6 5h3v14H6zM15 5h3v14h-3z',
  prev: 'M18 5 8 12l10 7ZM5 5v14', next:'M6 5l10 7-10 7ZM19 5v14',
  reset:'M4 4v6h6M4.4 10a8 8 0 1 1 1.1 6.8',
  expand:'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5',
  shrink:'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  mouse:'M5 3l14 9-7 1-3 7ZM13 14l5 6',
  list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5m-3-14-4 18'
}
function icon(id){
  return '<svg class="ico '+id+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[id]+'"/></svg>'
}

function serviceMap(inspect) {
  const nodes = document.getElementById('nodes')
  const paper = document.getElementById('lines')
  const graph = document.getElementById('graph')
  const layout = [
    ['store', 'Storefront','Browser'], ['gateway','Gateway','HTTP'],
    ['order','Orders','Go'], ['stock','Inventory','PostgreSQL'],
    ['mail','Notifications','Consumer'], ['bus','Event stream','Redpanda'],
    ['outbox','Outbox','Orders DB'], ['pay','Payments','Provider stub']
  ]
  const edges = [['store','gateway'],['gateway','order'],['order','stock'],['order','pay'],
                 ['order','outbox'],['outbox','bus'],['bus','mail']]
  let frame, previous, runningLight
  const byName = {}
  for(const [id,label,sub] of layout){
    const button=document.createElement('button')
    button.dataset.service=id
    button.setAttribute('aria-haspopup','dialog')
    button.innerHTML=icon(id)+'<span>'+label+'<small>'+sub+'</small></span>'
    button.onclick=()=>inspect(id)
    nodes.appendChild(button)
    byName[id]=button
  }

  // Route messages through service ownership boundaries. Inventory and
  // Payments exchange no direct requests. Orders coordinates both.
  function path(start,end){
    if(start===end||!start)return []
    const queue=[[start]]
    for(const route of queue){
      const last=route.at(-1)
      if(last===end)return route
      for(const pair of edges)if(pair.includes(last)){
        const next=pair[0]===last?pair[1]:pair[0]
        if(!route.includes(next))queue.push([...route,next])
      }
    }
    return []
  }
  function geometry(){
    const narrow=graph.clientWidth<590
    graph.classList.toggle('narrow',narrow)
    const positions={}
    for(const [id] of layout){
      const el=byName[id]
      const w=el.offsetWidth,h=el.offsetHeight
      positions[id]=narrow?[el.offsetTop+h/2,el.offsetLeft+w/2,h/2,w/2]:
        [el.offsetLeft+w/2,el.offsetTop+h/2,w/2,h/2]
    }
    const xy=(x,y)=>narrow?[y,x]:[x,y]
    paper.innerHTML=edges.map(([a,b],i)=>{
      const [x,y,w,h]=positions[a], [u,v,sw,sh]=positions[b]
      const direction=Math.sign(u-x)
      let start,end,mid='',turn=direction>0?0:180
      if(a==='order'&&b==='pay'){
        // Separate reservation and payment calls at the order boundary.
        start=xy(x+w,y+h*.44)
        end=xy(u-sw,v)
        const bend=(x+w+u-sw)/2
        const r=Math.min(12,(u-sw-bend)/2)
        mid='L'+xy(bend-r,y+h*.44)+'Q'+xy(bend,y+h*.44)+' '+xy(bend,y+h*.44+r)+
          'L'+xy(bend,v-r)+'Q'+xy(bend,v)+' '+xy(bend+r,v)
      }else if(b==='outbox'){
        start=xy(x,y+h);end=xy(u,v-sh);turn=90
      }else{
        start=xy(x+w*direction,y);end=xy(u-sw*direction,v)
      }
      const angle=narrow?90-turn:turn
      return '<g class="edge '+(i>4?'event':'')+'"><path class="wire" d="M'+start+mid+'L'+end+'"/>'+
        '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="2.5"/>'+
        '<path class="tip" transform="translate('+end+') rotate('+angle+')" d="M-7 -4L-2 0L-7 4"/></g>'
    }).join('')+'<circle id="packet" r="4" visibility="hidden"/>'
    light(false)
  }
  function light(animate){
    cancelAnimationFrame(runningLight)
    const packet=paper.querySelector('#packet')
    if(!packet)return
    packet.setAttribute('visibility','hidden')
    const start=previous?.node, end=frame?.node
    let route=path(start,end)
    if(frame?.op==='orders.confirm')route.push('outbox')
    if(frame?.op==='publisher.publish'||frame?.op==='publisher.ack_lost'||frame?.op==='publisher.retry')route=['outbox','bus']
    if(frame?.op==='publisher.offline')route=[]
    const parts=[]
    for(const el of Object.values(byName)){
      el.classList.toggle('active',el.dataset.service===(end||'store'))
      el.classList.toggle('attention',!!frame?.warning&&el.dataset.service===end)
      el.classList.toggle('queued',el.dataset.service==='outbox'&&!!frame?.queued)
    }
    for(const group of paper.querySelectorAll('.edge'))group.classList.remove('active')
    for(let j=1;j<route.length;j++){
      const i=edges.findIndex(pair=>pair.includes(route[j-1])&&pair.includes(route[j]))
      const group=paper.children[i]
      group.classList.add('active')
      const wire=group.querySelector('.wire')
      parts.push({wire,reverse:edges[i][1]!==route[j],length:wire.getTotalLength()})
    }
    if(!animate||!parts.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const began=performance.now()
    function travel(now){
      const t=Math.max(0,now-began)/Math.min(1450,660*parts.length)
      if(t>=1){packet.setAttribute('visibility','hidden');return}
      const index=Math.floor(t*parts.length)
      const part=parts[index], ratio=t*parts.length-index
      const point=part.wire.getPointAtLength(part.length*(part.reverse?1-ratio:ratio))
      packet.setAttribute('cx',point.x)
      packet.setAttribute('cy',point.y)
      packet.setAttribute('visibility','visible')
      runningLight=requestAnimationFrame(travel)
    }
    runningLight=requestAnimationFrame(travel)
  }
  const observer=new ResizeObserver(()=>{if(graph.clientWidth)geometry()})
  observer.observe(graph)
  geometry()
  return (now,before,animate)=>{frame=now;previous=before;light(animate)}
}
