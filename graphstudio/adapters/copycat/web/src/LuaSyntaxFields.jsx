import {syntaxErrorParams} from './lua-syntax.js'

const outputLabel={
  LUA_STATEMENT:'Anweisung', LUA_NAME:'Name', LUA_EXPRESSION:'Ausdruck', LUA_PART:'Syntaxelement',
  LUA_BLOCK:'Block', LUA_CHUNK:'Datei', LUA_LINK:'Graphreferenz'
}

export function LuaSyntaxFields({node,edit,disabled=false,compact=false}) {
  const {params,scriptInputs,libraryReference}=node
  const {ports,pieces,operator,block,inline,output}=params
  if(node.kind==='LUA_SYNTAX_ERROR')return <div className="script-fields nodrag nopan" onPointerDown={e=>e.stopPropagation()}>
    <label>Fehlermeldung<input disabled={disabled} value={params.message}
      onChange={event=>edit({params:syntaxErrorParams(event.target.value,!!ports.length)})}/></label>
    <label><input type="checkbox" checked={!!ports.length} disabled={disabled||!!scriptInputs.condition}
      onChange={event=>edit({params:syntaxErrorParams(params.message,event.target.checked)})}/> Bedingung verbinden</label>
    {!compact&&<small>{ports.length?'Einen Lua-Ausdruck wie Eingang < 2 verbinden.':'Die Anweisung bricht das Skript beim Ausführen ab.'}</small>}
  </div>
  const patch=(values,label)=>edit({
    params:{...params,...values},
    ...(label!==undefined && node.name.includes(' · ') ? {name:node.name.split(' · ')[0]+' · '+label} : {})
  })
  const editPiece=(index,value)=>{
    if(pieces[index]===value)return
    const next=[...pieces];next[index]=value
    const display=value.replace(/\s+/g,' ')
    patch({pieces:next},ports.length ? undefined : display.length>36 ? display.slice(0,35)+'…' : display)
  }
  if(inline || output==='LUA_LINK')return compact ? null : <p className="hint">
    {inline ? 'Diese Definition wird aus ihrem eigenen Graphen in den Lua-Export eingesetzt.' : 'Diese Referenz öffnet die importierte Definition.'}
  </p>
  const leaf=!ports.length && !block
  if(compact && !leaf)return null
  const move=(index,delta)=>{
    const a=ports[index].id,b=ports[index+delta].id,inputs={...scriptInputs}
    const first=inputs[a],second=inputs[b]
    if(second)inputs[a]=second
    else delete inputs[a]
    if(first)inputs[b]=first
    else delete inputs[b]
    edit({scriptInputs:inputs})
  }
  const remove=index=>{
    const {id}=ports[index]
    const next=[...pieces]
    next.splice(index,2,next[index]+next[index+1])
    edit({params:{...params,ports:ports.filter(port=>port.id!==id),pieces:next},
      scriptInputs:Object.fromEntries(Object.entries(scriptInputs).filter(([port])=>port!==id))})
  }
  const append=()=>{
    const id='lua_'+crypto.randomUUID().slice(0,20)
    patch({ports:[...ports,{id,label:'Anweisung '+(ports.length+1),type:'LUA_STATEMENT',optional:true}],
      pieces:[...pieces.slice(0,-1),pieces.at(-1)+'\n','\n']})
  }
  const field=(label,value,commit,rows=1)=><label>{label}<textarea key={value} aria-label={label}
    rows={rows} defaultValue={value} spellCheck={false} disabled={disabled}
    onBlur={event=>commit(event.target.value)} onKeyDown={event=>{
      if(event.key==='Escape'){event.currentTarget.value=value;event.currentTarget.blur()}
      if(event.key==='Enter' && (event.ctrlKey || event.metaKey))event.currentTarget.blur()
    }}/></label>
  return <div className="script-fields lua-syntax-fields nodrag nopan" onPointerDown={event=>event.stopPropagation()}>
    {leaf && field(outputLabel[output] || 'Lua-Wert',pieces[0],value=>editPiece(0,value),compact?1:Math.min(5,pieces[0].split('\n').length))}
    {!compact && operator && field('Lua-Operator',pieces[operator.index].slice(operator.offset,operator.offset+operator.length),value=>{
      const op=value.trim()
      if(!op || /\s/.test(op))return
      patch({operator:{...operator,length:op.length},pieces:pieces.map((piece,index)=>index===operator.index
        ? piece.slice(0,operator.offset)+op+piece.slice(operator.offset+operator.length) : piece)},op)
    })}
    {!compact && libraryReference && <small>Ziel beim Import ermittelt</small>}
    {!compact && block && <>
      <div className="script-sequence">{ports.map((port,index)=><div className="script-sequence-row" key={port.id}>
        <span>Anweisung {index+1}</span>
        <button type="button" disabled={disabled || index===0} aria-label={'Anweisung '+(index+1)+' nach oben'} onClick={()=>move(index,-1)}>↑</button>
        <button type="button" disabled={disabled || index===ports.length-1} aria-label={'Anweisung '+(index+1)+' nach unten'} onClick={()=>move(index,1)}>↓</button>
        <button type="button" disabled={disabled} aria-label={'Anweisung '+(index+1)+' entfernen'} onClick={()=>remove(index)}>×</button>
      </div>)}</div>
      <button type="button" disabled={disabled || ports.length>=64} onClick={append}>+ Anweisungseingang</button>
    </>}
    {!compact && !leaf && !block && <details>
      <summary>Syntax zwischen den Eingängen</summary>
      {pieces.map((piece,index)=><div key={index}>{field(index===0?'Vor dem ersten Eingang':
        index===ports.length?'Nach dem letzten Eingang':'Nach „'+ports[index-1].label+'“',piece,value=>{
          if(operator?.index===index) {
            if(piece===value)return
            patch({pieces:pieces.map((part,at)=>at===index?value:part),operator:null})
          } else editPiece(index,value)
        },Math.min(5,piece.split('\n').length))}</div>)}
    </details>}
  </div>
}
