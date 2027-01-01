export const conditionName = 'Wenn … dann … sonst'
export const conditionModes = [
  ['CONDITIONAL', 'Wert / Geometrie'],
  ['LUA_IF', 'Skript'],
  ['VEHICLE_BLOCK_IF', 'Sublevel'],
]

export function conditionMode(kind) {
  return conditionModes.find(([type]) => type === kind)?.[1]
}

const geometryConditionPorts = [
  ['1 · B1 und nicht B2', [[1,2]]],
  ['Boolean 1', [[0,1]]],
  ['2 · B1 und B2', [[1,0]]],
  ['Boolean 2', [[1,1],[2,1]]],
  ['3 · Nicht B1 und B2', [[2,0]]],
  ['4 · Weder B1 noch B2', [[2,2]]],
]

// Each four-way geometry switch has an outer conditional and two ordinary
// native conditionals. Only the six external inputs appear on the canvas.
export function geometryConditionView(root, byId) {
  if(!root || root.node.kind!=='CONDITIONAL')return null
  const members=[root,...[0,2].map(slot=>byId.get(root.node.inputs[slot]))]
  if(members.some(entry=>entry?.node.kind!=='CONDITIONAL') || new Set(members).size!==3)return null
  const ports=geometryConditionPorts.map(([name,bindings])=>{
    const targets=bindings.map(([member,slot])=>({target:members[member].node.id,port:'in:'+slot}))
    const [target]=targets
    const port=members[bindings[0][0]].ports.find(port=>port.id===target.port)
    return {...port,id:target.target+'/'+target.port,name,targetNode:target.target,targetPort:target.port,targets}
  })
  return {
    id:root.node.id, name:root.node.name || conditionName, presentation:'geometryCondition',
    nodes:members.map(entry=>entry.node.id), members, ports,
    outputs:[{id:root.node.id,name:'Ausgang',type:root.outputType}],
    position:{x:root.node.x,y:root.node.y}, previewId:root.node.id
  }
}
