import {moduleCatalog,moduleItems,catalog,sides,axis,opposite,add,sub,times,orient,portType} from './catalog.js'
import {outputDefinition} from './workbench.js'
import {assemble,planBranches} from './assembly.js'
import {operation,inputs as portInputs,output,inputType,directSide,inputSide,sideOutputs,upstream,sourceOfSide,newId,validJoinCount,errorSeverities} from './block-graph.js'
import drill from './drill.json' with {type:'json'}

export const emptyProject=()=>({schema:1,name:'Neues Fahrzeug',params:{},nodes:[],links:[],ports:{},functions:{}})
const own=(o,k)=>Object.hasOwn(o,k)
const zero=[0,0,0]
const fail=message=>{throw new Error(message)}
const validName=s=>typeof s==='string' && /^[\p{L}_][\p{L}\d_-]{0,62}$/u.test(s) && !['__proto__','constructor','prototype'].includes(s)

// Deliberately small expression language. No JavaScript or property access in imported projects.
export function value(raw,env={}) {
  if(typeof raw!=='string') return raw
  if(!raw.startsWith('=')) return raw
  const rest=raw.slice(1).replaceAll(/\s/g,'')
  const t=rest.match(/[\p{L}_][\p{L}\d_]*|\d+|==|!=|<=|>=|&&|\|\||[()!%+*\/<>-]/gu)||[]
  if(!rest || t.join('')!==rest || t.length>128)fail('Ungültiger Ausdruck '+raw)
  let i=0
  const prec={'||':1,'&&':2,'==':3,'!=':3,'<':4,'>':4,'>=':4,'<=':4,'+':5,'-':5,'*':6,'/':6,'%':6}
  const parse=(min=1)=>{
    const a=t[i++]
    let x
    if(a==='('){x=parse();if(t[i++]!==')')fail('Klammer fehlt')}
    else if(a==='!')x=!parse(7)
    else if(a==='-')x=-parse(7)
    else if(a==='true'||a==='false')x=a==='true'
    else if(/^\d+$/.test(a))x=Number(a)
    else if(own(env,a))x=env[a]
    else fail('Unbekannter Parameter '+a)
    while(prec[t[i]]>=min){
      const op=t[i++],y=parse(prec[op]+1)
      switch(op){
        case '||':x=x||y;break
        case '&&':x=x&&y;break
        case '==':x=x===y;break
        case '!=':x=x!==y;break
        case '<':x=x<y;break
        case '>':x=x>y;break
        case '<=':x=x<=y;break
        case '>=':x=x>=y;break
        case '+':x=Number(x)+Number(y);break
        case '-':x=x-y;break
        case '*':x=x*y;break
        case '/':x=Math.trunc(x/y);break
        case '%':x=x%y
      }
    }
    if(typeof x==='number'&&!Number.isSafeInteger(x))fail('Zahl außerhalb des Bereichs')
    return x
  }
  const answer=parse()
  if(i!==t.length)fail('Fehler in '+raw)
  return answer
}
function integer(raw,env) {
  const x=Number(value(raw,env))
  if(!Number.isSafeInteger(x)||Math.abs(x)>100000)fail('Ungültige Ganzzahl '+raw)
  return x
}
const coords=(arr,env)=>{
  if(!Array.isArray(arr)||arr.length!==3)fail('Position benötigt drei Achsen')
  return arr.map(v=>integer(v,env))
}
const evaluateMap=(map,env)=>Object.fromEntries(Object.entries(map||{}).map(([k,v])=>[k,value(v,env)]))
function parameters(def,inputs,outer){
  const env={}
  for(const [name,base] of Object.entries(def.params||{})){
    if(!validName(name)||name.includes('-')||['true','false','i'].includes(name))fail('Ungültiger Parameter '+name)
    const v=own(inputs,name)?value(inputs[name],outer):base
    if(typeof v!==typeof base || !['boolean','string','number'].includes(typeof v))fail('Typ von '+name+' prüfen')
    env[name]=v
  }
  for(const k of Object.keys(inputs))if(!own(env,k))fail('Unbekanntes Argument '+k)
  return env
}
export function portsOf(node,project){
  if(operation(node))return node.kind==='BLOCK_SIDE'?['side']:[]
  return node?.call?Object.keys(project.functions[node.call]?.ports||{}):Object.keys(sides)
}
const record=v=>v!=null&&typeof v==='object'&&!Array.isArray(v)
const scalar=v=>['boolean','string','number'].includes(typeof v)
const trackItems=['tracks:small_track_drive_wheel','tracks:small_suspension_track']
const computerItems=['computercraft:computer_advanced','computercraft:computer_normal']

