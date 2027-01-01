import {checkCallable,genericCall} from './cc-catalog.js'
import {aeroDefinitions,aeroCall,aeroProjection,aeroHandler,aeroEventValue} from './aeroworks-catalog.mjs'

// Declarative Lua graph, schema 1.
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
  NIL:def('Kein Wert (nil)','NIL',[],{literal:true,value:null,stable:true}),
  STRING:def('Text','STRING',[],{literal:true,value:'',stable:true}),
  SIDE:def('Seite','STRING',[],{literal:true,value:'left',stable:true}),
  BOOLEAN:def('Boolean','BOOLEAN',[],{literal:true,value:false,stable:true}),
  POSITION:def('Position (hB)','POSITION',[input('x','INT','X',0),input('y','INT','Y',0),input('z','INT','Z',0)],{stable:true}),
  AS_NUMBER:def('Als Zahl lesen','NUMBER',[input('value','ANY','Wert')]),
  ARG_NUMBER:def('Programmargument (Zahl)','NUMBER',[input('index','COUNT','Index',1)],{stable:true}),
  ADD:binary('Addition','+'), SUBTRACT:binary('Subtraktion','-'), MULTIPLY:binary('Multiplikation','*'), DIVIDE:binary('Division','/'),
  LESS:binary('Kleiner als','<','BOOLEAN'), GREATER:binary('Größer als','>','BOOLEAN'), EQUAL:binary('Gleich','==','BOOLEAN'),
  AND:def('UND','BOOLEAN',[bool('a','A'),bool('b','B')],{op:'and',stable:true}),
  OR:def('ODER','BOOLEAN',[bool('a','A'),bool('b','B')],{op:'or',stable:true}),
  NOT:def('NICHT','BOOLEAN',[bool('value','Wert')],{stable:true}),
  SQRT:call('Wurzel','math.sqrt',[number('value','Wert')],'NUMBER',true),
  ERROR:call('Fehler · Lua','error',[string('message','Fehlermeldung','Ungültiges Argument')]),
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
  ADDON_CALL:def('CC-Erweiterung aufrufen','SCRIPT'),
  ...aeroDefinitions,
  OS_CLOCK:call('Computerlaufzeit','os.clock',[],'NUMBER'),
})
export function compatible(from,to,sourceKind) {
  if(!from || !to)return false
  if(to.startsWith('RESULT_OF:'))return sourceKind===to.slice('RESULT_OF:'.length)
  if(from==='SCRIPT'||to==='SCRIPT'||from==='PROGRAM'||to==='PROGRAM')return from===to
  if(from.includes('|'))return from.split('|').filter(type=>type!=='NIL' || to.includes('NIL')).every(type=>compatible(type,to,sourceKind))
  if(to.includes('|'))return to.split('|').some(type=>compatible(from,type,sourceKind))
  return to==='ANY'||from==='ANY'||from===to||to==='VALUE'&&['NUMBER','INT','COUNT','STRING','BOOLEAN','POSITION','HANDLE','TABLE','NIL'].includes(from)||to==='NUMBER'&&['INT','COUNT'].includes(from)||to==='INT'&&from==='COUNT'
}
export function definitionFor(node) {
  if(node.kind!=='ADDON_CALL')return catalog[node.kind]
  const call=checkCallable(node.params?.receiver ? node.params : genericCall)
  const socket=arg=>input(arg.id,arg.type,arg.name,arg.value)
  return def((call.api ? call.api+'.' : '')+call.method,call.output,
    [...(['peripheral','nickname'].includes(call.receiver)?[string('address',call.receiver==='nickname'?'Spitzname':'Peripheral-Adresse','')]:[]),
     ...call.arguments.map((arg,index)=>socket({...arg,id:'arg_'+index}))])
}
export const portsFor=node=>{
  const d=definitionFor(node)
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
  if(g?.format!=='graphstudio.declarative-lua'||![1,2].includes(g.schema)||typeof g.id!=='string'||!g.id||typeof g.name!=='string'||g.name.length>120||!Array.isArray(g.nodes)||g.nodes.length>1024||!Array.isArray(g.edges)||g.edges.length>4096)fail('Ungültiger Skriptgraph')
  const nodes=new Map()
  for(const n of g.nodes){
    if(typeof n.id!=='string'||!n.id||nodes.has(n.id)||!Object.hasOwn(catalog,n.kind)||!Number.isFinite(n.x)||!Number.isFinite(n.y)||!n.params||typeof n.params!=='object'||Array.isArray(n.params))fail('Ungültiger Knoten')
    portsFor(n);nodes.set(n.id,n)
  }
  if(g.nodes.filter(n=>n.kind==='RESULT').length!==1)fail('Genau ein Programm-Ergebnis erforderlich')
  const byTarget=new Map(), incoming=new Map()
  for(const e of g.edges){
    const from=nodes.get(e.from),to=nodes.get(e.to),p=to&&portsFor(to).find(p=>p.id===e.port)
    if(!from||!p||!compatible(definitionFor(from).output,p.type,from.kind))fail('Inkompatible Verbindung')
    const key=e.to+':'+e.port
    if(byTarget.has(key))fail('Nur eine Quelle je Eingang')
    byTarget.set(key,e.from)
    if(!incoming.has(e.to))incoming.set(e.to,[])
    incoming.get(e.to).push(e.from)
  }
  const done=new Set(),active=new Set()
  const visit=id=>{if(active.has(id))fail('Zyklus im Graph; Schleifenknoten verwenden');if(done.has(id))return;active.add(id);for(const dep of incoming.get(id)||[])visit(dep);active.delete(id);done.add(id)}
  for(const id of nodes.keys())visit(id)
  if(!draft)for(const n of g.nodes){const d=definitionFor(n);if(d.literal)literal(literalValue(n),d.output)}
  return {nodes,byTarget,root:g.nodes.find(n=>n.kind==='RESULT')}
}
export function quote(s){
  if(typeof s!=='string')fail('Text erwartet')
  return '"'+s.replace(/["\\\x00-\x1f\x7f]/g,c=>c==='"'?'\\"':c==='\\'?'\\\\':'\\'+String(c.charCodeAt(0)).padStart(3,'0'))+'"'
}
function literal(v,type){
  if(v==null && (type==='ANY'||type.split('|').includes('NIL')))return 'nil'
  if(type.includes('|')){
    const candidate=typeof v==='string'?'STRING':typeof v==='boolean'?'BOOLEAN':Array.isArray(v)||v&&typeof v==='object'?'TABLE':Number.isInteger(v)?'INT':'NUMBER'
    if(!compatible(candidate,type))fail('Lua-Wert für '+type+' erwartet')
    return literal(v,candidate)
  }
  if(type==='TABLE'||(type==='ANY' && typeof v==='object' && v!==null)){
    if(Array.isArray(v))return '{'+v.map(item=>literal(item,'ANY')).join(', ')+'}'
    if(v && typeof v==='object')return '{'+Object.entries(v).map(([key,item])=>'['+quote(key)+']='+literal(item,'ANY')).join(', ')+'}'
    fail('Lua-Tabelle erwartet')
  }
  if(type==='ANY' && v==null || type==='NIL')return 'nil'
  if(type==='ANY')type='VALUE'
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
  const child=ctx=>({...ctx,depth:ctx.depth+1,cache:new Map(ctx.cache),results:new Map(ctx.results)})
  const isStable=id=>{
    if(stableMemo.has(id))return stableMemo.get(id)
    const n=nodes.get(id),d=definitionFor(n)
    const ok=!!d.stable&&portsFor(n).every(p=>!source(n,p.id)||isStable(source(n,p.id)))
    stableMemo.set(id,ok);return ok
  }
  const expression=(id,ctx,inline=false)=>{
    charge()
    if(!inline&&ctx.cache.has(id))return ctx.cache.get(id)
    const n=nodes.get(id),d=definitionFor(n)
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
    else if(n.kind==='ADDON_CALL')code=addon(n,ctx,inline)
    else if(aeroCall(n.kind))code='('+apiCall(n,ctx,inline)+')'
    else if(aeroProjection(n.kind)){
      const projection=aeroProjection(n.kind)
      const binding=ctx.results.get(source(n,'call'))
      if(!binding)fail('Den Aufruf vor seiner Rückgabe in der Sequenz ausführen: '+d.label)
      code=binding[projection.index]
    }
    else if(n.kind==='AS_NUMBER')code='assert(tonumber('+val('value')+'), "Numerischer Pulteingang erwartet")'
    else if(n.kind==='TABLE_GET')code='('+val('table')+')['+val('key')+']'
    else if(n.kind==='AERO_FIRST_DESK')code='(function(desks) local key = nil; for id in pairs(desks) do if key == nil or id < key then key = id end end; return assert(desks[key], "No CC-Aeroworks desk found") end)('+val('desks')+')'
    else if(n.kind===aeroEventValue){
      if(!ctx.handler)fail('Display-Ereignis nur im gebundenen Handler verfügbar')
      code='_gs_event'
    }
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
    if(id==='side' && catalog[n.kind]?.method?.startsWith('redstone.')) {
      return quote(redstoneSide(s ? literalValue(nodes.get(s)) : fallback))
    }
    return s?expression(s,ctx,inline):literal(fallback,p.type)
  }
  const addon=(node,ctx,inline=false)=>{
    const call=checkCallable(node.params)
    const arguments_=portsFor(node).filter(port=>port.id!=='address').map(port=>arg(node,port.id,ctx,inline))
    const method=quote(call.method)
    if(call.receiver==='global')return call.api+'['+method+']('+arguments_.join(', ')+')'
    if(call.receiver==='module')return 'require('+quote(call.api)+')['+method+']('+arguments_.join(', ')+')'
    const address=arg(node,'address',ctx,inline)
    const target=call.receiver==='nickname' ? 'require("ccvisual.peripherals").resolveNickname('+address+')' : address
    return 'peripheral.call('+[target,method,...arguments_].join(', ')+')'
  }
  const apiCall=(node,ctx,inline=false)=>{
    const call=aeroCall(node.kind)
    if(call.receiver==='event')return 'select(2, os.pullEvent('+quote(call.method)+'))'
    const arguments_=call.arguments.map((parameter,index)=>{
      const port='arg_'+index
      return parameter.optional && !source(node,port) && node.params[port]==null ? null : arg(node,port,ctx,inline)
    })
    while(arguments_.length && arguments_.at(-1)===null)arguments_.pop()
    const values=arguments_.map(value=>value??'nil').join(', ')
    const method=quote(call.method)
    if(call.receiver==='peripheral')return 'peripheral.call('+[arg(node,'address',ctx,inline),method,...arguments_.map(value=>value??'nil')].join(', ')+')'
    if(call.receiver==='handle')return '(assert('+arg(node,'handle',ctx,inline)+', "CC-Aeroworks handle missing"))['+method+']('+values+')'
    if(call.global && node.params.global===true)return '_G['+quote(call.global)+']['+method+']('+values+')'
    if(call.receiver==='global')return '_G['+quote(call.api)+']['+method+']('+values+')'
    return 'require('+quote(call.api)+')['+method+']('+values+')'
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
    const n=nodes.get(id),d=definitionFor(n)
    if(d.output!=='SCRIPT')fail('Skript erwartet')
    const api=aeroCall(n.kind)
    if(api){
      const code=apiCall(n,ctx)
      const names=api.returns.map(()=> '_gs'+(++serial))
      if(names.length){
        emit(ctx,'local '+names.join(', ')+' = '+code)
        ctx.results.set(id,names)
      }else emit(ctx,'do '+code+' end')
      return
    }
    switch(n.kind){
      case aeroHandler:{
        if(n.id!==source(root,'body'))fail('Display-Handler direkt mit dem Programm verbinden')
        const callbacks=portsFor(n).filter(port=>source(n,port.id))
        if(!callbacks.length)fail('Mindestens einen Display-Callback verbinden')
        emit(ctx,'return {')
        for(const port of callbacks){
          const scope={...child(ctx),handler:true}
          emit(scope,port.id+' = function(_gs_event)')
          runInput(n,port.id,child(scope))
          emit(scope,'end,')
        }
        emit(ctx,'}')
        break
      }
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
      case 'ADDON_CALL':emit(ctx,addon(n,ctx));break
      default:if(!d.method)fail('Unbekannte Aktion');emit(ctx,d.method+'('+portsFor(n).map(p=>arg(n,p.id,ctx)).join(', ')+')')
    }
  }
  runInput(root,'body',{depth:0,cache:new Map(),results:new Map()})
  return lines.join('\n')+'\n'
}
export function newNode(kind,x=0,y=0,id=crypto.randomUUID()){
  const d=catalog[kind];if(!d)fail('Unbekannter Knotentyp')
  return {id,kind,x,y,params:d.literal?{value:d.value}:kind==='ADDON_CALL'?structuredClone(genericCall):{},...(d.variadic?{slots:['a','b']}: {})}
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
