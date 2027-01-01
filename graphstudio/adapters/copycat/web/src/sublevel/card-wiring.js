import {applyWires,connections,inspect,model,position,promoteNumbers,replaceNodes} from '../model.js'
import {newNode} from '../studio-engine.mjs'
import {acceptsValue} from '../value-compatibility.js'
import {graphLayout} from './block-graph.js'
import {isPart,partId,localId,setCardInput,cardInputs,projectOnCard} from './workbench.js'

// Expose plain counts to the same type checks as a card number. Expressions
// depend on the local environment and must never turn into frozen literals.
export function countEntries(project){
  return project.nodes.filter(n=>n.kind==='COUNT'&&Number.isInteger(n.count)&&n.count>=0&&n.count<=2147483647)
    .map(n=>({node:{id:partId(n.id),kind:'COUNT',name:n.label||'Anzahl '+n.count+' · '+n.id},outputType:'COUNT'}))
}

// Move a shared literal to the card on the first cross-graph wire. Retarget
// ALL rows in the same edit, so there is only one editable value and one undo.
export function connectCount(card,source,targets){
  const project=structuredClone(projectOnCard(card.studio.sublevel,card.graph.nodes))
  const entry=countEntries(project).find(e=>e.node.id===source)
  if(!entry||!targets.length)throw Error('Eine ganze Anzahl für die Graphkarte eingeben')
  const count=project.nodes.find(n=>n.id===localId(source))
  const at=count.xy||graphLayout(project)[count.id]
  const next=promoteNumbers('building',card)
  if(next.graph.nodes.length>=model.buildingNodes)throw Error('Knotenlimit der Graphkarte erreicht.')
  const taken=new Set([...next.graph.nodes,...(next.graph.nodeGroups||[])].map(n=>n.id))
  const id=taken.has(count.id)?'node_'+crypto.randomUUID().slice(0,13):count.id
  const number={...newNode(true,'COUNT',id,position(at.x),position(at.y),true),name:count.label||'',countValue:count.count}
  project.nodes=project.nodes.filter(n=>n!==count)
  for(const n of project.nodes)if(n.inputs?.count===count.id)setCardInput(n,'count',id)
  const numericTargets=targets.filter(t=>!isPart(t.target))
  for(const {target,port} of targets){
    if(!isPart(target))continue
    const call=project.nodes.find(n=>n.id===localId(target))
    if(!call?.call||!cardInputs(call,project).some(p=>p.id===port))throw Error('Ungültiger Zahleneingang')
    setCardInput(call,port,id)
  }
  const updated=replaceNodes({...next,studio:{...next.studio,sublevel:project}},[...next.graph.nodes,number])
  const entries=inspect('building',updated)
  const wires=connections(entries).filter(w=>!numericTargets.some(t=>w.target===t.target&&w.port===t.port))
  for(const {target,port} of numericTargets){
    const input=entries.find(e=>e.node.id===target)?.ports.find(p=>p.id===port)
    if(!acceptsValue(input,entry))throw Error('Der Eingang nimmt keine Anzahl an')
    wires.push({source:id,target,port})
  }
  return {document:applyWires('building',updated,entries,wires),id}
}

// Folded references expose member IDs as handles on a single canvas node.
export function cardSources(entries,groups=[]){
  const owners=new Map(groups.flatMap(g=>g.nodes.map(id=>[id,g])))
  return entries.flatMap(entry=>{
    const {node,outputType}=entry
    if(node.resultType||node.kind.startsWith('LUA_')||!['INT','COUNT','BOOLEAN'].includes(outputType))return []
    const group=owners.get(node.id)
    const outlet=group?.outputs.find(o=>o.id===node.id)
    if(group&&!outlet)return []
    return [{...entry,source:group?.id||node.id,sourceHandle:group?node.id:'out',
      name:group?group.name+' · '+outlet.name:node.name||(node.kind==='COUNT'?'Anzahl '+node.countValue+' · ':'')+node.id}]
  })
}

export function cardSourceFor(connection,project,sources){
  const node=project.nodes.find(n=>n.id===localId(connection.target))
  const port=node&&cardInputs(node,project).find(p=>p.id===connection.targetHandle)
  return port&&sources.find(e=>e.source===connection.source&&e.sourceHandle===connection.sourceHandle&&
    (e.outputType==='BOOLEAN')===!!port.boolean)
}