// Only allow portable settings. NBT from a project is never a general block entity editor.
function checkEquipment(n){
  const desk=n.block==='aeroworks:control_desk',track=n.block==='tracks:track_mount'
  if(n.computer&&(!desk||!computerItems.includes(n.computer))||
     n.track&&(!track||!trackItems.includes(n.track))||
     n.requires&&(!Array.isArray(n.requires)||!n.requires.every(k=>typeof k==='string')))
    fail('Ungültiger Einbau '+n.id)
  if(!n.data)return
  const allowed=catalog[n.block]?.sample?.data
  if(!record(n.data)||!allowed||allowed.id!==n.data.id)fail('Blockdaten passen nicht zu '+n.id)
  for(const [key,v] of Object.entries(n.data)){
    if(!own(allowed,key))fail('Nicht unterstützte Blockdaten '+key)
    if(key==='Modules'){
      if(!Array.isArray(v)||v.length>16)fail('Ungültige Modulliste')
      const used=new Set()
      for(const m of v){
        if(!record(m)||!own(moduleItems,m.Type)||!moduleCatalog[m.Type].sockets.includes(m.Socket)||used.has(m.Socket))
          fail('Ungültiges Pultmodul')
        used.add(m.Socket)
        const original=drill.flatMap(b=>b.data?.Modules||[]).find(x=>x.Type===m.Type)
        if(Object.keys(m).some(k=>!['Type','Socket','Values','Config'].includes(k))||
           m.Values&&Object.keys(m.Values).length||
           m.Config&&Object.keys(m.Config).length&&JSON.stringify(m.Config)!==JSON.stringify(original?.Config))
          fail('Unbekannte Modulkonfiguration')
      }
    }else if(key==='HeldTrackItem'){
      if(!trackItems.includes(v?.id)||v.count!==1||Object.keys(v).length!==2)fail('Ungültiger Ketteneinbau')
    }else if(key==='Controller')coords(v,{})
    else if(typeof v!==typeof allowed[key]||!scalar(v))fail('Ungültige Blockdaten '+key)
  }
}
export function checkProject(p){
  if(p?.schema!==1||!record(p.functions)||typeof p.name!=='string')fail('Unbekanntes Sublevel-Format')
  if(p.programs&&(!record(p.programs)||Object.values(p.programs).some(g=>typeof g?.name!=='string'||!g.document?.graph)))fail('Ungültige Programmreferenz')
  if(Object.keys(p.functions).length>256)fail('Zu viele Funktionen')
  for(const [name,d] of [['root',p],...Object.entries(p.functions)]){
    if(!validName(name)||!Array.isArray(d?.nodes)||d.nodes.length>1024||!Array.isArray(d.links)||!record(d.ports)||!record(d.params)||!Object.values(d.params).every(scalar))fail('Ungültige Baugruppe '+name)
    if(!Object.values(d.ports).every(v=>validName(v?.id)&&validName(v?.port))||
       !d.links.every(l=>[l?.from,l?.to,l?.a,l?.b].every(validName)&&['shaft','fluid','device'].includes(l.kind)&&(!l.name||typeof l.name==='string')))
      fail('Ungültige Verbindung in '+name)
    const ids=new Set()
    for(const n of d.nodes){
      if(operation(n)){
        if(!validName(n.id)||ids.has(n.id)||!record(n.inputs)||n.block||n.call||n.join||
           n.label!=null&&typeof n.label!=='string'||n.xy&&![n.xy.x,n.xy.y].every(Number.isFinite)||
           n.blockCount!==undefined&&(n.kind!=='BLOCK_JOIN'||!validJoinCount(n.blockCount))||
           !Object.entries(n.inputs).every(([k,v])=>own(portInputs(n),k)&&validName(v))||
           n.inputSides!=null&&(!record(n.inputSides)||!Object.entries(n.inputSides).every(([key,v])=>
             inputType(n,key)==='Seite'&&n.inputs[key]&&validName(v)))||
           n.kind==='ERROR'&&(typeof n.message!=='string'||n.severity!==undefined&&
             (typeof n.severity!=='string'||!own(errorSeverities,n.severity)))||
           ['ERROR','BLOCK_IF'].includes(n.kind)&&!['boolean','string'].includes(typeof n.when)||
           n.kind==='BLOCK_SIDE'&&(typeof n.side!=='string'||n.member&&!validName(n.member)||
             n.index!=null&&(!Number.isSafeInteger(n.index)||n.index<0))||
           n.countSource!=null&&(n.kind!=='BLOCK_ROW'||typeof n.countSource!=='string'||!n.countSource||n.inputs.count)||
           n.conditionSource!=null&&(!['ERROR','BLOCK_IF'].includes(n.kind)||typeof n.conditionSource!=='string'||!n.conditionSource)||
           n.allowZero!=null&&(n.kind!=='BLOCK_ROW'||typeof n.allowZero!=='boolean')||
           n.placement&&(!own(sides,n.placement.east)||!own(sides,n.placement.up)||axis(n.placement.east)===axis(n.placement.up)||
             !Array.isArray(n.placement.offset)||n.placement.offset.length!==3||!n.placement.offset.every(Number.isSafeInteger))||
           ['BLOCK_ROW','COUNT'].includes(n.kind)&&!scalar(n.count))fail('Ungültiger Blockoperator '+n.id)
        ids.add(n.id)
        continue
      }
      if(n?.kind&&n.kind!=='BLOCK')fail('Unbekannter Knotentyp')
      if(!validName(n?.id)||ids.has(n.id)||!Array.isArray(n.at)||n.at.length!==3||
        (n.call?!validName(n.call)||n.block||n.state||n.data||n.computer:!catalog[n.block]))fail('Ungültiger Knoten '+n?.id)
      const validSide=s=>n.call?validName(s):typeof s==='string'&&own(sides,s)
      if(n.outputSide!=null&&!validSide(n.outputSide)||n.outputSides!=null&&(
        !Array.isArray(n.outputSides)||n.outputSide!=null||!n.outputSides.every(validSide)||
        new Set(n.outputSides).size!==n.outputSides.length))fail('Ungültiger Seitenausgang '+n.id)
      if(n.join&&(!validName(n.join.id)||!validName(n.join.port))||n.label!=null&&typeof n.label!=='string'||
         n.xy&&![n.xy.x,n.xy.y].every(Number.isFinite)||!n.at.every(scalar)||
         n.call&&(!own(p.functions,n.call)||!record(n.args||{}))||
         n.argSources!=null&&(!n.call||!record(n.argSources)||!Object.entries(n.argSources).every(([key,id])=>
           typeof p.functions[n.call]?.params?.[key]==='number'&&typeof id==='string'&&id))||
         !n.call&&!record(n.state)||!Object.values(n.state||n.args||{}).every(scalar))fail('Ungültige Angaben für '+n.id)
      checkEquipment(n)
      ids.add(n.id)
    }
    const blockIds=new Set(d.nodes.filter(n=>output(n)==='Block').map(n=>n.id))
    for(const n of d.nodes)if(n.kind==='ERROR'&&n.inputs.block&&!blockIds.has(n.inputs.block))
      fail('Ungültige Baugruppe am Fehlerknoten '+n.id)
    if(d.outputs!=null&&(!Array.isArray(d.outputs)||d.outputs.length>d.nodes.length||
      !d.outputs.every(id=>blockIds.has(id))))fail('Ungültiger Block am Ergebnis')
    const parents=new Map(d.nodes.filter(n=>n.join).map(n=>[n.id,n.join.id]))
    for(const id of parents.keys()){
      const seen=new Set()
      let parent=id
      while(parents.has(parent)){
        if(seen.has(parent))fail('Kreis aus Hauptanschlüssen bei '+parent)
        seen.add(parent)
        parent=parents.get(parent)
      }
      if(!ids.has(parent))fail('Fehlender Hauptanschluss '+parent)
    }
  }
  return p
}
const facePort=(cell,side)=>({side,cell,at:cell.at})
function conditionValue(n,params,readValue){
  const raw=typeof n.when==='string'?n.when.trim():n.when
  const test=n.conditionSource?readValue?.(n.conditionSource):
    value(typeof raw==='string'&&!raw.startsWith('=')?'='+raw:raw,params)
  if(n.conditionSource&&test==null)fail('Bedingung aus der Graphkarte fehlt oder kann nicht berechnet werden')
  if(typeof test!=='boolean')fail('Bedingung muss wahr oder falsch sein')
  return test
}

