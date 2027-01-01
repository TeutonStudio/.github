import {useLayoutEffect} from 'react'
import {Handle,Position,useUpdateNodeInternals} from '@xyflow/react'
import {catalog,labels} from './catalog.js'
import {portStyle} from '../port-styles.js'
import {operation,output,inputs,inputType,sideOutputs,directSide,inputSide,sideHandle,faceOptions,sourceOfSide,leaves,accepts} from './block-graph.js'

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

function Socket({kind,id,type,label}){
  return <Handle id={id} type={type} position={type==='source'?Position.Right:Position.Left}
    style={{background:colors[kind]}} title={label||kind} aria-label={type==='source'?(kind==='Seite'?'Seitenausgang'+(label?' '+label:''):kind+'ausgang'):'Eingang '+(label||kind)}/>
}

export function BlockNode({id,data}){
  const {n,off,bad,at,size,failures,patch,readOnly,def,p}=data
  const op=operation(n),out=output(n)
  const choices=faceOptions(p,n),outlets=sideOutputs(n,p)
  const updateHandles=useUpdateNodeInternals()
  const cardPorts=data.cardPorts||[]
  const signature=outlets.join(':')+'|'+cardPorts.map(p=>p.id).join('|')
  useLayoutEffect(()=>{updateHandles(id)},[id,signature,updateHandles])
  const edit=obj=>patch(n.id,obj)
  const count=<input className="nodrag nowheel" disabled={readOnly} aria-label="Anzahl im Knoten" inputMode="numeric"
    value={n.count} onChange={e=>edit({count:/^\d+$/.test(e.target.value)?Number(e.target.value):e.target.value})}/>
  return <div className={'sl-node'+(off&&!bad?' disabled':'')+(bad?' conflict':'')} style={{'--output':colors[out]||'#ff9b8d'}}>
    <small>{op?op.title:n.call?'ƒ  BAUGRUPPE':'BLOCK · '+n.block.split(':')[0]}</small>
    {(!op||n.label)&&<strong>{title(n)}</strong>}
    {!op&&<span>{off?'Inaktiv':at?.join('  ·  ')} {n.repeat!=null?' × '+n.repeat:''}</span>}
    {Object.entries(inputs(n)).map(([key,label])=><div key={key} className="sl-socket" style={{color:colors[inputType(n,key)]}}>
      <Socket kind={inputType(n,key)} type="target" id={key} label={label}/>{label}
      {key==='count'&&!n.inputs.count?(n.countSource?<i>{data.readValue(n.countSource)??'?'}</i>:count):n.inputs[key]?<i>●</i>:<i>○</i>}
    </div>)}
    {cardPorts.filter(p=>p.id!=='count').map(port=><div key={port.id} className="sl-socket" style={{color:port.boolean?colors.Boolean:colors.Anzahl}}>
      <Socket kind={port.boolean?'Boolean':'Anzahl'} type="target" id={port.id} label={port.name}/>{port.name}
      <i>{port.source?String(data.readValue(port.source)??'?'):'○'}</i>
    </div>)}
    {n.kind==='BLOCK_SIDE'&&<SideChoice {...{n,p,def,edit,readOnly}}/>}
    {n.kind==='COUNT'&&count}
    {n.kind==='ERROR'&&<>
      {!n.conditionSource&&<input className="nodrag nowheel" disabled={readOnly} aria-label="Fehler wenn" placeholder="=Eingang < 2"
        value={String(n.when)} onChange={e=>edit({when:e.target.value})}/>}
      <input className="nodrag nowheel" disabled={readOnly} aria-label="Fehlermeldung im Knoten" placeholder="Fehlermeldung"
        value={n.message} onChange={e=>edit({message:e.target.value})}/>
    </>}
    {failures?.length>0&&<span className="sl-failure" title={failures.join('\n')}>{failures[0]}</span>}
    {out&&<div className="sl-socket sl-output">
      {op&&out==='Block'&&<span>{size} {size===1?'Block':'Blöcke'}</span>}
      {out}<Socket kind={out} type="source" id="out"/>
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
  return <>
    <div className="sl-kicker">{op.title}</div>
    <h3>{title(n)}</h3>
    <label>Bezeichnung<input value={n.label??''} onChange={e=>edit({label:e.target.value})} placeholder={op.title}/></label>
    {n.kind==='ERROR'&&<>
      {(def===p||n.conditionSource)&&<CardChoice label="Bedingung" value={n.conditionSource} entries={cardValues.filter(e=>e.outputType==='BOOLEAN')}
        onChange={v=>setWire(n.id,'condition',v)}/>}
      {!n.conditionSource&&<label>Fehler wenn<input value={String(n.when)} placeholder="=Eingang < 2" onChange={e=>edit({when:e.target.value})}/></label>}
      <label>Fehlermeldung<textarea rows={3} value={n.message} placeholder="Eingang sollte 2 oder größer sein" onChange={e=>edit({message:e.target.value})}/></label>
      <small>Bei wahr wird der Aufruf abgebrochen. Eine leere Bedingung lässt die Prüfung aus.</small>
      {!!Object.keys(def.params).length&&<small>Parameter · {Object.keys(def.params).join(', ')}</small>}
    </>}
    {Object.entries(op.inputs).map(([key,label])=>{
      const list=def.nodes.filter(k=>k!==n&&(output(k)===inputType(n,key)||directSide(k,n,key)&&sideOutputs(k,p).length))
      const source=list.find(k=>k.id===n.inputs[key])
      const value=key==='count'&&n.countSource?'card:'+n.countSource:directSide(source,n,key)?
        source.id+':'+inputSide(source,n,key):n.inputs[key]||''
      return <label key={key}>{label}<select value={value}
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
        {list.map(k=>directSide(k,n,key)?sideOutputs(k,p).map(side=>
          <option key={k.id+':'+side} value={k.id+':'+side} disabled={!accepts(def,k.id,n.id,key,sideHandle(side),p)}>
            {name(k,list)} · {faceOptions(p,k)[side]}
          </option>):<option key={k.id} value={k.id} disabled={!accepts(def,k.id,n.id,key)}>{name(k,list)}</option>)}
      </select></label>
    })}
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
      <label className="sl-check"><input type="checkbox" disabled={!!n.fixed} checked={n.rotate!==false} onChange={e=>edit({rotate:e.target.checked})}/> Block B automatisch drehen</label>
      <label className="sl-check"><input type="checkbox" checked={!!n.fixed} onChange={e=>edit({fixed:e.target.checked,placement:e.target.checked?result.assembly?.placements[n.id]:undefined})}/> Lage von B fixieren</label>
      <small>A bleibt stehen. B wird an die gewählte Seite von A gesetzt. Beide Eingänge nehmen ganze Baugruppen auf.</small>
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
