// Declarative Lua graph, schema 1. No user-authored execution edges.
const input = (id, type, label=id, value) => ({id,type,label,value})
const def = (label, output, ports=[], extra={}) => ({label,output,ports,...extra})
const number = (id,label,value=0) => input(id,'NUMBER',label,value)
const string = (id,label,value='') => input(id,'STRING',label,value)
const bool = (id,label,value=false) => input(id,'BOOLEAN',label,value)
const script = (id,label=id) => input(id,'SCRIPT',label)
const binary = (label,op,out='NUMBER') => def(label,out,[number('a','A'),number('b','B')],{op,stable:true})
const call = (label,method,ports=[],output='SCRIPT',stable=false) => def(label,output,ports,{method,stable})

export const redstoneSides = [
  ['left','Links'], ['right','Rechts'], ['front','Vorne'],
  ['back','Hinten'], ['top','Oben'], ['bottom','Unten'],
]

function redstoneSide(value) {
  const key = typeof value==='string' ? value.trim().toLowerCase() : ''
  const match = redstoneSides.find(([side,label]) => side===key || label.toLowerCase()===key)
  if (match) return match[0]
  if (key==='vorn') return 'front'
  throw new Error('Unbekannte Redstone-Seite. Links, rechts, vorne, hinten, oben oder unten verwenden.')
}

// The original true and false port IDs are retained when the node expands.
const fourWayPorts = [
  script('yes','1 · B1 und nicht B2'), bool('condition','Boolean 1'),
  script('both','2 · B1 und B2'), bool('condition2','Boolean 2'),
  script('secondOnly','3 · Nicht B1 und B2'), script('no','4 · Weder B1 noch B2'),
]

