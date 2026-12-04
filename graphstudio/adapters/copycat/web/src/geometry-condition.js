import {newNode} from './studio-engine.mjs'
import {inspect,model,position,replaceNodes} from './model.js'
import {geometryConditionView} from './condition-node.js'

export function setGeometryConditionMode(document,id,expanded) {
  const nodes=document.graph.nodes
  const original=nodes.find(node=>node.id===id)
  if(original?.kind!=='CONDITIONAL')throw new Error('Eine bedingte Abbildung auswählen.')
  if(Boolean(original.studioFourWay)===expanded)return document

  if(expanded) {
    if(nodes.length+2>model.buildingNodes)throw new Error('Der Wechsler benötigt zwei freie Knotenplätze.')
    const [first,condition,last]=original.inputs
    const side=(y,inputs)=>({
      ...newNode(true,'CONDITIONAL','branch_'+crypto.randomUUID().slice(0,14),position(original.x-240),position(y),true),
      inputs
    })
    const whenTrue=side(original.y-90,['','',first])
    const whenFalse=side(original.y+90,['','',last])
    const outer={...original,studioFourWay:true,inputs:[whenTrue.id,condition,whenFalse.id]}
    return replaceNodes(document,[...nodes.map(node=>node.id===id?outer:node),whenTrue,whenFalse])
  }

  const byId=new Map(inspect('building',document).map(entry=>[entry.node.id,entry]))
  const view=geometryConditionView(byId.get(id),byId)
  if(!view)throw new Error('Der Wechsler ist unvollständig.')
  if([2,3,4].some(index=>view.ports[index].source))throw new Error('Zum Wechsel zuerst die zusätzlichen Verbindungen trennen.')
  const {studioFourWay,...outer}=original
  outer.inputs=[view.ports[0].source,view.ports[1].source,view.ports[5].source]
  const helpers=new Set(view.nodes.slice(1))
  return replaceNodes(document,nodes.filter(node=>!helpers.has(node.id)).map(node=>node.id===id?outer:node))
}