export function solve(project,scope='',inputs={},readValue){
  const errors=[],warnings=[],controls=[],disabled=new Set(),positions={},connections=[],links=[]
  const failures=new Map(),notices=new Map()
  let work=0
  function group(def,params,path,stack,caller=''){
    // Fatal checks observe their input. Only warnings carry geometry onward.
    const physical=def.nodes.filter(n=>output(n)!==null)
    const nodes=new Map(physical.map(n=>[n.id,n]))
    const plan=planBranches(nodes,n=>conditionValue(n,params,readValue))
    // Check each invocation before evaluating expressions that may be undefined
    // for invalid arguments. A rejected call produces no cells or ports.
    let rejected=false
    for(const n of def.nodes){
      if(n.kind!=='ERROR'||plan.skipped.has(n.id)||plan.skipped.has(n.inputs.block))continue
      if(++work>65536)fail('Blockgraph zu groß')
      if(!n.conditionSource&&typeof n.when==='string'&&!n.when.trim())continue
      let message,warning=false
      try{
        if(!conditionValue(n,params,readValue))continue
        message=n.message.trim()||'Ungültiges Argument'
        warning=n.severity==='warning'
      }catch(error){message='Fehler in der Bedingung · '+error.message}
      const id=caller||n.id
      const context=[path.slice(0,-1),stack.at(-1),n.label].filter(Boolean).join(' · ')
      const detail=context?context+' · '+message:message
      const byNode=warning?notices:failures
      if(!byNode.has(id))byNode.set(id,[])
      byNode.get(id).push(detail)
      if(warning)warnings.push(detail)
      else {errors.push(detail);rejected=true}
    }
    if(rejected)return {cells:[],ports:{},pending:[],aux:[],row:new Map()}
    const row=new Map(),active=new Set()
    const endpoint=(id,port)=>place(id)?.ports[port]
    const place=id=>{
      if(!nodes.has(id))fail('Fehlender Hauptanschluss '+id)
      if(active.has(id))fail('Kreis aus Hauptanschlüssen bei '+id)
      if(row.has(id))return row.get(id)
      active.add(id)
      const n=nodes.get(id), j=n.join
      const parent=j?endpoint(j.id,j.port):null
      const count=integer(n.repeat??1,params)
      if(count<0||count>512)fail('Wiederholung außerhalb 0–512')
      const blocks=[],ports={},pending=[],aux=[]
      let first
      if(!j||parent)for(let i=1;i<=count;i++){
        if(++work>16384)fail('Zu viele Funktionsaufrufe')
        const env={...params,i}
        const enabled=value(n.when??true,env)
        if(typeof enabled!=='boolean')fail('Bedingung von '+id+' muss wahr oder falsch sein')
        if(!enabled)continue
        const part=path+id+(n.repeat!=null?'['+i+']':'')
        let cells,out,child
        if(n.call){
          if(!own(project.functions,n.call))fail('Fehlende Funktion '+n.call)
          if(stack.includes(n.call)||stack.length>=24)fail('Rekursive oder zu tiefe Funktion '+n.call)
          const func=project.functions[n.call]
          const args={...n.args}
          for(const [key,source] of Object.entries(n.argSources||{})){
            args[key]=readValue?.(source)
            if(!Number.isSafeInteger(args[key]))fail(part+' · '+key+' aus der Graphkarte fehlt oder ist keine Ganzzahl')
          }
          child=group(func,parameters(func,args,env),part+'/',[...stack,n.call],caller||n.id)
          cells=child.cells;out=child.ports
          if(!cells.length)continue
        }else{
          const info=catalog[n.block]
          const raw=evaluateMap(n.state,env)
          const state=n.auto && parent?orient(n.block,parent.side,raw):{...raw}
          for(const [field,v] of Object.entries(state)){
            state[field]=String(v)
            if(!info.fields[field]?.includes(String(v)))errors.push(part+' · Ungültiger Zustand '+field+'='+v)
          }
          const data=structuredClone(n.data||{})
          if(n.speed!=null)data.ScrollValue=integer(n.speed,env)
          if(n.track)data.HeldTrackItem={id:n.track,count:1}
          const cell={path:part,owner:id,at:[0,0,0],block:n.block,state,data,computer:n.computer,program:n.program,requires:n.requires||[]}
          cells=[cell];out=Object.fromEntries(Object.keys(sides).map(s=>[s,facePort(cell,s)]))
        }
        let at=coords(n.at,env)
        const entry=n.call?out[j?.inlet]:parent&&out[opposite[parent.side]]
        if(parent&&!entry){
          if(n.call&&!own(project.functions[n.call].ports,j.inlet))fail(part+' · Eingangsanschluss fehlt')
          continue
        }
        if(parent&&!n.fixed)at=sub(add(parent.at,sides[parent.side]),entry.at)
        const shift=add(at,times(sides[n.direction||'east']||fail('Richtung fehlt'),(i-1)*integer(n.step??1,env)))
        if(!first)first=shift
        for(const cell of cells){
          cell.at=add(cell.at,shift);cell.owner=id
          if(n.call){delete cell.assembly;delete cell.members}
          if(cell.data.Controller)cell.data.Controller=add(cell.data.Controller,n.call?shift:sub(shift,coords(n.at,env)))
          blocks.push(cell)
        }
        if(i===1&&parent)pending.push({a:parent,b:entry,main:true})
        if(child){pending.push(...child.pending);aux.push(...child.aux)}
        for(const [k,p] of Object.entries(out)){
          if(!ports[k]||p.side!==opposite[n.direction||'east'])ports[k]={...p,at:p.cell.at}
        }
      }
      active.delete(id)
      if(!path){
        if(!blocks.length)disabled.add(id)
        positions[id]=first||zero
      }
      const result={blocks,ports,pending,aux}
      row.set(id,result)
      return result
    }
    const assembly=physical.some(operation)?assemble({...def,nodes:physical},row,path,{
      place,nodes,plan,
      functions:project.functions,number:raw=>integer(raw,params),readCount:readValue,
      enabled:n=>{
        const active=value(n.when??true,params)
        if(typeof active!=='boolean')fail('Ungültige Bedingung '+n.id)
        return active
      },
      errors,disabled,positions,
      spend:amount=>{work+=amount;if(work>65536)fail('Blockgraph zu groß')}
    }):null
    if(!assembly)for(const n of physical)place(n.id)
    const items=assembly?[assembly]:[...row.values()]
    const ports={}
    for(const [k,p] of Object.entries(def.ports)){
      if(!validName(k))fail('Ungültiger Anschluss '+k)
      const v=endpoint(p.id,p.port)
      if(v)ports[k]=v
    }
    const aux=items.flatMap(r=>r.aux)
    for(const l of def.links){
      const a=row.get(l.from)?.ports[l.a],b=row.get(l.to)?.ports[l.b]
      if(!a||!b){if(row.get(l.from)?.blocks.length||row.get(l.to)?.blocks.length)warnings.push(path+l.from+' · Zusatzanschluss fehlt');continue}
      // Auxiliary connections between members of a repeated assembly travel
      // with each copy. An external connection uses only its exposed endpoint.
      const from=row.get(l.from).copies,to=row.get(l.to).copies
      const common=from?.length>1&&from.length===to?.length&&a.cell.members?.some(id=>
        nodes.get(id)?.kind==='BLOCK_ROW'&&b.cell.members.includes(id))
      if(common){
        for(const [i,ports] of from.entries()){
          const left=ports[l.a],right=to[i][l.b]
          if(left&&right)aux.push({a:left,b:right,kind:l.kind,name:l.name})
        }
      }else aux.push({a,b,kind:l.kind,name:l.name})
    }
    return {cells:items.flatMap(r=>r.blocks),ports,pending:items.flatMap(r=>r.pending),aux,row,assembly}
  }
  let cells=[],ports={},available={},assembly
  try {
    checkProject(project)
    const def=scope?project.functions[scope]:outputDefinition(project)
    const result=group(def,parameters(def,inputs,{}),'',scope?[scope]:[])
    cells=result.cells;ports=result.ports;assembly=result.assembly
    available=Object.fromEntries([...result.row].map(([id,r])=>[id,r.ports]))
    for(const {a,b,kind,name,main} of [...result.pending,...result.aux]){
      const one=a.cell,two=b.cell
      if(kind==='device'){
        links.push({from:one.path,to:two.path,name})
        continue
      }
      const t=portType(one,a.side),u=portType(two,b.side)
      connections.push({from:one.path,to:two.path,main:!!main})
      if(opposite[a.side]!==b.side||String(add(one.at,sides[a.side]))!==String(two.at))
        warnings.push(two.path+' · Anschluss liegt nicht gegenüber')
      else if(t!==u&&[t,u].includes('Welle') || kind==='shaft'&&(t!=='Welle'||u!=='Welle'))
        warnings.push(two.path+' · Wellenanschluss prüfen')
      else if(kind==='fluid'&&(t!=='Flüssigkeit'||u!=='Flüssigkeit'))
        warnings.push(two.path+' · Flüssigkeitsanschluss prüfen')
    }
  } catch(e){errors.push(e.message)}
  const grid=new Map(), collisions=new Set(), materials=new Map()
  const pay=(id,count=1)=>materials.set(id,(materials.get(id)||0)+count)
  for(const cell of cells){
    const {at,block,data,path,computer}=cell,key=at.join()
    if(grid.has(key)){
      const other=grid.get(key)
      errors.push('Kollision bei '+key+' · '+other.path+' / '+path)
      collisions.add(other.path);collisions.add(path)
    }
    grid.set(key,cell)
    if(block==='create:belt'){if(cell.state.part==='start')pay('create:belt_connector');if(cell.state.part!=='middle')pay('create:shaft')}
    else pay(block)
    if(computer)pay(computer)
    if(data.HeldTrackItem)pay(data.HeldTrackItem.id)
    for(const m of data.Modules||[])pay(moduleItems[m.Type]||m.Type)
  }
  const mounts=[]
  for(const cell of cells){
    const {block,state,path,at,computer,requires}=cell
    if(block.startsWith('create_new_age:')&&block.endsWith('_motor')&&!grid.get(add(at,sides[opposite[state.facing]]||zero).join())?.block.endsWith('_motor_extension'))
      warnings.push(path+' · Energieversorgung prüfen')
    if(block==='offroad:borehead_bearing'&&sides[state.facing]){
      const center=add(at,sides[state.facing]), barrel=grid.get(center.join()),parts=[]
      if(barrel?.block==='minecraft:barrel')parts.push(barrel.path)
      const queue=[center],seen=new Set([center.join()])
      while(queue.length){const here=queue.shift();for(const d of Object.keys(sides)){
        if(axis(d)===axis(state.facing))continue
        const point=add(here,sides[d]),key=point.join(),wheel=grid.get(key)
        if(!seen.has(key)&&wheel?.block==='offroad:rockcutting_wheel'){
          seen.add(key);queue.push(point);parts.push(wheel.path)
        }
      }}
      if(barrel?.block!=='minecraft:barrel'||parts.length<2)controls.push(path+' · Fass oder Schneidrad fehlt')
      else mounts.push({bearing:path,parts})
    }
    const sockets=cell.data.Modules?.map(m=>m.Socket)
    if(sockets?.includes(2)&&sockets.some(s=>s===0||s===1))
      errors.push(path+' · Steckplatz 2 blockiert 0 und 1')
    if(block==='teutonlib:peripheral_link'&&links.some(l=>l.to===path)){
      const device=grid.get(add(at,sides[opposite[state.facing]]||zero).join())
      if(!device||device===cell)controls.push(path+' · Hinter dem Peripheral Link fehlt das Gerät')
    }
    if(computer)for(const name of requires)if(!links.some(l=>l.from===path&&l.name===name))controls.push(path+' · Pflichtgerät fehlt: '+name)
  }
  return {cells,assembly,failures,notices,errors:[...new Set(errors)],warnings:[...new Set(warnings)],controls,disabled,positions,ports,available,links,connections,materials,collisions,mounts}
}