export const catalog = Object.freeze({
  RESULT:def('Programm','PROGRAM',[script('body','Skript')]),
  SEQUENCE:def('Sequenz','SCRIPT',[],{variadic:true}),
  IF:def('Bedingung','SCRIPT',[script('yes','Wenn wahr'),bool('condition','Bedingung'),script('no','Wenn falsch')]),
  WHILE:def('While','SCRIPT',[bool('condition','Bedingung'),script('body','Skript')]),
  REPEAT:def('Wiederholung','SCRIPT',[input('count','COUNT','Anzahl',1),script('body','Skript')]),
  INT:def('Ganzzahl','INT',[],{literal:true,value:0,stable:true}),
  COUNT:def('Anzahl','COUNT',[],{literal:true,value:0,stable:true}),
  NUMBER:def('Dezimalzahl','NUMBER',[],{literal:true,value:0,stable:true}),
  STRING:def('Text','STRING',[],{literal:true,value:'',stable:true}),
  SIDE:def('Seite','STRING',[],{literal:true,value:'left',stable:true}),
  BOOLEAN:def('Boolean','BOOLEAN',[],{literal:true,value:false,stable:true}),
  POSITION:def('Position (hB)','POSITION',[input('x','INT','X',0),input('y','INT','Y',0),input('z','INT','Z',0)],{stable:true}),
  ARG_NUMBER:def('Programmargument (Zahl)','NUMBER',[input('index','COUNT','Index',1)],{stable:true}),
  ADD:binary('Addition','+'), SUBTRACT:binary('Subtraktion','-'), MULTIPLY:binary('Multiplikation','*'), DIVIDE:binary('Division','/'),
  LESS:binary('Kleiner als','<','BOOLEAN'), GREATER:binary('Größer als','>','BOOLEAN'), EQUAL:binary('Gleich','==','BOOLEAN'),
  AND:def('UND','BOOLEAN',[bool('a','A'),bool('b','B')],{op:'and',stable:true}),
  OR:def('ODER','BOOLEAN',[bool('a','A'),bool('b','B')],{op:'or',stable:true}),
  NOT:def('NICHT','BOOLEAN',[bool('value','Wert')],{stable:true}),
  SQRT:call('Wurzel','math.sqrt',[number('value','Wert')],'NUMBER',true),
  PRINT:call('print','print',[input('value','VALUE','Wert','Hallo')]),
  WRITE:call('write','write',[input('value','STRING','Text','')]),
  SLEEP:call('sleep','sleep',[number('seconds','Sekunden',0.5)]),
  REDSTONE_IN:call('Redstone Eingang','redstone.getInput',[string('side','Seite','left')],'BOOLEAN'),
  REDSTONE_ANALOG_IN:call('Redstone Analog-Eingang','redstone.getAnalogInput',[string('side','Seite','left')],'NUMBER'),
  REDSTONE_OUT:call('Redstone Ausgang','redstone.setOutput',[string('side','Seite','right'),bool('value','Signal')]),
  REDSTONE_ANALOG_OUT:call('Redstone Analog-Ausgang','redstone.setAnalogOutput',[string('side','Seite','right'),input('value','INT','Signal',0)]),
  TERM_CLEAR:call('Terminal leeren','term.clear'),
  TERM_CURSOR:call('Cursor positionieren','term.setCursorPos',[input('x','INT','X',1),input('y','INT','Y',1)]),
  TURTLE_FORWARD:call('Turtle vorwärts','turtle.forward'),
  TURTLE_BACK:call('Turtle rückwärts','turtle.back'),
  TURTLE_UP:call('Turtle hoch','turtle.up'),
  TURTLE_DOWN:call('Turtle herunter','turtle.down'),
  TURTLE_LEFT:call('Turtle links drehen','turtle.turnLeft'),
  TURTLE_RIGHT:call('Turtle rechts drehen','turtle.turnRight'),
  TURTLE_DIG:call('Turtle abbauen','turtle.dig'),
  TURTLE_PLACE:call('Turtle platzieren','turtle.place'),
  TURTLE_SELECT:call('Turtle Slot wählen','turtle.select',[input('slot','INT','Slot',1)]),
  TURTLE_DETECT:call('Turtle Block erkennen','turtle.detect',[],'BOOLEAN'),
  OS_ID:call('Computer-ID','os.getComputerID',[],'NUMBER'),
  OS_CLOCK:call('Computerlaufzeit','os.clock',[],'NUMBER'),
})
export const compatible=(from,to)=>from===to || (to==='VALUE' && ['NUMBER','INT','COUNT','STRING','BOOLEAN','POSITION'].includes(from)) || (to==='NUMBER' && ['INT','COUNT'].includes(from)) || (to==='INT' && from==='COUNT')
export const portsFor=node=>{
  const d=catalog[node.kind]
  if(!d)throw new Error('Unbekannter Knoten: '+node.kind)
  if(node.kind==='IF' && node.params?.twoConditions===true)return fourWayPorts
  if(d.variadic){
    if(!Array.isArray(node.slots)||node.slots.length<1||node.slots.length>64||new Set(node.slots).size!==node.slots.length||node.slots.some(s=>typeof s!=='string'||!s.match(/^[a-zA-Z0-9_-]{1,64}$/)))throw new Error('Ungültige Sequenz')
    return node.slots.map((id,i)=>script(id,'Aktion '+(i+1)))
  }
  return d.ports
}
const fail=message=>{throw new Error(message)}
const literalValue = node => node.kind==='SIDE' ? redstoneSide(node.params.value) : node.params.value
export function validateGraph(g,{draft=false}={}){
  if(g?.format!=='graphstudio.declarative-lua'||g.schema!==1||typeof g.id!=='string'||!g.id||typeof g.name!=='string'||g.name.length>120||!Array.isArray(g.nodes)||g.nodes.length>1024||!Array.isArray(g.edges)||g.edges.length>4096)fail('Ungültiger Skriptgraph')
  const nodes=new Map()
  for(const n of g.nodes){
    if(typeof n.id!=='string'||!n.id||nodes.has(n.id)||!Object.hasOwn(catalog,n.kind)||!Number.isFinite(n.x)||!Number.isFinite(n.y)||!n.params||typeof n.params!=='object'||Array.isArray(n.params))fail('Ungültiger Knoten')
    portsFor(n);nodes.set(n.id,n)
  }
  if(g.nodes.filter(n=>n.kind==='RESULT').length!==1)fail('Genau ein Programm-Ergebnis erforderlich')
  const byTarget=new Map(), incoming=new Map()
  for(const e of g.edges){
    const from=nodes.get(e.from),to=nodes.get(e.to),p=to&&portsFor(to).find(p=>p.id===e.port)
    if(!from||!p||!compatible(catalog[from.kind].output,p.type))fail('Inkompatible Verbindung')
    const key=e.to+':'+e.port
    if(byTarget.has(key))fail('Nur eine Quelle je Eingang')
    byTarget.set(key,e.from)
    if(!incoming.has(e.to))incoming.set(e.to,[])
    incoming.get(e.to).push(e.from)
  }
  const done=new Set(),active=new Set()
  const visit=id=>{if(active.has(id))fail('Zyklus im Graph; Schleifenknoten verwenden');if(done.has(id))return;active.add(id);for(const dep of incoming.get(id)||[])visit(dep);active.delete(id);done.add(id)}
  for(const id of nodes.keys())visit(id)
  if(!draft)for(const n of g.nodes){const d=catalog[n.kind];if(d.literal)literal(literalValue(n),d.output)}
  return {nodes,byTarget,root:g.nodes.find(n=>n.kind==='RESULT')}
}
function quote(s){
  if(typeof s!=='string')fail('Text erwartet')
  return '"'+s.replace(/["\\\x00-\x1f\x7f]/g,c=>c==='"'?'\\"':c==='\\'?'\\\\':'\\'+String(c.charCodeAt(0)).padStart(3,'0'))+'"'
}
function literal(v,type){
  if(type==='VALUE')type=typeof v==='string'?'STRING':typeof v==='boolean'?'BOOLEAN':'NUMBER'
  if(type==='STRING')return quote(v)
  if(type==='BOOLEAN'){if(typeof v!=='boolean')fail('Boolean erwartet');return String(v)}
  if(!['NUMBER','INT','COUNT'].includes(type)||typeof v!=='number'||!Number.isFinite(v))fail('Endliche Zahl erwartet')
  if(type==='INT'||type==='COUNT'){if(!Number.isInteger(v)||v < (type==='COUNT'?0:-2147483648)||v>2147483647)fail('Ganzzahl außerhalb des Wertebereichs')}
  return Object.is(v,-0)?'-0.0':String(v)
}
export function compile(g){
  const {nodes,byTarget,root}=validateGraph(g)
  const lines=[],stableMemo=new Map(),uses=new Map()
  for(const e of g.edges)uses.set(e.from,(uses.get(e.from)||0)+1)
  let serial=0,budget=0
  const charge=()=>{if(++budget>20000)fail('Kompilierungsbudget überschritten')}
  const source=(n,id)=>byTarget.get(n.id+':'+id)
  const emit=(ctx,text)=>lines.push('    '.repeat(ctx.depth)+text)
  const child=ctx=>({depth:ctx.depth+1,cache:new Map(ctx.cache)})
  const isStable=id=>{
    if(stableMemo.has(id))return stableMemo.get(id)
    const n=nodes.get(id),d=catalog[n.kind]
    const ok=!!d.stable&&portsFor(n).every(p=>!source(n,p.id)||isStable(source(n,p.id)))
    stableMemo.set(id,ok);return ok
  }
  const expression=(id,ctx,inline=false)=>{
    charge()
    if(!inline&&ctx.cache.has(id))return ctx.cache.get(id)
    const n=nodes.get(id),d=catalog[n.kind]
    if(!d||!compatible(d.output,'VALUE'))fail('Wert erwartet')
    if(d.literal)return literal(literalValue(n),d.output)
    const val=(p,forceInline=false)=>arg(n,p,ctx,inline||forceInline)
    const values=()=>portsFor(n).map(p=>val(p.id))
    let code
    if(d.op){
      // Never pull an RHS out of Lua's short-circuit evaluation.
      const a=val('a'),b=val('b',d.op==='and'||d.op==='or')
      code='('+a+' '+d.op+' '+b+')'
    }else if(n.kind==='NOT')code='(not '+val('value')+')'
    else if(n.kind==='ARG_NUMBER')code='tonumber(arg['+val('index')+'])'
    else if(n.kind==='POSITION')code='({x='+val('x')+', y='+val('y')+', z='+val('z')+'})'
    else if(d.method)code=d.method+'('+values().join(', ')+')'
    else fail('Nicht unterstützter Ausdruck')
    // Lazy placement at first use in this lexical block. Never cache mutable
    // external reads, allocate-and-share objects, or move across branches.
    if(!inline&&d.output!=='POSITION'&&isStable(id)&&(uses.get(id)||0)>1){
      const name='_gs'+(++serial);emit(ctx,'local '+name+' = '+code);ctx.cache.set(id,name);return name
    }
    return code
  }
  const arg=(n,id,ctx,inline=false)=>{
    const p=portsFor(n).find(p=>p.id===id)
    const s=source(n,id)
    const fallback=Object.hasOwn(n.params,id)?n.params[id]:p.value
    // Both text producers (Text and Seite) are literals. Normalize only
    // Redstone arguments, so ordinary text can still contain German words.
    if(id==='side' && catalog[n.kind].method?.startsWith('redstone.')) {
      return quote(redstoneSide(s ? literalValue(nodes.get(s)) : fallback))
    }
    return s?expression(s,ctx,inline):literal(fallback,p.type)
  }
  const runInput=(n,id,ctx,optional=false)=>{
    const s=source(n,id)
    if(!s){if(optional)return;fail('Skriptanschluss fehlt: '+catalog[n.kind].label+' / '+id)}
    run(s,ctx)
  }
  const runFourWay=(node,ctx)=>{
    if(!['yes','both','secondOnly','no'].some(id=>source(node,id))) {
      fail('Skriptanschluss fehlt: Mindestens einen der vier Zweige verbinden.')
    }
    // Evaluate each Boolean once, in input order. Actions stay in their branch.
    const bind=port=>{
      const value=arg(node,port,ctx)
      const name='_gs'+(++serial)
      emit(ctx,'local '+name+' = '+value)
      return name
    }
    const first=bind('condition')
    const second=bind('condition2')
    const bySecond=(parent,whenTrue,whenFalse)=>{
      emit(parent,'if '+second+' then')
      runInput(node,whenTrue,child(parent),true)
      emit(parent,'else')
      runInput(node,whenFalse,child(parent),true)
      emit(parent,'end')
    }
    emit(ctx,'if '+first+' then')
    bySecond(child(ctx),'both','yes')
    emit(ctx,'else')
    bySecond(child(ctx),'secondOnly','no')
    emit(ctx,'end')
  }
  const run=(id,ctx)=>{
    charge()
    const n=nodes.get(id),d=catalog[n.kind]
    if(d.output!=='SCRIPT')fail('Skript erwartet')
    switch(n.kind){
      case 'SEQUENCE':for(const p of portsFor(n))runInput(n,p.id,ctx);break
      case 'IF':{
        if(n.params.twoConditions===true){runFourWay(n,ctx);break}
        emit(ctx,'if '+arg(n,'condition',ctx)+' then')
        runInput(n,'yes',child(ctx))
        if(source(n,'no')){emit(ctx,'else');runInput(n,'no',child(ctx))}
        emit(ctx,'end');break
      }
      case 'WHILE':{
        emit(ctx,'while '+arg(n,'condition',ctx,true)+' do')
        runInput(n,'body',child(ctx));emit(ctx,'end');break
      }
      case 'REPEAT':{
        emit(ctx,'for _gsi'+(++serial)+' = 1, '+arg(n,'count',ctx)+' do')
        runInput(n,'body',child(ctx));emit(ctx,'end');break
      }
      default:if(!d.method)fail('Unbekannte Aktion');emit(ctx,d.method+'('+portsFor(n).map(p=>arg(n,p.id,ctx)).join(', ')+')')
    }
  }
  runInput(root,'body',{depth:0,cache:new Map()})
  return lines.join('\n')+'\n'
}
export function newNode(kind,x=0,y=0,id=crypto.randomUUID()){
  const d=catalog[kind];if(!d)fail('Unbekannter Knotentyp')
  return {id,kind,x,y,params:d.literal?{value:d.value}:{},...(d.variadic?{slots:['a','b']}: {})}
}
export function newGraph(){
  const p=newNode('PRINT',40,100), r=newNode('RESULT',400,100)
  return {format:'graphstudio.declarative-lua',schema:1,id:crypto.randomUUID(),name:'Neues Skript',nodes:[p,r],edges:[{from:p.id,to:r.id,port:'body'}]}
}
export function connect(g,from,to,port){
  const next={...g,edges:[...g.edges.filter(e=>e.to!==to||e.port!==port),{from,to,port}]}
  validateGraph(next,{draft:true});return next
}
export function mergeVersions(a=[],b=[]){
  const map=new Map()
  for(const entry of [...a,...b]){
    if(!Number.isSafeInteger(entry.version)||entry.version<1)fail('Ungültige Graphversion')
    validateGraph(entry.graph,{draft:true})
    const key=entry.graph.id+'@'+entry.version
    if(map.has(key)&&JSON.stringify(map.get(key))!==JSON.stringify(entry))fail('Versionskonflikt: '+key)
    map.set(key,entry)
  }
  if(map.size>500)fail('Höchstens 500 Skriptversionen')
  return [...map.values()]
}
