import {isLuaSyntax} from './lua-syntax.js'
import {LuaSyntaxFields} from './LuaSyntaxFields.jsx'
import { IconSelect } from './IconSelect.jsx'
import { redstoneSides } from './lua-graph.mjs'
import { scriptDefinition, scriptPorts, isScript } from './studio-graph.js'

const extraConditionPorts = ['both', 'condition2', 'secondOnly']

export function ScriptFields({node,edit,disabled=false,compact=false}) {
  if(!isScript(node))return null
  if(isLuaSyntax(node))return <LuaSyntaxFields {...{node,edit,disabled,compact}}/>
  const definition=scriptDefinition(node)
  const setParam=(id,value)=>edit({params:{...node.params,[id]:value}})
  const field=(id,label,type,value)=>{
    const numeric=['NUMBER','INT','COUNT'].includes(type)
    return <label key={id}>{label}{type==='BOOLEAN'
      ? <input disabled={disabled} type="checkbox" checked={!!value} onChange={event=>setParam(id,event.target.checked)}/>
      : <input disabled={disabled} type={numeric?'number':'text'} step={type==='NUMBER'?'any':1}
          min={type==='COUNT'?0:undefined} value={value??''} onChange={event=>{
            const value=numeric?event.target.valueAsNumber:event.target.value
            if(!numeric || Number.isFinite(value))setParam(id,value)
          }}/>}</label>
  }
  const twoConditions=node.params.twoConditions===true
  const extraConnected=extraConditionPorts.some(port=>node.scriptInputs?.[port])
  const changeConditions=event=>{
    const expanded=event.target.value==='two'
    const scriptInputs=expanded ? node.scriptInputs : Object.fromEntries(
      Object.entries(node.scriptInputs || {}).filter(([port])=>!extraConditionPorts.includes(port))
    )
    edit({params:{...node.params,twoConditions:expanded},scriptInputs})
  }
  const moveSlot=(index,delta)=>{
    const slots=[...node.slots]
    const [slot]=slots.splice(index,1)
    slots.splice(index+delta,0,slot)
    edit({slots})
  }
  const removeSlot=slot=>edit({
    slots:node.slots.filter(id=>id!==slot),
    scriptInputs:Object.fromEntries(Object.entries(node.scriptInputs).filter(([id])=>id!==slot))
  })
  return <div className="script-fields nodrag nopan" onPointerDown={event=>event.stopPropagation()}>
    {node.kind==='LUA_IF' && <label>Wechsler
      <IconSelect domain="conditionCount" aria-label="Wechsler" value={twoConditions?'two':'one'} disabled={disabled} onChange={changeConditions}>
        <option value="one" disabled={extraConnected}>Eine Bedingung</option>
        <option value="two">Zwei Bedingungen</option>
      </IconSelect>
      {extraConnected && <small>Zum Wechsel zuerst die zusätzlichen Verbindungen trennen.</small>}
    </label>}
    {node.kind==='LUA_SIDE'
      ? <label>Seite<IconSelect domain="redstoneSide" aria-label="Seite" value={node.params.value} disabled={disabled} onChange={event=>setParam('value',event.target.value)}>
        {redstoneSides.map(([side,label])=><option key={side} value={side}>{label}</option>)}
      </IconSelect></label>
      : definition.literal && field('value','Wert',definition.output,node.params.value)}
    {scriptPorts(node).filter(port=>port.type!=='SCRIPT' && !node.scriptInputs?.[port.id])
      .map(port=>field(port.id,port.label,port.type,node.params[port.id]??port.value))}
    {definition.variadic && <>
      <p className="hint">Aktionen werden in der Reihenfolge dieser Eingänge ausgeführt.</p>
      <div className="script-sequence">
        {node.slots.map((slot,index)=><div className="script-sequence-row" key={slot}>
          <span>Aktion {index+1}</span>
          <button type="button" disabled={disabled || index===0} aria-label={`Aktion ${index+1} nach oben`} onClick={()=>moveSlot(index,-1)}>↑</button>
          <button type="button" disabled={disabled || index===node.slots.length-1} aria-label={`Aktion ${index+1} nach unten`} onClick={()=>moveSlot(index,1)}>↓</button>
          <button type="button" disabled={disabled || node.slots.length===1} aria-label={`Aktion ${index+1} entfernen`} title="Aktion entfernen" onClick={()=>removeSlot(slot)}>×</button>
        </div>)}
      </div>
      <button type="button" disabled={disabled || node.slots.length>=64} onClick={()=>edit({slots:[...node.slots,'action_'+crypto.randomUUID().replaceAll('-','')]})}>+ Aktion</button>
    </>}
  </div>
}
