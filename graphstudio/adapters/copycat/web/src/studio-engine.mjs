// All editor operations pass through this boundary. The native kernel never
// receives Lua enums; native edits are merged into the complete browser card.
import * as native from './generated/engine.mjs'
import {isStudio,isScript,isCheck,isStudioNode,checkArguments,hasScriptPort,isSublevel,resultOf,markStudio,geometryDocument,restoreGeometry,mergeGraph,scriptEntry,studioEntries,validateStudio,newScriptNode,scriptKinds,scriptDefinition,selectProgram,leaveProgram,compileStudio} from './studio-graph.js'
export * from './generated/engine.mjs'
const graphCall=(name,index)=> (...args)=>{const doc=args[index];if(!isStudio(doc))return native[name](...args);args[index]=geometryDocument(doc);return mergeGraph(doc,native[name](...args))}
const readCall=(name,index)=> (...args)=>{args[index]=geometryDocument(args[index]);return native[name](...args)}
const adapterKinds=[...scriptKinds,'ERROR']
export const graphModels=()=>{const m=native.graphModels();return {...m,building:[...m.building,...adapterKinds],cardTypes:[...m.cardTypes,'PROGRAM','SUBLEVEL'],nodeProperties:{...m.nodeProperties,building:{...m.nodeProperties.building,...Object.fromEntries(adapterKinds.map(k=>[k,{available:true,commutativeAssociative:false,min:0,max:64}]))}}}}
export const newNode=(building,kind,id,x,y,explicit)=>kind==='ERROR'
 ? {id,kind,x,y,name:'',inputs:[],scriptInputs:{},message:''}
 : kind.startsWith('LUA_')?newScriptNode(kind,id,x,y):native.newNode(building,kind,id,x,y,explicit)
