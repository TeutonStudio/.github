import {acceptsSyntax, checkSyntaxNode, exportLuaSyntax, isLuaSyntax, newSyntax, syntaxDefinition, syntaxKinds, syntaxPalette, syntaxPorts} from './lua-syntax.js'
import * as native from './generated/engine.mjs'
import {catalog,definitionFor,portsFor,newNode as luaNode,compile,validateGraph,compatible} from './lua-graph.mjs'

// One browser document, one node ID space and one result. Native projections are
// transient: only this document may be stored, versioned or exported as a card.
export const STUDIO_FORMAT='graphstudio.graph'
export const isScript=node=>node?.kind?.startsWith('LUA_')===true
export const isProgram=node=>node?.resultType==='PROGRAM'
export const resultOf=document=>document.graph.nodes.find(n=>n.resultType!=null)
export const isStudio=document=>document?.format===STUDIO_FORMAT || document?.graph?.nodes.some(n=>isScript(n)||isProgram(n))
const shared=new Set(['INT','COUNT','BOOLEAN','POSITION'])
const declarativeKinds=Object.keys(catalog).filter(k=>k!=='RESULT'&&!shared.has(k)).map(k=>'LUA_'+k)
export const scriptKinds=[...declarativeKinds,...syntaxPalette]
export const scriptNames={...Object.fromEntries(declarativeKinds.map(k=>[k,catalog[k.slice(4)].label])),...syntaxKinds}
export const scriptDefinition=node=>isLuaSyntax(node)?syntaxDefinition(node):definitionFor({...node,kind:node.kind.slice(4)})
export const scriptPorts=node=>isLuaSyntax(node)?syntaxPorts(node):portsFor({...node,kind:node.kind.slice(4)})
const clone=value=>structuredClone(value)
const fail=message=>{throw new Error(message)}