export function referenceDrill(){
  const p={...emptyProject(),name:'Kettenbohrer · TerrA'}
  const part=(name,index)=>({id:name,...structuredClone(drill[index])})
  const get=(x,y,z)=>drill.findIndex(n=>n.at.join()===[x,y,z].join())
  const track=(id,z)=>({...part(id,get(-1,0,z)),at:[0,0,z],state:{...drill[get(-1,0,z)].state,facing:'=Seite'}})
  const frame=[],shaft=[],cockpit=[]
  drill.slice(0,43).forEach(({block,at},i)=>{
    if(block==='tracks:track_mount')return
    const n=part('b'+i,i)
    if(block==='aeroworks:control_desk'||block==='create:purple_seat')cockpit.push(n)
    else if(block.startsWith('minecraft:')||block.startsWith('cavwb:'))frame.push(n)
    else shaft.push(n)
  })
  const func=(nodes,ports,params={})=>({params,nodes,ports,links:[]})
  const call=(id,name,at=[0,0,0],args={})=>({id,call:name,at,args})
  const port=(n,port)=>({id:n.id,port})
  const bearing=shaft.find(n=>n.block==='offroad:borehead_bearing')
  const center=part('Fass',43);center.at=[0,0,0]
  const wheel=part('Rad',44);wheel.at=[0,1,0]
  const computer=cockpit.find(n=>n.computer)
  p.functions={
    Kette:func([track('Vorne',0),{...track('Rollen',1),repeat:'=Länge-2',direction:'south',
      speed:'=180-164*((Rechts && i==1)||(!Rechts && i==5))'},
      {...track('Hinten',6),at:[0,0,'=Länge-1'],speed:16}],
      {Anfang:{id:'Vorne',port:'north'},Ende:{id:'Hinten',port:'south'}},{Länge:7,Seite:'west',Rechts:false}),
    Rahmen:func(frame,{Oben:port(frame.at(-1),'up')}),
    Antrieb:func(shaft,{Lager:port(bearing,'north'),Links:port(shaft[0],'west'),Rechts:port(shaft[0],'east')}),
    Pult:func(cockpit,{Computer:port(computer,'up')}),
    Bohrkopf:func([center,{...wheel,repeat:'=Radius',direction:'up'},
      {...wheel,id:'Unten',at:[0,-1,0],repeat:'=Radius',direction:'down'}],
      {Aufnahme:port(center,'south')},{Radius:3})
  }
  p.nodes=[call('Motor','Antrieb'),call('Links','Kette',[-1,0,0]),call('Rechts','Kette',[1,0,0],{Seite:'east',Rechts:true}),
    call('Rahmen','Rahmen'),call('Cockpit','Pult'),
    {...call('Kopf','Bohrkopf'),join:{id:'Motor',port:'Lager',inlet:'Aufnahme'}}]
  for(const name of ['Links','Rechts']){
    p.nodes.find(n=>n.id===name).join={id:'Motor',port:name,inlet:name}
    p.functions.Kette.ports[name]={id:'Vorne',port:name==='Links'?'east':'west'}
  }
  const layout={Motor:[0,125],Links:[240,0],Rechts:[240,125],Rahmen:[0,0],Cockpit:[0,250],Kopf:[240,250]}
  for(const node of p.nodes){
    const [x,y]=layout[node.id]
    node.xy={x,y}
    if(node.call==='Kette')node.label='Kette · '+node.id
  }
  return p
}


