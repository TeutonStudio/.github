import {operations,output,inputs,inputType,upstream,graphLayout,explicitProject,clearWire} from './block-graph.js'

// View ids live in a separate namespace so imported Lua, geometry and vehicle
// nodes can keep their persistent ids, even when two sources chose the same one.
export const partId=id=>'sublevel:'+id
export const isPart=id=>typeof id==='string'&&id.startsWith('sublevel:')
export const localId=id=>isPart(id)?id.slice(9):id
export const resultHandle='vehicleBlocks'
const kinds={Block:'VEHICLE_BLOCK',Seite:'VEHICLE_SIDE',Anzahl:'COUNT'}
const descriptions={
  ERROR:'Auf der Graphkarte einen Zahlenvergleich verbinden oder einen Ausdruck wie =Eingang < 2 eingeben. Die Prüfung gilt für jeden aktiven Aufruf.',
  BLOCK:'Bauteil oder Baugruppe. Seitenausgänge im Inspektor unter „Anbauen“ wählen.',
  BLOCK_SIDE:'Die Seite eines Blocks im Dropdown auswählen.',
  BLOCK_ROW:'Einen Block oder eine ganze Baugruppe in Seitenrichtung wiederholen.',
  BLOCK_JOIN:'Zwei Blöcke oder Baugruppen an den gewählten Flächen zusammenfügen.',
  COUNT:'Eine Anzahl für Reihen, Gruppeneingänge und Zahlenoperatoren. Parameterausdrücke wie =Länge bleiben in der Baugruppe.'
}
export const vehicleEntries=Object.entries(descriptions).map(([vehicleKind,description])=>{
  const op=operations[vehicleKind],kind='VEHICLE_'+vehicleKind,label=vehicleKind==='ERROR'?'Fehler · Baugruppe':op?.title||'Block'
  const node={id:'preview',kind,name:label,vehicleKind}
  const ports=Object.entries(op?.inputs||{}).map(([id,name])=>({id,name,types:[kinds[name.split(' ')[0]]]}))
  const output=op?.output===null?'NO_OUTPUT':kinds[op?.output||'Block']
  return {kind,label,category:'sublevel',description,search:'Sublevel Fahrzeug Create',output,inputs:ports.length,
    variable:false,available:true,preview:{node,ports,outputType:output,hasOutput:output!=='NO_OUTPUT',mode:'building',
      outputs:vehicleKind==='BLOCK'?[{id:'out',name:'Block',type:'VEHICLE_BLOCK'},{id:'sideOut',name:'Seite',type:'VEHICLE_SIDE'}]:[]}}
})

export function defaultOutputs(def){
  const used=new Set()
  for(const node of def.nodes){
    if(output(node)!=='Block')continue
    for(const key of Object.keys(inputs(node)))if(inputType(node,key)==='Block')used.add(node.inputs[key])
  }
  return def.nodes.filter(n=>output(n)==='Block'&&!used.has(n.id)).map(n=>n.id)
}

// Automatic mode includes every completed branch. Explicit wiring limits
// evaluation to the selected values, while retaining unused drafts on the card.
export function outputDefinition(def){
  if(!def.outputs)return def
  const keep=new Set(),nodes=new Map(def.nodes.map(n=>[n.id,n]))
  function include(id){
    if(keep.has(id)||!nodes.has(id))return
    keep.add(id)
    const n=nodes.get(id)
    for(const src of upstream(n))include(src)
    if(n.join)include(n.join.id)
  }
  for(const id of def.outputs)include(id)
  // Argument checks belong to the definition, independent of geometry outputs.
  for(const node of def.nodes)if(node.kind==='ERROR')include(node.id)
  return {...def,nodes:def.nodes.filter(n=>keep.has(n.id)),
    links:def.links.filter(l=>keep.has(l.from)&&keep.has(l.to)),
    ports:Object.fromEntries(Object.entries(def.ports).filter(([,v])=>keep.has(v.id)))}
}

export function projectOnCard(project,cardNodes){
  const p=explicitProject(project)
  if(p.canvas||!p.nodes.length)return p
  const layout=graphLayout(p)
  const root=cardNodes.find(n=>n.resultType)
  const left=Math.min(...cardNodes.filter(n=>n.id!=='empty_wall').map(n=>n.x))
  const points=Object.values(layout)
  const x=(Number.isFinite(left)?left:0)-Math.max(...points.map(v=>v.x))-275
  const y=(root?.y||0)-(Math.min(...points.map(v=>v.y))+Math.max(...points.map(v=>v.y)))/2
  return {...p,canvas:true,nodes:p.nodes.map(n=>({...n,xy:{x:layout[n.id].x+x,y:layout[n.id].y+y}}))}
}

// Card values are evaluated by the native graph. Keep them out of inputs,
// which contains only local IDs and can use the same names as the card.
export function cardInputs(node,p){
  if(node.kind==='BLOCK_ROW')return [{id:'count',name:'Anzahl',source:node.countSource}]
  if(node.kind==='ERROR')return [{id:'condition',name:'Fehler wenn',boolean:true,source:node.conditionSource}]
  if(!node.call)return []
  return Object.entries(p.functions[node.call]?.params||{}).filter(([,v])=>typeof v==='number')
    .map(([name])=>({id:'arg:'+name,name,source:node.argSources?.[name]}))
}
export function setCardInput(node,key,source){
  if(key==='count'){
    clearWire(node,key)
    if(source)node.countSource=source
    else delete node.countSource
  }else if(key==='condition'){
    if(source)node.conditionSource=source
    else delete node.conditionSource
  }else if(key.startsWith('arg:')){
    const name=key.slice(4)
    if(source)(node.argSources??={})[name]=source
    else if(node.argSources){
      delete node.argSources[name]
      if(!Object.keys(node.argSources).length)delete node.argSources
    }
  }
}
export function removeCardSources(project,deleted){
  for(const d of [project,...Object.values(project.functions)])for(const node of d.nodes)
    for(const port of cardInputs(node,project))if(deleted.has(port.source))setCardInput(node,port.id,'')
}

// Standalone projects have no parent card. Only this export freezes values.
export function standaloneProject(project,readValue){
  const copy=structuredClone(project)
  for(const d of [copy,...Object.values(copy.functions)])for(const node of d.nodes){
    for(const port of cardInputs(node,copy)){
      if(!port.source)continue
      const value=readValue(port.source)
      if(port.boolean?typeof value!=='boolean':!Number.isSafeInteger(value))
        throw Error(port.name+' · Verbindung vor dem Projektexport prüfen')
      if(port.boolean)node.when=value
      else if(port.id==='count')node.count=value
      else (node.args??={})[port.name]=value
      setCardInput(node,port.id,'')
    }
  }
  return copy
}

export function removeParts(def,ids){
  const removed=new Set(ids)
  def.nodes=def.nodes.filter(n=>!removed.has(n.id))
  for(const n of def.nodes)for(const [key,src] of Object.entries(n.inputs||{}))
    if(removed.has(src))clearWire(n,key)
  def.links=def.links.filter(l=>!removed.has(l.from)&&!removed.has(l.to))
  for(const [k,v] of Object.entries(def.ports))if(removed.has(v.id))delete def.ports[k]
  if(def.outputs)def.outputs=def.outputs.filter(id=>!removed.has(id))
}