export function newScriptNode(kind,id,x=0,y=0) {
 if(Object.hasOwn(syntaxKinds,kind))return newSyntax(kind,id,x,y)
 const node=luaNode(kind.slice(4),x,y,id)
 return {...node,kind,name:'',inputs:[],scriptInputs:{}}
}
export function markStudio(document) {
 if(document.format && document.format!==STUDIO_FORMAT)fail('Unbekanntes Graphstudio-Dokumentformat')
 if(document.studio && document.studio.schema!==1)fail('Nicht unterstütztes Graphstudio-Dokumentschema')
 return {...document,format:STUDIO_FORMAT,studio:{schema:1,...document.studio}}
}
export function geometryDocument(document) {
 if(!isStudio(document))return document
 const root=resultOf(document)
 const fallback=isProgram(root)?root.studioGeometryResult||document.studio?.geometryResult:null
 const fresh=()=>({...native.starterCard().graph.nodes.find(n=>n.resultType),id:root.id,x:root.x,y:root.y})
 const nodes=document.graph.nodes.filter(n=>!isScript(n)).map(n=>isProgram(n)?{...(fallback||fresh()),id:n.id,x:n.x,y:n.y}:n)
 const {format,studio,...rest}=document
 return {...rest,graph:{...document.graph,nodes,nodeGroups:(document.graph.nodeGroups||[]).filter(g=>!g.studio)}}
}
export function restoreGeometry(document,after) {
 if(!isStudio(document))return after
 const nativeNodes=new Map(after.graph.nodes.map(n=>[n.id,n])),oldRoot=resultOf(document)
 const nodes=document.graph.nodes.flatMap(n=>{
  if(isScript(n))return [n]
  const updated=nativeNodes.get(n.id);nativeNodes.delete(n.id)
  if(!updated)return []
  return [isProgram(n)?{...n,x:updated.x,y:updated.y,studioGeometryResult:updated}:{...n,...updated}]
 })
 nodes.push(...nativeNodes.values())
 const ids=new Set(nodes.map(n=>n.id))
 const groups=[...(after.graph.nodeGroups||[]),...(document.graph.nodeGroups||[]).filter(g=>g.studio).map(g=>({...g,nodes:g.nodes.filter(id=>ids.has(id))})).filter(g=>g.nodes.length)]
 return markStudio({...document,...after,graph:{...after.graph,nodes,nodeGroups:groups},studio:{schema:1,...document.studio}})
}
export function mergeGraph(document,graph) {return restoreGeometry(document,{...geometryDocument(document),graph}).graph}
export function scriptEntry(node) {
 if(isProgram(node))return {node,outputType:'PROGRAM',producedType:'PROGRAM',ports:[{id:'resultSource',name:node.luaOutput?'Lua-Quelle':'Skript',source:node.resultSource||'',types:[node.luaOutput || 'SCRIPT'],accepts:node.luaOutput?[]:declarativeKinds.filter(k=>catalog[k.slice(4)].output==='SCRIPT')} ]}
 return {node,outputType:scriptDefinition(node).output,ports:scriptPorts(node).map(p=>({id:p.id,name:p.label,source:node.scriptInputs?.[p.id]||'',types:[p.type],accepts:[]}))}
}
export function studioEntries(document) {
 const rows=native.inspectGraph(true,geometryDocument(document))
 const originals=new Map(document.graph.nodes.map(node=>[node.id,node]))
 return rows.map(row=>{
  const original=originals.get(row.node.id)
  if(isProgram(original))return scriptEntry(original)
  if(original?.studioFourWay===true)return {...row,node:{...row.node,studioFourWay:true}}
  return row
 })
  .concat(document.graph.nodes.filter(isScript).map(scriptEntry))
}
export function acceptsStudio(port,entry) {
 const from=entry?.outputType
 return !!from&&(port?.types||[]).some(to=>compatible(from,to,entry.node.kind?.slice(4))||acceptsSyntax(from,to)||from==='ROOF'&&to==='WALL')
}
export function validateStudio(document) {
 if(!isStudio(document))return document
 markStudio(document)
 const sources=document.studio?.referenceSources
 if(sources!==undefined) {
  if(!sources || typeof sources!=='object' || Array.isArray(sources) || Object.keys(sources).length>500)fail('Ungültige Graphreferenz-Quellen')
  for(const [key,source]of Object.entries(sources))if(!source || typeof source.documentId!=='string' || !Number.isSafeInteger(source.version) || source.version<1 || key!==`${source.documentId}@${source.version}` || !source.document?.graph || !Array.isArray(source.document.graph.nodes))fail('Ungültige eingebettete Graphversion: '+key)
 }
 if(document.studio?.luaSource && !document.graph.nodes.some(node=>isProgram(node) && node.luaOutput===document.studio.luaSource.output))fail('Der importierte Lua-Graph benötigt einen passenden Lua-Ergebnisknoten')
 if(!Array.isArray(document.graph.nodes)||document.graph.nodes.length>1024)fail('Höchstens 1024 Knoten pro Graphkarte')
 const nodes=new Map()
 for(const n of document.graph.nodes) {
  if(!n?.id||nodes.has(n.id)||!Number.isFinite(n.x)||!Number.isFinite(n.y))fail('Ungültige oder doppelte Knotenkennung')
  nodes.set(n.id,n)
  if(isScript(n)) {
   if(!(scriptKinds.includes(n.kind)||isLuaSyntax(n))||!n.params||typeof n.params!=='object'||Array.isArray(n.params))fail('Ungültiger Skriptknoten')
   if(isLuaSyntax(n))checkSyntaxNode(n)
   scriptPorts(n)
   if(!n.scriptInputs||typeof n.scriptInputs!=='object'||Array.isArray(n.scriptInputs))fail('Ungültige Skriptverbindungen')
   const ports=new Set(scriptPorts(n).map(p=>p.id))
   for(const [port,source]of Object.entries(n.scriptInputs))if(!ports.has(port)||typeof source!=='string')fail('Unbekannter Skriptanschluss')
  }
 }
 if(document.graph.nodes.filter(n=>n.resultType!=null).length!==1)fail('Genau ein Ergebnisknoten erforderlich')
 const rows=studioEntries(document),byId=new Map(rows.map(r=>[r.node.id,r])),active=new Set(),done=new Set()
 const visit=id=>{
  if(active.has(id))fail('Zyklus im Graph; Schleifenknoten verwenden')
  if(done.has(id))return
  active.add(id)
  const row=byId.get(id)
  for(const port of row.ports)if(port.source) {
   const source=byId.get(port.source)
   if(!source)fail('Fehlende Quellreferenz: '+port.source)
   // Keep the native draft behavior for conditionals with an unresolved type.
   const unresolvedNativeCondition=source.outputType==null && source.node.kind==='CONDITIONAL'
     && !isScript(row.node) && !isProgram(row.node) && port.accepts?.includes('CONDITIONAL')
   if(!unresolvedNativeCondition && !acceptsStudio(port,source))fail('Inkompatible Verbindung: '+(port.name||port.id))
   if(!isScript(row.node)&&!isProgram(row.node)&&isScript(source.node))fail('Laufzeitabhängige Skriptwerte können keine statische Geometrie speisen')
   visit(source.node.id)
  }
  active.delete(id);done.add(id)
 }
 for(const id of byId.keys())visit(id)
 return document
}
export function selectProgram(document) {
 const root=resultOf(document)
 if(isProgram(root))return document
 return markStudio({...document,graph:{...document.graph,nodes:document.graph.nodes.map(n=>n.id===root.id?{...n,studioGeometryResult:clone(root),kind:'RESULT',resultType:'PROGRAM',resultMode:'VALUE',resultSource:root.studioProgramSource||document.studio?.programSource||'',inputs:[]}:n)}})
}
export function leaveProgram(document) {
 if(!isProgram(resultOf(document)))return document
 const projected=geometryDocument(document)
 return markStudio({...projected,studio:{schema:1,...document.studio},graph:{...projected.graph,nodes:[...projected.graph.nodes.map(n=>n.id===resultOf(document).id?{...n,studioProgramSource:resultOf(document).resultSource||''}:n),...document.graph.nodes.filter(isScript)],nodeGroups:document.graph.nodeGroups}})
}

