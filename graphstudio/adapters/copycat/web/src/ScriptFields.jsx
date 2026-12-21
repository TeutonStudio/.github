import {isLuaSyntax} from './lua-syntax.js'
import {LuaSyntaxFields} from './LuaSyntaxFields.jsx'
import { IconSelect } from './IconSelect.jsx'
import {aeroCall} from './aeroworks-catalog.mjs'
import { redstoneSides } from './lua-graph.mjs'
import { scriptDefinition, scriptPorts, isScript } from './studio-graph.js'

const extraConditionPorts = ['both', 'condition2', 'secondOnly']

export function ScriptFields({node,edit,disabled=false,compact=false}) {
  if(!isScript(node))return null
  if(isLuaSyntax(node))return <LuaSyntaxFields {...{node,edit,disabled,compact}}/>
  const definition=scriptDefinition(node)
  const setParam=(id,value)=>edit({params:{...node.params,[id]:value}})
  const field=(id,label,type,value,optional=false)=>{
    if(id==='arg_1' && (api?.method==='showSvg' || api?.method==='showText')){
      const svg=api.method==='showSvg'
      return <div key={id}>
        <label>{label}<textarea rows={compact?2:4} disabled={disabled} value={value??''}
          style={{width:'100%',resize:'vertical'}} onChange={event=>setParam(id,event.target.value)}/></label>
        {svg && <label>SVG laden<input type="file" accept=".svg,image/svg+xml" disabled={disabled}
          onChange={async event=>{
            const input=event.currentTarget,file=input.files?.[0]
            if(!file)return
            input.value=''
            input.setCustomValidity('')
            if(file.size>16384){input.setCustomValidity('SVG darf höchstens 16 KiB groß sein.');input.reportValidity();return}
            const source=await file.text()
            if(!/<svg[\s>]/.test(source)){input.setCustomValidity('SVG-Element fehlt.');input.reportValidity();return}
            setParam(id,source)
          }}/></label>}
      </div>
    }
    if(type.startsWith('RESULT_OF:') || type==='HANDLE')return <small key={id}>{label} verbinden</small>
    if(type.includes('TABLE'))return <label key={id}>{label}
      <input type="text" defaultValue={value===undefined?'':JSON.stringify(value)} placeholder="JSON-Tabelle"
        disabled={disabled} onBlur={event=>{
          const raw=event.target.value.trim()
          if(!raw){setParam(id,undefined);return}
          try{const parsed=JSON.parse(raw);event.target.setCustomValidity('');setParam(id,parsed)}
          catch{event.target.setCustomValidity('Gültige JSON-Tabelle erwartet');event.target.reportValidity()}
        }}/></label>
    if(type.includes('|'))return <label key={id}>{label}
      <input type="text" value={value??''} disabled={disabled} placeholder={type}
        onChange={event=>{const raw=event.target.value;setParam(id,raw===''?undefined:/^-?\d+$/.test(raw)?Number(raw):raw)}}/></label>
    if(type==='BOOLEAN' && optional)return <label key={id}>{label}<IconSelect domain="luaOptionalBoolean" disabled={disabled}
      value={value===undefined?'':String(value)} onChange={event=>setParam(id,event.target.value===''?undefined:event.target.value==='true')}>
      <option value="">Standard</option><option value="true">Wahr</option><option value="false">Falsch</option>
    </IconSelect></label>
    const numeric=['NUMBER','INT','COUNT'].includes(type)
    return <label key={id}>{label}{type==='BOOLEAN'
      ? <input disabled={disabled} type="checkbox" checked={!!value} onChange={event=>setParam(id,event.target.checked)}/>
      : <input disabled={disabled} type={numeric?'number':'text'} step={type==='NUMBER'?'any':1}
          min={type==='COUNT'?0:undefined} value={value??''} onChange={event=>{
            const value=numeric?event.target.valueAsNumber:event.target.value
            if(optional && event.target.value==='')setParam(id,undefined)
            else if(!numeric || Number.isFinite(value))setParam(id,value)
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
  const api=aeroCall(node.kind.slice(4))
  // Keep the main content editable on the graph. The inspector always
  // exposes every field, including bounds and optional state keys.
  const panelCard=compact && api?.context==='touchdisplay' &&
    ['showText','showSvg','showTrend','showAlarm','touchButton'].includes(api.method)
  const showField=port=>!panelCard || ['text','svg','label','samples'].includes(api.arguments[Number(port.id.slice(4))]?.name)
  return <div className="script-fields nodrag nopan" onPointerDown={event=>event.stopPropagation()}>
    {node.kind==='LUA_ADDON_CALL' && (!node.params.commit || node.params.dynamicArguments) && <>
      <label>Zugriff<IconSelect domain="luaReceiver" value={node.params.receiver} disabled={disabled || !!node.scriptInputs.address} onChange={event=>edit({params:{...node.params,receiver:event.target.value,api:'api'}})}>
        <option value="peripheral">Peripheral-Adresse</option><option value="nickname">TeutonLib-Spitzname</option>
        <option value="global">Globale API</option><option value="module">Lua-Modul</option>
      </IconSelect></label>
      {['global','module'].includes(node.params.receiver) && field('api','API oder Modul','STRING',node.params.api)}
      {field('method','Lua-Methode','STRING',node.params.method)}
      <label>Ergebnis<IconSelect domain="type" value={node.params.output} disabled={disabled} onChange={event=>setParam('output',event.target.value)}>
        <option value="SCRIPT">Aktion</option><option value="ANY">Wert</option><option value="NUMBER">Zahl</option>
        <option value="BOOLEAN">Boolean</option><option value="STRING">Text</option>
      </IconSelect></label>
      <button type="button" disabled={disabled || node.params.arguments.length>=32} onClick={()=>setParam('arguments',[
        ...node.params.arguments,{name:'Argument '+(node.params.arguments.length+1),type:'ANY'},
      ])}>+ Argument</button>
      {node.params.arguments.length>0 && <button type="button" disabled={disabled || !!node.scriptInputs['arg_'+(node.params.arguments.length-1)]}
        onClick={()=>setParam('arguments',node.params.arguments.slice(0,-1))}>Letztes Argument entfernen</button>}
    </>}
    {api?.global && <label>Lua-Zugriff<IconSelect domain="luaReceiver" disabled={disabled} value={node.params.global?'global':'module'}
      onChange={event=>setParam('global',event.target.value==='global')}>
      <option value="module">require</option><option value="global">Global ({api.global})</option>
    </IconSelect></label>}
    {!panelCard && definition.description && <small>{definition.description}</small>}
    {definition.requirements?.length>1 && <small>Benötigt {definition.requirements.slice(1).join(', ')}</small>}
    {node.kind==='LUA_IF'  && <label>Wechsler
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
      : definition.literal && definition.output!=='NIL' && field('value','Wert',definition.output,node.params.value)}
    {scriptPorts(node).filter(port=>port.type!=='SCRIPT' && !node.scriptInputs?.[port.id] && showField(port))
      .map(port=>field(port.id,port.label,port.type,node.params[port.id]??port.value,port.optional))}
    {panelCard && <small>Position und Größe im Inspektor</small>}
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