// A block operator is a value. Moving it into a function also moves the
// definitions needed to compute it. Keep independent readers at the call site.
function selectionClosure(d,ids){
  const index=new Map(d.nodes.map(n=>[n.id,n]))
  const selected=new Set()
  function include(id){
    if(selected.has(id)||!index.has(id))return
    selected.add(id)
    for(const input of upstream(index.get(id)))include(input)
  }
  for(const id of ids)if(output(index.get(id))==='Block'||index.get(id)?.kind==='ERROR')include(id)
  for(const n of d.nodes)if(n.kind==='BLOCK_JOIN'&&selected.has(n.inputs.left)&&selected.has(n.inputs.right)&&
    (n.blockCount!==3||selected.has(n.inputs.blockC)))include(n.id)
  return selected
}

// Preserve edges crossing a selection boundary by exposing named ports.
export function extract(project,scope,ids,name,readCount){
  if(!validName(name)||own(project.functions,name))fail('Eindeutiger Funktionsname benötigt')
  const p=structuredClone(project),d=scope?p.functions[scope]:p
  const typed=d.nodes.some(operation)
  const selected=typed?selectionClosure(d,ids):new Set(ids)
  const inside=id=>selected.has(id), nodes=d.nodes.filter(n=>inside(n.id))
  if(!nodes.some(n=>!operation(n)))fail('Zuerst einen Block oder eine Baugruppe auswählen')
  const incoming=nodes.filter(n=>n.join&&!inside(n.join.id))
  if(incoming.length>1)fail('Nur ein Hauptanschluss darf von außen kommen')
  const {positions,errors,disabled,available,assembly}=solve(p,scope,{},readCount)
  if(errors.length)fail(errors[0])
  const root=incoming[0]||nodes.find(n=>!operation(n))
  // Retain local expressions and the reference frame of frozen joins.
  const origin=typed?(nodes.some(n=>n.fixed||n.at?.some(v=>typeof v!=='number'))?zero:root.at):positions[root.id]
  if(nodes.some(n=>disabled.has(n.id)&&!assembly?.skipped.has(n.id)))fail('Nur aktive Baugruppen auswählen')
  const id='f_'+crypto.randomUUID().slice(0,8)
  const call={id,call:name,at:origin,args:{},xy:root.xy},ports={}
  const expose=(key,side)=>{
    let port=Object.keys(ports).find(k=>ports[k].id===key&&ports[k].port===side)
    if(!port){port='P'+(Object.keys(ports).length+1);ports[port]={id:key,port:side}}
    return port
  }
  if(incoming.length){
    call.join={...root.join,inlet:expose(root.id,root.join.inlet||opposite[available[root.join.id]?.[root.join.port]?.side])}
    if(root.auto&&!root.call)root.state=orient(root.block,available[root.join.id][root.join.port].side,root.state)
    if(root.fixed)call.fixed=true
    delete root.join
  }
  for(const n of nodes){
    if(operation(n))continue
    if(typed){
      if(origin!==zero)n.at=sub(n.at,origin)
    }else if(!n.join||n.fixed)n.at=sub(positions[n.id],origin)
    if(n.data?.Controller)n.data.Controller=sub(n.data.Controller,origin)
  }
  const outside=d.nodes.filter(n=>!inside(n.id))
  if(typed){
    const redirects=new Map()
    const sources=new Map(outside.filter(n=>n.kind==='BLOCK_SIDE').map(n=>[n,sourceOfSide(d,n)]))
    const internal=new Set(nodes.flatMap(n=>Object.keys(portInputs(n))
      .filter(k=>inputType(n,k)==='Block').map(k=>n.inputs[k])))
    for(const n of outside){
      const source=sources.get(n)
      if(source&&inside(source.id)){
        const direct=inside(n.inputs.block)
        if(n.index!=null&&internal.has(source.id)&&direct){
          const reader={...n,id:newId()}
          nodes.push(reader)
          n.side=expose(reader.id,'side')
          delete n.index
        }else n.side=expose(source.id,n.side)
        if(direct)delete n.member
        else n.member=id
      }
      for(const [key,src] of Object.entries(n.inputs||{})){
        if(!inside(src))continue
        if(inputType(n,key)==='Block'){
          if(n.kind!=='BLOCK_SIDE'&&internal.has(src))
            fail('Gemeinsam verwendeter Zwischenblock · wähle den gesamten Zweig aus')
          n.inputs[key]=id
          continue
        }
        // Each crossing face becomes a named outlet on the call itself.
        const original=nodes.find(x=>x.id===src)
        if(directSide(original,n,key)){
          const side=expose(src,inputSide(original,n,key))
          if(!call.outputSides)call.outputSides=[]
          if(!call.outputSides.includes(side))call.outputSides.push(side)
          n.inputs[key]=id
          ;(n.inputSides??={})[key]=side
          continue
        }
        // A shared count or side reader can still be used by the outer graph.
        if(!redirects.has(src)){
          const reader=structuredClone(original)
          reader.id=newId()
          if(reader.kind==='BLOCK_SIDE'){
            reader.inputs.block=id
            reader.side=expose(src,'side')
            delete reader.member
            delete reader.index
          }
          redirects.set(src,reader.id)
          outside.push(reader)
        }
        n.inputs[key]=redirects.get(src)
      }
    }
  }
  d.nodes=outside
  for(const obj of [...d.nodes.map(n=>n.join),...Object.values(d.ports)]){
    if(obj&&inside(obj.id)){obj.port=expose(obj.id,obj.port);obj.id=id}
  }
  const links=d.links.filter(l=>inside(l.from)&&inside(l.to))
  d.links=d.links.filter(l=>!links.includes(l))
  for(const l of d.links){
    if(inside(l.from)){l.a=expose(l.from,l.a);l.from=id}
    if(inside(l.to)){l.b=expose(l.to,l.b);l.to=id}
  }
  if(!Object.keys(ports).length){
    for(const face of sideOutputs(root,p))expose(root.id,face)
    if(root.outputSides)call.outputSides=Object.keys(ports)
  }
  if(call.outputSides?.length===1){
    call.outputSide=call.outputSides[0]
    delete call.outputSides
  }
  const params={...d.params}
  for(const k of Object.keys(params))call.args[k]='='+k
  if(d.outputs)d.outputs=[...new Set(d.outputs.map(k=>inside(k)?id:k))]
  p.functions[name]={params,nodes,ports,links};d.nodes.push(call)
  if(typed){
    const check=solve(p,scope,{},readCount)
    if(check.errors.length)fail(check.errors[0])
  }
  return {project:p,id}
}