// Only reachable SCRIPT nodes are lowered. Shared static values are evaluated
// by the pinned Kotlin evaluator, preserving its overflow/division/unit rules.
export const sharedValueForPack=(document,library,id)=>native.sharedGraphValue(geometryDocument(document),library,id)

export function luaProjection(document,library={forms:{},modules:{}},selected='') {
 validateStudio(document)
 const entries=new Map(studioEntries(document).map(r=>[r.node.id,r])),root=resultOf(document)
 const selectedEntry=selected&&entries.get(selected)
 const target=selectedEntry&&isScript(selectedEntry.node)?selectedEntry.node.id:isProgram(root)?root.resultSource:''
 if(!target)fail('Skript am Ergebnisknoten verbinden')
 const nodes=[],edges=[],seen=new Set(),reserved=new Set(document.graph.nodes.map(n=>n.id))
 const fresh=prefix=>{let id=prefix;while(reserved.has(id))id+='_';reserved.add(id);return id}
 const literal=(id,type,value)=>({id,kind:type,x:0,y:0,params:{value}})
 const visit=id=>{
  if(seen.has(id))return;seen.add(id)
  const entry=entries.get(id);if(!entry)fail('Fehlende Skriptquelle: '+id)
  const n=entry.node
  if(isScript(n)) {
   nodes.push({...n,kind:n.kind.slice(4)})
   for(const p of entry.ports)if(p.source){visit(p.source);edges.push({from:p.source,to:id,port:p.id})}
  } else {
   if(!['INT','COUNT','BOOLEAN','POSITION'].includes(entry.outputType))fail('Dieser Geometriewert kann nicht als Lua-Wert verwendet werden: '+entry.outputType)
   const result=sharedValueForPack(document,library,id)
   if(result.type==='POSITION') {
    nodes.push({id,kind:'POSITION',x:n.x,y:n.y,params:{}})
    for(const axis of ['x','y','z']){const part=fresh(id+'_'+axis);nodes.push(literal(part,'INT',result.value[axis]));edges.push({from:part,to:id,port:axis})}
   }else nodes.push(literal(id,result.type,result.value))
  }
 }
 visit(target)
 let source=target
 if(entries.get(target).outputType!=='SCRIPT') {
  source=fresh('__studio_preview');nodes.push({id:source,kind:'PRINT',x:0,y:0,params:{}});edges.push({from:target,to:source,port:'value'})
 }
 const result=fresh('__studio_result');nodes.push({id:result,kind:'RESULT',x:root.x,y:root.y,params:{}});edges.push({from:source,to:result,port:'body'})
 return {format:'graphstudio.declarative-lua',schema:1,id:document.id||'graph',name:document.name,nodes,edges}
}
export const compileStudio=(document,library,selected,resolve)=>{
 if(document.studio?.luaSource || isLuaSyntax(document.graph.nodes.find(node=>node.id===selected))) {
  return exportLuaSyntax(document,{selected,resolve})
 }
 return compile(luaProjection(document,library,selected))
}