export const authoringBuildingNode=n=>isStudioNode(n)?n:native.authoringBuildingNode(n)
export const inspectGraph=(building,document)=>isStudio(document)?studioEntries(document):native.inspectGraph(building,document)
export const describeNode=(building,document,id)=>{const n=document.graph.nodes.find(n=>n.id===id);return isStudioNode(n)||hasScriptPort(n)?scriptEntry(n):native.describeNode(building,geometryDocument(document),id)}
export const normalizeDocument=(building,doc)=>isStudio(doc)?restoreGeometry(validateStudio(doc),native.normalizeDocument(building,geometryDocument(doc))):native.normalizeDocument(building,doc)
export const exportDocument=(building,doc)=>isStudio(doc)?restoreGeometry(validateStudio(doc),native.exportDocument(building,geometryDocument(doc))):native.exportDocument(building,doc)
export function replaceGraphNodes(building,document,nodes) {
 const candidate=nodes.some(n=>isStudioNode(n)||hasScriptPort(n))?markStudio({...document,graph:{...document.graph,nodes}}):{...document,graph:{...document.graph,nodes}}
 if(!isStudio(candidate))return native.replaceGraphNodes(building,document,nodes)
 const projected=geometryDocument(candidate),graph=native.replaceGraphNodes(building,projected,projected.graph.nodes)
 return restoreGeometry(candidate,{...projected,graph}).graph
}
export function editInspectorNode(building,doc,node) {
 if(isStudioNode(node))return validateStudio(markStudio({...doc,graph:{...doc.graph,nodes:doc.graph.nodes.map(n=>n.id===node.id?node:n)}})).graph
 if(!isStudio(doc))return native.editInspectorNode(building,doc,node)
 return mergeGraph(doc,native.editInspectorNode(building,geometryDocument(doc),node))
}
export function applyGraphDiagram(building,doc,layout,wires) {
 if(!isStudio(doc))return native.applyGraphDiagram(building,doc,layout,wires)
 const ids=new Set(layout.map(n=>n.id))
 let candidate={...doc,graph:{...doc.graph,nodes:layout.map(n=>isStudioNode(n)?{...n,scriptInputs:Object.fromEntries(wires.filter(w=>w.target===n.id).map(w=>[w.port,w.source]))}:hasScriptPort(n)?{...n,resultSource:wires.find(w=>w.target===n.id&&w.port==='resultSource')?.source||''}:n),nodeGroups:(doc.graph.nodeGroups||[]).map(g=>({...g,nodes:g.nodes.filter(id=>ids.has(id))})).filter(g=>g.nodes.length)}}
 // Validate sources/types before calling native rewiring, which knows only the
 // geometry projection. Never silently detach a runtime-to-geometry connection.
 const rows=studioEntries(doc),known=new Map(rows.map(r=>[r.node.id,r]))
 for(const wire of wires) {
  const source=known.get(wire.source),target=known.get(wire.target),port=target?.ports.find(p=>p.id===wire.port)
  if(!ids.has(wire.source)||!ids.has(wire.target)||!source||!port)throw new Error('Unbekannter Anschluss')
  if(isCheck(source.node))throw new Error('Der Fehlerknoten hat keinen Ausgang')
  if(!isScript(target.node)&&!hasScriptPort(target.node)&&isScript(source.node))throw new Error('Laufzeitabhängige Skriptwerte können keine statische Geometrie speisen')
 }
 const projected=geometryDocument(candidate),nativeIds=new Set(projected.graph.nodes.map(n=>n.id)),root=resultOf(candidate)
 const nativeWires=wires.filter(w=>nativeIds.has(w.source)&&nativeIds.has(w.target)&&!(hasScriptPort(root)&&w.target===root.id))
 if(hasScriptPort(root)) {
  const inactive=native.inspectGraph(building,projected).find(r=>r.node.id===root.id)
  for(const port of inactive.ports)if(port.source&&nativeIds.has(port.source))nativeWires.push({source:port.source,target:root.id,port:port.id})
 }
 candidate=restoreGeometry(candidate,{...projected,graph:native.applyGraphDiagram(building,projected,projected.graph.nodes,nativeWires)})
 return validateStudio(candidate).graph
}
export function configureGraphProgram(doc,id,field,value) {
 if(field==='resultType'&&['PROGRAM','SUBLEVEL'].includes(value))return selectProgram(doc,value).graph
 if(hasScriptPort(doc.graph.nodes.find(n=>n.id===id))) {
  if(field!=='resultType')throw new Error('Lua-Programme übernehmen einen verbundenen Skriptwert')
  const restored=leaveProgram(doc),projected=geometryDocument(restored)
  const changed=native.configureGraphProgram(projected,id,field,value)
  return restoreGeometry(restored,{...projected,graph:changed}).graph
 }
 return graphCall('configureGraphProgram',0)(doc,id,field,value)
}
export const editGraphInputs=(building,doc,id,order)=>{
 const n=doc.graph.nodes.find(n=>n.id===id)
 if(isScript(n)&&scriptDefinition(n).variadic) {
  const slots=order.map(i=>i<0?'action_'+crypto.randomUUID().replaceAll('-',''):n.slots[i])
  return {...doc.graph,nodes:doc.graph.nodes.map(node=>node.id===id?{...node,slots,scriptInputs:Object.fromEntries(Object.entries(node.scriptInputs).filter(([id])=>slots.includes(id)))}:node)}
 }
 return graphCall('editGraphInputs',1)(building,doc,id,order)
}
export function duplicateGraph(building,doc,ids,copies) {
 if(!isStudio(doc))return native.duplicateGraph(building,doc,ids,copies)
 const mapping=Object.fromEntries(ids.map((id,i)=>[id,copies[i]])),byId=new Map(doc.graph.nodes.map(n=>[n.id,n]))
 const nativeIds=ids.filter(id=>!isStudioNode(byId.get(id))),projected=geometryDocument(doc)
 let result=nativeIds.length?restoreGeometry(doc,native.duplicateGraph(building,projected,nativeIds,nativeIds.map(id=>mapping[id]))):doc
 const scripts=ids.filter(id=>isStudioNode(byId.get(id))).map(id=>({...structuredClone(byId.get(id)),id:mapping[id],x:byId.get(id).x+30,y:byId.get(id).y+30,scriptInputs:Object.fromEntries(Object.entries(byId.get(id).scriptInputs).map(([p,source])=>[p,mapping[source]||source]))}))
 return {...result,graph:{...result.graph,nodes:[...result.graph.nodes,...scripts]}}
}
export const remapBuildingReferences=(node,ids)=>isStudioNode(node)?{...node,scriptInputs:Object.fromEntries(Object.entries(node.scriptInputs).map(([p,id])=>[p,ids[id]||'']))}:native.remapBuildingReferences(node,ids)
export const promoteNumberGraph=graphCall('promoteNumberGraph',1)
export const orderGraphParameters=graphCall('orderGraphParameters',0)
export const importGraphInterface=graphCall('importGraphInterface',0)
export const graphParameters=readCall('graphParameters',0)
export const previewGraph=(building,doc,library,selected,...rest)=>{const n=doc.graph?.nodes.find(n=>n.id===selected)
 if(building&&doc.graph?.nodes.some(isCheck)){
  checkArguments(doc,library,selected)
  if(isCheck(n))return {count:0,raw:0,meshes:[],value:n.scriptInputs.condition?'Prüfung bestanden':'Bedingung offen'}
 }
 if(isSublevel(resultOf(doc))&&(!selected||isSublevel(n)))return {count:0,raw:0,meshes:[],value:doc.studio?.sublevel?.name||'Sublevel'};if(isScript(n)||hasScriptPort(resultOf(doc))&&(!selected||hasScriptPort(n)))return {count:0,raw:0,meshes:[],value:compileStudio(doc,library,isScript(n)?selected:'')};return native.previewGraph(building,geometryDocument(doc),library,selected,...rest)}
export const areaGraph=readCall('areaGraph',0)
export const arrangementGraph=readCall('arrangementGraph',0)
export const inspectorContext=readCall('inspectorContext',0)
export const groupInterfaceContext=readCall('groupInterfaceContext',1)
export const editGroupInterface=graphCall('editGroupInterface',1)
export const transformDiagnostics=readCall('transformDiagnostics',1)
export const roofEdgeModel=readCall('roofEdgeModel',0)
export const roofDormerModel=readCall('roofDormerModel',0)
export const cardForm=readCall('cardForm',0)
export function editNativeGroup(building,doc,action,id,name,selection) {
 const group=doc.graph.nodeGroups?.find(g=>g.id===id)
 if(selection.some(id=>isStudioNode(doc.graph.nodes.find(n=>n.id===id)))||group?.studio) {
  let groups=doc.graph.nodeGroups||[]
  if(action==='create')groups=[...groups,{id:crypto.randomUUID(),name,nodes:selection,studio:true}]
  else if(action==='ungroup')groups=groups.filter(g=>g.id!==id)
  else if(action==='rename')groups=groups.map(g=>g.id===id?{...g,name}:g)
  else throw new Error('Diese gemischte Gruppe über die gemeinsame Graphkarte bearbeiten')
  return {...doc.graph,nodeGroups:groups}
 }
 return graphCall('editNativeGroup',1)(building,doc,action,id,name,selection)
}
