import {useLayoutEffect} from 'react'
import {Handle,Position,useUpdateNodeInternals} from '@xyflow/react'
import {catalog,labels} from './catalog.js'
import {portStyle} from '../port-styles.js'
import {operation,output,inputType,sideOutputs,directSide,inputSide,sideHandle,faceOptions,sourceOfSide,leaves,accepts,errorSeverities} from './block-graph.js'
import {socketInputs} from './workbench.js'

export const title=n=>n.label||n.call||operation(n)?.title||catalog[n.block]?.label||n.id
export const colors={Block:'#87e2cc',Seite:'#ffc95b',Anzahl:portStyle('COUNT').color,Boolean:portStyle('BOOLEAN').color}
const name=(node,list)=>title(node)+(list.filter(n=>title(n)===title(node)).length>1?' · '+node.id:'')
export function SideChoice({n,p,def,edit,readOnly}){
  const members=leaves(def,n.inputs.block)
  const source=sourceOfSide(def,n)
  const faces=faceOptions(p,source)
  return <>
    {members.length>1&&<select className="nodrag nowheel" aria-label="Ursprungsblock" value={source?.id||''} disabled={readOnly}
      onChange={e=>{
        const member=e.target.value,selected=members.find(k=>k.id===member)
        const options=faceOptions(p,selected)
        edit({member:member||undefined,side:Object.hasOwn(options,n.side)?n.side:Object.keys(options)[0]||'',index:undefined})
      }}>
      <option value="">Block wählen …</option>
      {members.map(m=><option key={m.id} value={m.id}>{name(m,members)}</option>)}
    </select>}
    <select className="nodrag nowheel" aria-label="Blockseite wählen" value={n.side} disabled={readOnly}
      onChange={e=>edit({side:e.target.value})}>
      {!Object.hasOwn(faces,n.side)&&<option value="">Seite wählen …</option>}
      {Object.entries(faces).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select>
  </>
}

function ConditionValue({n,edit,readOnly}){
  return typeof n.when==='boolean'
    ? <select className="nodrag nowheel nopan sl-condition" aria-label="Bedingung im Knoten" disabled={readOnly}
        value={String(n.when)} onChange={e=>edit({when:e.target.value==='true'})}>
        <option value="true">Wahr</option><option value="false">Falsch</option>
      </select>
    : <input className="nodrag nowheel" aria-label="Bedingung im Knoten" disabled={readOnly}
        value={n.when} placeholder="=Länge > 2" onChange={e=>edit({when:e.target.value})}/>
}

function Socket({kind,id,type,label}){
  const outlet=kind==='Seite'?'Seitenausgang'+(label?' '+label:''):label==='Baugruppe'?'Baugruppenausgang':kind+'ausgang'
  return <Handle id={id} type={type} position={type==='source'?Position.Right:Position.Left}
    style={{background:colors[kind]}} title={label||kind} aria-label={type==='source'?outlet:'Eingang '+(label||kind)}/>
}

export function BlockNode({id,data}){
  const {n,off,bad,at,size,failures,notices,patch,readOnly,def,p}=data
  const op=operation(n),out=output(n)
  const outputLabel=n.kind==='ERROR'?'Baugruppe':out
  const choices=faceOptions(p,n),outlets=sideOutputs(n,p)
  const updateHandles=useUpdateNodeInternals()
  const cardPorts=data.cardPorts||[]
  const signature=outlets.join(':')+'|'+cardPorts.map(p=>p.id).join('|')+'|'+(n.blockCount??2)+'|'+!!n.conditionSource+'|'+out
  useLayoutEffect(()=>{updateHandles(id)},[id,signature,updateHandles])
  const edit=obj=>patch(n.id,obj)
  const count=<input className="nodrag nowheel" disabled={readOnly} aria-label="Anzahl im Knoten" inputMode="numeric"
    value={n.count} onChange={e=>edit({count:/^\d+$/.test(e.target.value)?Number(e.target.value):e.target.value})}/>
  return <div className={'sl-node'+(off&&!bad?' disabled':'')+(bad?' conflict':'')} style={{'--output':colors[out]||'#ff9b8d'}}>
    <small>{op?op.title:n.call?'ƒ  BAUGRUPPE':'BLOCK · '+n.block.split(':')[0]}</small>
    {(!op||n.label)&&<strong>{title(n)}</strong>}
    {!op&&<span>{off?'Inaktiv':at?.join('  ·  ')} {n.repeat!=null?' × '+n.repeat:''}</span>}
    {socketInputs(n,cardPorts).map(({id:key,name:label,type,card,source})=><div key={key} className="sl-socket" style={{color:colors[type]}}>
      <Socket kind={type} type="target" id={key} label={label}/>{label}
      {key==='condition'&&n.kind==='BLOCK_IF'&&!source?<ConditionValue {...{n,edit,readOnly}}/>:
        card?<i>{source?String(data.readValue(source)??'?'):'○'}</i>:
        key==='count'&&!n.inputs.count?(n.countSource?<i>{data.readValue(n.countSource)??'?'}</i>:count):n.inputs[key]?<i>●</i>:<i>○</i>}
    </div>)}
    {n.kind==='BLOCK_IF'&&!cardPorts.length&&<ConditionValue {...{n,edit,readOnly}}/>}
    {n.kind==='BLOCK_SIDE'&&<SideChoice {...{n,p,def,edit,readOnly}}/>}
    {n.kind==='COUNT'&&count}
    {n.kind==='ERROR'&&<>
      {!n.conditionSource&&<input className="nodrag nowheel" disabled={readOnly} aria-label="Fehler wenn" placeholder="=Eingang < 2"
        value={String(n.when)} onChange={e=>edit({when:e.target.value})}/>}
      <input className="nodrag nowheel" disabled={readOnly} aria-label="Fehlermeldung im Knoten" placeholder="Fehlermeldung"
        value={n.message} onChange={e=>edit({message:e.target.value})}/>
    </>}
    {failures?.length>0&&<span className="sl-failure" title={failures.join('\n')}>{failures[0]}</span>}
    {notices?.length>0&&<span className="sl-notice" title={notices.join('\n')}>{notices[0]}</span>}
    {out&&<div className="sl-socket sl-output">
      {op&&out==='Block'&&<span>{size} {size===1?'Block':'Blöcke'}</span>}
      {outputLabel}<Socket kind={out} type="source" id="out" label={outputLabel}/>
    </div>}
    {outlets.map(side=><div key={side} className="sl-socket sl-side-out" style={{color:colors.Seite}}>
      {outlets.length===1?<><span>Seite</span>
        <select className="nodrag nowheel nopan" value={side} aria-label="Seitenausgang" disabled={readOnly}
          onClick={event=>event.stopPropagation()} onChange={event=>data.chooseSide(n.id,event.target.value)}>
          {Object.entries(choices).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></>:<button type="button" className="nodrag nopan" aria-pressed={data.activeSide===side}
        title={'Anbauseite wählen · '+choices[side]} onClick={e=>{e.stopPropagation();data.focus(n.id,side)}}>{choices[side]}</button>}
      <Socket kind="Seite" type="source" id={sideHandle(side)} label={choices[side]}/>
    </div>)}
    {data.linkMode==='main'&&!op&&def.links.some(l=>l.to===n.id)&&
       <Handle type="target" id="aux" position={Position.Left} isConnectable={false}/>}
    {data.linkMode!=='main'&&!op&&<div className="sl-socket sl-aux">
      <Socket kind="Seite" type="target" id="link"/>{data.linkMode==='device'?'Gerät':data.linkMode==='shaft'?'Welle':'Flüssigkeit'}
      <Socket kind="Seite" type="source" id="linkOut"/>
    </div>}
  </div>
}
export function CardChoice({label,value,entries,onChange}){
  return <label>{label}<select value={value?'card:'+value:''} onChange={e=>onChange(e.target.value)}>
    <option value="">Wert im Knoten</option>
    {entries.map(e=><option key={e.node.id} value={'card:'+e.node.id}>Graph · {e.name}</option>)}
    {value&&!entries.some(e=>e.node.id===value)&&<option value={'card:'+value}>Graph · {value}</option>}
  </select></label>
}
export function portsEditor(n,p,def,result,edit,setWire,cardValues=[]){
  const op=operation(n)
  const numbers=cardValues.filter(e=>e.outputType!=='BOOLEAN')
  const copies=result.assembly?.occurrences[n.id]||[]
  const endpoint=result.available[n.id]?.side
  const labelField=<label>Bezeichnung<input value={n.label??''} onChange={e=>edit({label:e.target.value})} placeholder={op.title}/></label>
  // All slots of the same type share their choices and cycle checks.
  const choices=new Map()
  function optionsFor(key){
    const type=inputType(n,key)
    if(!choices.has(type)){
      const list=def.nodes.filter(k=>k!==n&&(output(k)===type||directSide(k,n,key)&&sideOutputs(k,p).length))
      choices.set(type,list.map(k=>directSide(k,n,key)?sideOutputs(k,p).map(side=>
        <option key={k.id+':'+side} value={k.id+':'+side} disabled={!accepts(def,k.id,n.id,key,sideHandle(side),p)}>
          {name(k,list)} · {faceOptions(p,k)[side]}
        </option>):<option key={k.id} value={k.id} disabled={!accepts(def,k.id,n.id,key)}>{name(k,list)}</option>))
    }
    return choices.get(type)
  }
  const fields=Object.entries(op.inputs).map(([key,label])=>{
    const source=def.nodes.find(k=>k.id===n.inputs[key])
    const value=key==='count'&&n.countSource?'card:'+n.countSource:directSide(source,n,key)?
      source.id+':'+inputSide(source,n,key):n.inputs[key]||''
    return <label key={key} data-input={inputType(n,key)}>{label}<select value={value}
      onChange={e=>{
        const choice=e.target.value
        if(inputType(n,key)==='Seite'&&choice.includes(':')){
          const [id,side]=choice.split(':')
          setWire(n.id,key,id,sideHandle(side))
        }else setWire(n.id,key,choice)
      }}>
      <option value="">{key==='count'?'Wert im Knoten':'Nicht verbunden'}</option>
      {key==='count'&&numbers.map(entry=><option key={entry.node.id} value={'card:'+entry.node.id}>Graph · {entry.name}</option>)}
      {key==='count'&&n.countSource&&!numbers.some(e=>e.node.id===n.countSource)&&<option value={'card:'+n.countSource}>Graph · {n.countSource}</option>}
      {optionsFor(key)}
    </select></label>
  })
  return <>
    <div className="sl-kicker">{op.title}</div>
    <h3>{title(n)}</h3>
    {n.kind==='BLOCK_JOIN'?<>
      <div className="sl-row">
        {labelField}
        <label>Anzahl der Blöcke<select value={n.blockCount??2} onChange={e=>edit({blockCount:Number(e.target.value)})}>
          <option value="2">2</option><option value="3">3</option>
        </select></label>
      </div>
      <small>{n.blockCount===3?'Block 2 verbindet Seite 2 mit Block 1 und Seite 3 mit Block 3. Wähle dafür zwei verschiedene Flächen.':'Block 1 bleibt stehen. Seite 1 und Seite 2 liegen nach dem Verbinden aneinander.'}</small>
    </>:labelField}
    {n.kind==='ERROR'&&<>
      <label>Schweregrad<select value={n.severity??'fatal'} onChange={e=>edit({severity:e.target.value})}>
        {Object.entries(errorSeverities).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {fields}
    </>}
    {['ERROR','BLOCK_IF'].includes(n.kind)&&(def===p||n.conditionSource)&&
      <CardChoice label="Bedingung" value={n.conditionSource} entries={cardValues.filter(e=>e.outputType==='BOOLEAN')}
        onChange={v=>setWire(n.id,'condition',v)}/>}
    {n.kind==='BLOCK_IF'&&!n.conditionSource&&<>
      <label>Wert oder Ausdruck<input value={String(n.when)} placeholder="=Länge > 2"
        onChange={e=>edit({when:e.target.value==='true'?true:e.target.value==='false'?false:e.target.value})}/></label>
      <small>Gib true, false oder einen Ausdruck wie =Länge &gt; 2 ein. Nur der gewählte Zweig wird gebaut.</small>
    </>}
    {n.kind==='ERROR'&&<>
      {!n.conditionSource&&<label>Fehler wenn<input value={String(n.when)} placeholder="=Eingang < 2" onChange={e=>edit({when:e.target.value})}/></label>}
      <label>Fehlermeldung<textarea rows={3} value={n.message} placeholder="Eingang sollte 2 oder größer sein" onChange={e=>edit({message:e.target.value})}/></label>
      <small>{n.severity==='warning'
        ?'Bei wahr erscheint ein Hinweis. Die Baugruppe wird unverändert weitergegeben. Der Wechsel zu „Gravierender Fehler“ trennt die Ausgangsleitungen.'
        :'Bei wahr wird der Aufbau abgebrochen. Der Knoten hat keinen Ausgang.'} Eine leere Bedingung lässt die Prüfung aus.</small>
      {!!Object.keys(def.params).length&&<small>Parameter · {Object.keys(def.params).join(', ')}</small>}
    </>}
    {n.kind==='BLOCK_JOIN'?<div className="sl-join-inputs">{fields}</div>:n.kind!=='ERROR'&&fields}
    {n.kind==='BLOCK_SIDE'&&<>
      <SideChoice {...{n,p,def,edit}}/>
      {endpoint&&<small>Im Modell · {labels[endpoint.side]} · {endpoint.cell.at.join(' / ')}</small>}
      {(copies.length>1||n.index!=null)&&<label>Exemplar<select value={n.index??''} onChange={e=>edit({index:e.target.value===''?undefined:Number(e.target.value)})}>
        <option value="">Außen in Seitenrichtung</option>
        {copies.map((c,i)=><option key={i} value={i}>{i+1} · {c[n.side]?.cell.at.join(' / ')}</option>)}
      </select></label>}
      <small>Die Seite gehört zum gewählten Block. Am Ausgang einer Reihe kannst du ein einzelnes Exemplar wählen.</small>
    </>}
    {n.kind==='BLOCK_JOIN'&&<>
      <label className="sl-check"><input type="checkbox" disabled={!!n.fixed} checked={n.rotate!==false} onChange={e=>edit({rotate:e.target.checked})}/> {n.blockCount===3?'Block 2 und 3':'Block 2'} automatisch drehen</label>
      <label className="sl-check"><input type="checkbox" checked={!!n.fixed} onChange={e=>edit({fixed:e.target.checked,placement:e.target.checked?result.assembly?.placements[n.id]:undefined})}/> Lage von Block 2 fixieren</label>
      <small>Jeder Blockeingang nimmt auch eine ganze Baugruppe auf.</small>
    </>}
    {['BLOCK_ROW','COUNT'].includes(n.kind)&&!n.inputs.count&&!n.countSource&&<label>Anzahl im Knoten<input value={n.count}
      onChange={e=>edit({count:/^\d+$/.test(e.target.value)?Number(e.target.value):e.target.value})}/></label>}
    {n.kind==='COUNT'&&def===p&&<small>Eine Zahl kannst du auch mit einem Gruppeneingang, Zahlenoperator oder Vergleich verbinden. Dabei wird sie zum Zahlenoperator. Ausdrücke mit = gelten nur im Sublevel.</small>}
    {n.kind==='BLOCK_ROW'&&<>
      <label className="sl-check"><input type="checkbox" checked={!!n.allowZero} onChange={e=>edit({allowZero:e.target.checked})}/>Bei 0 die Reihe auslassen</label>
      <small>1 behält das Original. Bei mehreren Blöcken wird die gesamte Eingabe in Seitenrichtung wiederholt.</small>
    </>}
    {['BLOCK_JOIN','BLOCK_ROW'].includes(n.kind)&&<label>Aktiv wenn<input value={n.when==null?'':String(n.when)}
      onChange={e=>edit({when:e.target.value===''?undefined:e.target.value==='false'?false:e.target.value==='true'?true:e.target.value})}/></label>}
  </>
}