export function importLuaProjectCard(source) {
 const base=native.starterCard()
 const backup={...resultOf(base),x:960,y:0}
 const program={...backup,studioGeometryResult:backup,resultType:'PROGRAM',resultMode:'VALUE',
  luaOutput:source.source.output,resultSource:source.rootId,inputs:[]}
 return validateStudio(markStudio({...base,id:source.id,name:source.name,
  studio:{schema:1,luaSource:source.source},
  graph:{...base.graph,nodes:[base.graph.nodes.find(node=>node.id==='empty_wall'),...source.graphNodes,program]}}))
}

export function importScript(graph) {
 validateGraph(graph,{draft:true})
 const base=native.starterCard(),root=graph.nodes.find(n=>n.kind==='RESULT')
 const backup={...resultOf(base),id:root.id,x:root.x,y:root.y}
 const nativeNodes=[base.graph.nodes.find(n=>n.id==='empty_wall')],scripts=[]
 const used=new Set(graph.nodes.map(n=>n.id))
 if(used.has('empty_wall'))nativeNodes[0]={...nativeNodes[0],id:'__studio_empty_wall'}
 for(const n of graph.nodes) {
  if(n.kind==='RESULT')continue
  if(shared.has(n.kind)) {
   const value={...native.newNode(true,n.kind,n.id,n.x,n.y,true)}
   if(n.kind==='BOOLEAN')value.booleanValue=n.params.value
   else if(n.kind==='POSITION') {value.translation=Object.fromEntries(['x','y','z'].map(a=>[a,n.params[a]??0]));value.inputs=['','','']}
   else value.countValue=n.params.value
   nativeNodes.push(value)
  }else scripts.push({...n,kind:'LUA_'+n.kind,name:'',inputs:[],scriptInputs:{}})
 }
 const program={...backup,studioGeometryResult:backup,resultType:'PROGRAM',resultMode:'VALUE',resultSource:'',inputs:[]}
 for(const edge of graph.edges) {
  const target=graph.nodes.find(n=>n.id===edge.to)
  if(target.kind==='RESULT')program.resultSource=edge.from
  else if(target.kind==='POSITION')nativeNodes.find(n=>n.id===edge.to).inputs[['x','y','z'].indexOf(edge.port)]=edge.from
  else scripts.find(n=>n.id===edge.to).scriptInputs[edge.port]=edge.from
 }
 return validateStudio(markStudio({...base,id:graph.id,name:graph.name,studio:{schema:1,geometryResult:backup},graph:{...base.graph,nodes:[...nativeNodes,...scripts,program]}}))
}
export function exportGeometry(document) {
 if(isProgram(resultOf(document)))fail('Für Geometrie-JSON zuerst einen Geometrie-Ergebnistyp wählen')
 return native.exportDocument(true,geometryDocument(document))
}
