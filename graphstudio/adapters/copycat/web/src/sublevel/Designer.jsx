import {useEffect,useMemo,useRef,useState} from 'react'
import {defaultOutputs,partId,localId,isPart,standaloneProject,projectOnCard,removeParts,resultHandle,cardInputs,setCardInput,setErrorSeverity} from './workbench.js'
import {cardSources,cardSourceFor,countEntries} from './card-wiring.js'
import {Modal} from '../Modal.jsx'
import {compileStudio,isProgram,isSublevel,resultOf,sharedValueForPack} from '../studio-graph.js'
import {catalog,labels,moduleCatalog,newBlock,opposite,portType} from './catalog.js'
import {checkProject,emptyProject,extract,portsOf,referenceDrill,solve} from './engine.js'
import {compressedBlueprint,controlFile} from './export.js'
import {displayExample} from './examples.js'
import {title,colors,portsEditor,CardChoice} from './BlockNode.jsx'
import {operation,output,operator,newId,graphLayout,explicitProject,accepts,wire,handleFor,hasSideOutput,sideOutput,sideOutputs,directSide,setSideOutputs,changeSingleSide,isSideHandle,nodeSpacing,clearWire,leaves,rowExample,resizeJoin} from './block-graph.js'
import './sublevel.css'

function download(filename,data){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
const parse=s=>s==='true'?true:s==='false'?false:/^-?\d+$/.test(s)?Number(s):s
function Field({label,value,onChange,...props}){
  return <label>{label}<input {...props} value={value??''} onChange={e=>onChange(e.target.value)}/></label>
}
function Choice({label,value,options,onChange}){
  return <label>{label}<select value={value??''} onChange={e=>onChange(e.target.value)}>
    {Object.entries(options).map(([v,text])=><option key={v} value={v}>{text}</option>)}
  </select></label>
}
const options=arr=>Object.fromEntries(arr.map(a=>[a,labels[a]||a]))
const copy=structuredClone
const has=(o,k)=>Object.hasOwn(o,k)
export function useVehicleGraph({data,document:card,library,resolve,change,readOnly,selectedIds,select,flow,canvas,previewMode,workspace,entries,foldedGroups,argumentErrors}){
  const root=resultOf(card)
  const enabled=isSublevel(root)
  const p=useMemo(()=>projectOnCard(card.studio?.sublevel||emptyProject(),card.graph.nodes),[card.studio?.sublevel,workspace])
  const selection=selectedIds.filter(isPart).map(localId)
  const dropPoint=useRef(null)
  const [picked,setPicked]=useState(null)
  const [survival,setSurvival]=useState(false)
  const [scope,setScope]=useState(''),[side,setSide]=useState('east')
  const [modal,setModal]=useState(''),[search,setSearch]=useState(''),[error,setError]=useState('')
  const [linkMode,setLinkMode]=useState('main'),[linkName,setLinkName]=useState('sensor')
  const [mount,setMount]=useState(true),[inlet,setInlet]=useState(''),[text,setText]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    setScope('');setModal('');setPicked(null);setError('');setSide('east')
  },[workspace])
  const scopeName=has(p.functions,scope)?scope:''
  const def=scopeName?p.functions[scopeName]:p
  const n=def.nodes.find(k=>k.id===selection.at(-1))
  const layoutById=useMemo(()=>graphLayout(def),[def])
  const counts=useMemo(()=>scopeName?[]:countEntries(p),[scopeName,p])
  const cardValues=useMemo(()=>cardSources(entries,foldedGroups),[entries,foldedGroups])
  const numbers=cardValues.filter(e=>e.outputType!=='BOOLEAN')
  const readValue=useMemo(()=>{
    const values=new Map()
    return id=>{
      if(!values.has(id)){
        let value
        try{
          if(entries.some(e=>e.node.id===id&&!e.node.resultType&&!e.node.kind.startsWith('LUA_')&&
            ['INT','COUNT','BOOLEAN'].includes(e.outputType)))value=sharedValueForPack(card,library,id).value
        }catch{/* An incomplete branch is reported at the receiving input. */}
        values.set(id,value)
      }
      return values.get(id)
    }
  },[entries,card,library])
  const result=useMemo(()=>solve(p.outputs?{...p,outputs:undefined}:p,scopeName,{},readValue),[p,scopeName,readValue])
  const full=useMemo(()=>{
    const output=scopeName||p.outputs?solve(p,'',{},readValue):result
    const problems=argumentErrors.filter(d=>d.blocking).map(d=>d.message)
    return problems.length?{...output,errors:[...problems,...output.errors]}:output
  },[result,p,scopeName,readValue,argumentErrors])
  const available=node=>portsOf(node,p)
  const outlets=sideOutputs(n,p)
  const port=n?.kind==='BLOCK_SIDE'?'side':n?(side===''?'':available(n).includes(side)?side:outlets[0]||available(n)[0]):null
  const end=n&&(picked?.id===n.id&&picked.port===port?
    result.assembly?.occurrences[n.id]?.[picked.index]?.[port]:null)||result.available[n?.id]?.[port]
  const current=n?.call?p.functions[n.call]:null
  const sources=data.graphs.filter(g=>g.document?.graph&&isProgram(resultOf(g.document)))
  const programOptions={'':'Kein Programm','@current':'Aktueller Lua-Graph',...Object.fromEntries(sources.map(g=>[g.id,g.name+' · v'+g.version]))}
  const control=useMemo(()=>{
    try{return {file:controlFile(p,full,key=>{
      const g=key==='@current'?{document:card,library}:p.programs?.[key]||sources.find(g=>g.id===key)
      if(!g)throw Error('Zugewiesener Lua-Graph fehlt')
      return compileStudio(g.document,g.library||library,'',resolve)
    })}}catch(e){return {error:e.message}}
  },[full,card,data.graphs,library,resolve])
  function attempt(fn){
    try{setError('');fn()}catch(e){setError(e.message)}
  }
  function update(fn){
    if(readOnly)return
    attempt(()=>{
      const next=copy(p)
      fn(scopeName?next.functions[scopeName]:next,next)
      change(checkProject(next))
    })
  }
  const patch=(id,obj)=>update(d=>{
    const node=d.nodes.find(x=>x.id===id)
    if(obj.blockCount!==undefined)resizeJoin(node,obj.blockCount)
    else if(obj.severity!==undefined)setErrorSeverity(d,node,obj.severity)
    else Object.assign(node,obj)
  })
  const edit=obj=>patch(n.id,obj)
  const focus=(id,s)=>{setPicked(null);select(id?partId(id):null);setSide(s??sideOutput(def.nodes.find(k=>k.id===id),p)??'')}
  const chooseSide=(id,face)=>{update((d,root)=>changeSingleSide(d,root,id,face));focus(id,face)}
  function showSides(next,active){
    update((d,root)=>setSideOutputs(d,root,n.id,next))
    setPicked(null)
    setSide(active??(next.includes(port)?port:next[0]||''))
  }
  const fit=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>flow?.fitView({padding:.15,maxZoom:1.04,duration:150})))
  const open=name=>{setScope(name);focus(null);setError('');setModal('');fit()}
  const load=next=>{checkProject(next);change(projectOnCard(next,card.graph.nodes));open('');setRevision(v=>v+1)}
  const showPicker=()=>{dropPoint.current=null;setSearch('');setInlet('');setMount(!!end&&!operation(n));setModal('add')}
  function setWire(target,key,src,handle){
    update((d,root)=>{
      const node=d.nodes.find(n=>n.id===target)
      if(cardInputs(node,root).some(port=>port.id===key)&&(!src||src.startsWith('card:')))
        setCardInput(node,key,src.slice(5))
      else wire(d,root,target,key,src,handle)
    })
  }
  function connect({source,target,sourceHandle,targetHandle}){
    if(sourceHandle==='out'||isSideHandle(sourceHandle))return setWire(target,targetHandle,source,sourceHandle)
    const a=def.nodes.find(k=>k.id===source),b=def.nodes.find(k=>k.id===target)
    const from=n===a?port:available(a)[0]
    const to=n===b?port:(!b.call&&opposite[result.available[a.id]?.[from]?.side])||available(b)[0]
    if(!from||!to)return setError('Zuerst Anschlüsse der Baugruppen freigeben.')
    update(d=>d.links.push({from:source,to:target,a:from,b:to,kind:linkMode,name:linkName}))
  }
  function addNodes(more,selected=more.at(-1),selectedPort,chosen=new Map()){
    if(def.nodes.length+more.length>1024)return setError('Knotengrenze erreicht')
    const occupied=[...def.nodes.map(item=>({...layoutById[item.id],height:nodeSpacing(item)})),...(scopeName?[]:card.graph.nodes.filter(x=>x.id!=='empty_wall'))]
    const at={...layoutById}
    const box=canvas.current?.getBoundingClientRect()
    const center=flow&&box?flow.screenToFlowPosition({x:box.x+box.width/2,y:box.y+box.height/2}):{x:0,y:0}
    center.x-=96;center.y-=64
    if(!scopeName&&!def.nodes.length&&root){center.x=root.x-775;center.y=root.y}
    const drop=dropPoint.current
    dropPoint.current=null
    for(const node of more){
      const parents=Object.values(node.inputs||{}).map(k=>at[k]).filter(Boolean)
      const xy=(drop&&node===selected?drop:null)||node.xy||(!parents.length?{...center}:{
        x:Math.max(...parents.map(p=>p.x))+248,
        y:parents[0].y-(node.kind==='BLOCK_SIDE'?150:0)
      })
      const height=nodeSpacing(node)
      while(!drop&&occupied.some(pos=>Math.abs(pos.x-xy.x)<220&&xy.y<pos.y+(pos.height||197)&&xy.y+height>pos.y))xy.y+=205
      node.xy=xy;occupied.push({...xy,height});at[node.id]=xy
    }
    update(d=>{
      for(const node of d.nodes){
        node.xy=layoutById[node.id]
        if(!chosen.has(node.id))continue
        const [face,other]=chosen.get(node.id)
        const visible=sideOutputs(node,p)
        if(other)setSideOutputs(d,p,node.id,[...visible,face,other])
        else if(!node.outputSides&&!node.outputSide)node.outputSide=face
        else if(!visible.includes(face))setSideOutputs(d,p,node.id,[...visible,face])
      }
      d.nodes.push(...more)
      for(const node of more)for(const [key,src] of Object.entries(node.inputs||{})){
        const source=d.nodes.find(k=>k.id===src)
        if(directSide(source,node,key)&&source.outputSides)(node.inputSides??={})[key]=chosen.get(src)[key==='sideBOut'?1:0]
      }
      if(!scopeName)d.canvas=true
    })
    focus(selected.id,selectedPort)
    setModal('');setError('')
    if(!drop)fit()
  }
  function makeOperator(kind){
    const more=[],chosen=new Map()
    const make=(type,bindings={},fields={})=>{
      for(const key of Object.keys(bindings))if(!bindings[key])delete bindings[key]
      const op=operator(type,newId(),bindings,fields)
      more.push(op)
      return op
    }
    const selected=selection.map(id=>def.nodes.find(node=>node.id===id)).filter(Boolean)
    const blocks=selected.filter(k=>output(k)==='Block')
    const sides=selected.filter(k=>k.kind==='BLOCK_SIDE')
    const count=selected.find(k=>k.kind==='COUNT')
    const makeSide=(b,preferred)=>{
      const member=leaves(def,b.id)
      const source=member.length===1?member[0]:null
      const side=preferred&&available(source).includes(preferred)?preferred:available(source)[0]||'east'
      return make('BLOCK_SIDE',{block:b.id},{side,...(picked?.id===b.id?{index:picked.index}:{})})
    }
    const sideFor=(b,preferred)=>{
      if(!hasSideOutput(b)||picked?.id===b.id&&picked.index!=null)return makeSide(b,preferred).id
      const visible=sideOutputs(b,p)
      const defaultBlock=b.block&&!b.outputSides&&!b.outputSide
      const face=visible.includes(preferred)||(defaultBlock&&preferred)?preferred:visible[0]
      if(!face)return undefined
      chosen.set(b.id,[face])
      return b.id
    }
    if(kind==='BLOCK_SIDE'&&blocks.length)makeSide(blocks.at(-1),n&&port)
    else if(kind==='BLOCK_ROW'){
      const block=blocks.at(-1)
      const fields={}
      if(count)fields.count=count.id
      if(block)fields.block=block.id
      if(sides.length){
        fields.side=sides.at(-1).id
        fields.block??=sides.at(-1).inputs.block
        if(!fields.block)delete fields.block
      }else if(block)fields.side=sideFor(block,n===block?port:undefined)
      const selectedNumber=!scopeName&&!count&&numbers.find(e=>selectedIds.includes(e.source))
      make(kind,fields,selectedNumber?{countSource:selectedNumber.node.id}:{})
    }else if(kind==='BLOCK_JOIN'){
      if(blocks.length>3||sides.length>4)return setError('Höchstens drei Blöcke und vier Seiten auswählen.')
      const [first,second,third]=blocks
      const triple=!!third||sides.length>2
      const fields={left:first?.id||sides[0]?.inputs.block,sideA:sides[0]?.id,
        sideB:sides[1]?.id,right:second?.id||sides[1]?.inputs.block}
      if(triple)Object.assign(fields,{sideBOut:sides[2]?.id,sideC:sides[3]?.id,blockC:third?.id||sides[3]?.inputs.block})
      if(second&&!sides.length){
        fields.sideA=sideFor(first,n===first?port:undefined)
        fields.sideB=sideFor(second,n===second&&second.outputSides?port:'west')
        if(third){
          const faces=chosen.get(second.id)
          if(faces){
            const visible=sideOutputs(second,p),opposing=opposite[faces[0]]
            const other=visible.includes(opposing)?opposing:visible.find(s=>s!==faces[0])||(second.block&&opposing)
            if(other){faces.push(other);fields.sideBOut=second.id}
          }else if(!hasSideOutput(second))fields.sideBOut=makeSide(second,'east').id
          fields.sideC=sideFor(third,n===third&&third.outputSides?port:'west')
        }
      }
      make(kind,fields,triple?{blockCount:3}:{})
    }else if(kind==='ERROR'||kind==='BLOCK_IF'){
      const test=!scopeName&&cardValues.find(e=>e.outputType==='BOOLEAN'&&selectedIds.includes(e.source))
      const branches=kind==='BLOCK_IF'?{yes:blocks[0]?.id,no:blocks[1]?.id}:{block:blocks.at(-1)?.id}
      make(kind,branches,test?{conditionSource:test.node.id}:{})
    }else make(kind)
    addNodes(more,more.at(-1),undefined,chosen)
  }
  function insert(id,isCall){
    const attach=mount&&end&&!operation(n)
    const node=isCall?{id:newId(),call:id,at:[0,0,0],args:{}}:newBlock(newId(),id,end?.side||'east')
    if(attach){
      const input=isCall?(available(node).includes(inlet)?inlet:available(node)[0]):opposite[end.side]
      if(!input){setError('Die Funktion hat keinen benannten Anschluss.');return}
      const left=end.cell.assembly||n.id
      // A one-off pick must not move any existing side connections.
      const extra=[],chosen=new Map()
      const index=picked?.id===n.id?picked.index:undefined
      let sideA=n.id
      if(index!=null){
        sideA=newId()
        extra.push(operator('BLOCK_SIDE',sideA,{block:n.id},{side:port,index}))
      }else chosen.set(n.id,[port])
      node.outputSide=input
      extra.push(operator('BLOCK_JOIN',newId(),{left,sideA,right:node.id,sideB:node.id}))
      node.xy={x:layoutById[n.id].x,y:layoutById[n.id].y+Math.max(208,nodeSpacing(n))}
      addNodes([node,...extra],node,isCall?available(node)[0]:end.side,chosen)
    }else{
      const used=new Set(result.cells.map(c=>c.at.join()))
      while(used.has(node.at.join()))node.at[0]++
      addNodes([node],node,available(node)[0])
    }
  }
  function remove(){
    update(d=>removeParts(d,selection))
    focus(null)
  }
  function nameDialog(type){setModal(type);setText('');setError('')}
  function submitName(){
    if(!/^[\p{L}_][\p{L}\d_]{0,40}$/u.test(text)||['i','true','false'].includes(text)||text in Object.prototype)throw Error('Name aus Buchstaben, Ziffern und _ erforderlich. i ist der Laufindex.')
    if(modal==='Funktion'){
      const next=extract(p,scopeName,selection,text,readValue)
      change(next.project);focus(next.id)
    }else if(modal==='Parameter'){
      if(has(def.params,text))throw Error('Der Parameter existiert bereits')
      update(d=>d.params[text]=1)
    }else{
      if(has(def.ports,text))throw Error('Anschlussname bereits vergeben')
      update(d=>d.ports[text]={id:n.id,port})
    }
    setModal('')
  }
  const nodes=def.nodes.map(item=>({id:partId(item.id),type:'part',draggable:!readOnly,position:layoutById[item.id],selected:selection.includes(item.id),
    data:{n:item,def,p,patch,chooseSide,focus,activeSide:item===n?port:null,readOnly,linkMode,readValue,
      cardPorts:cardInputs(item,p).filter(port=>!scopeName||port.source),at:result.positions[item.id],off:result.disabled.has(item.id),
      failures:result.failures.get(item.id),notices:result.notices.get(item.id),
      size:result.assembly?.sizes[item.id]||0,bad:result.failures.has(item.id)||result.assembly?.diagnostics.has(item.id)||
        result.cells.some(c=>(c.owner===item.id||c.members?.includes(item.id))&&result.collisions.has(c.path))}}))
  const internalEdges=[...def.nodes.flatMap(x=>Object.entries(x.inputs||{}).map(([key,source])=>{
    const from=def.nodes.find(k=>k.id===source)
    return {id:x.id+'-'+key,source,target:x.id,sourceHandle:handleFor(from,x,key),targetHandle:key,
      style:{stroke:colors[directSide(from,x,key)?'Seite':output(from)],strokeWidth:2},animated:false}
  })),
    ...def.links.map((l,i)=>({id:'l'+i,source:l.from,target:l.to,sourceHandle:linkMode==='main'?'out':'linkOut',
      targetHandle:linkMode==='main'?'aux':'link',label:l.kind==='device'?l.name:l.kind==='fluid'?'Flüssigkeit':'Welle',style:{stroke:'#f4b863',strokeDasharray:'4 4'}}))]
  const outputs=enabled&&!scopeName?(p.outputs||defaultOutputs(p)):[]
  const edges=internalEdges.map(e=>({...e,id:partId(e.id),source:partId(e.source),target:partId(e.target)}))
  if(!scopeName)for(const item of def.nodes)for(const port of cardInputs(item,p)){
    if(!port.source)continue
    const entry=cardValues.find(e=>e.node.id===port.source)
    if(entry)edges.push({
      id:partId(port.id+':'+item.id),source:entry.source,sourceHandle:entry.sourceHandle,target:partId(item.id),targetHandle:port.id,
      style:{stroke:port.boolean?colors.Boolean:colors.Anzahl,strokeWidth:2}})
  }
  for(const id of outputs)edges.push({id:partId('result:'+id),source:partId(id),sourceHandle:'out',
    target:root.id,targetHandle:resultHandle,style:{stroke:colors.Block,strokeWidth:2}})
  const checked=scopeName?result:full
  const errors=checked.errors.concat(checked.controls)
  const file=p.name.replace(/[^\p{L}\d_-]+/gu,'-')||'Fahrzeug'
  const json=()=>attempt(()=>{setText(JSON.stringify(standaloneProject(p,readValue),null,2));setModal('json')})
  const addDisabled=readOnly||def.nodes.length>=1024
  const editFields=()=>{
    if(!n)return null
    if(operation(n))return <>
      {portsEditor(n,p,def,result,edit,setWire,scopeName?[]:cardValues)}
      {output(n)==='Block'&&<button onClick={()=>nameDialog('Funktion')}>Aus Auswahl Funktion erstellen ({selection.length})</button>}
      <button className="danger" onClick={remove}>Auswahl entfernen</button>
    </>
    const faces=available(n)
    const used=def.nodes.some(target=>Object.entries(target.inputs||{}).some(([key,id])=>id===n.id&&directSide(n,target,key)))
    return <>
      <div className="sl-kicker">{n.call?'FUNKTIONS­AUFRUF':n.block}</div>
      <h3>{title(n)}</h3>
      {faces.length>0&&<section className="sl-attach" aria-label="Anbauen">
        <div className="sl-attach-heading">
          <strong>Anbauen</strong>
          <button type="button" disabled={outlets.length===faces.length} onClick={()=>showSides(faces)}>Alle</button>
          <button type="button" disabled={!outlets.length} onClick={()=>showSides([])}>Keine</button>
        </div>
        <small>Seitenausgänge · {outlets.length} von {faces.length}</small>
        <div className="sl-face-grid" role="group" aria-label="Seitenausgänge">
          {faces.map(face=><label key={face}>
            <input type="checkbox" checked={outlets.includes(face)} onChange={event=>event.target.checked?
              showSides([...outlets,face],face):showSides(outlets.filter(f=>f!==face))}/>
            {labels[face]||face}
          </label>)}
        </div>
        {used&&<small>Abwählen trennt die Leitungen dieser Seite.</small>}
        <div className="sl-row">
          <Choice label="Anbauseite" options={{...(!port?{'':'Seite wählen'}:{}),...options(faces)}} value={port} onChange={s=>{setPicked(null);setSide(s)}}/>
          <button disabled={!end||addDisabled} className="primary" onClick={showPicker}>+ Anbauen</button>
        </div>
        {end&&<small>{portType(end.cell,end.side)} · {labels[end.side]} · {end.at.join(' / ')}</small>}
        {end&&!outlets.includes(port)&&picked?.index==null&&<small>Beim Anbauen wird dieser Ausgang aktiviert.</small>}
      </section>}
      <Field label="Bezeichnung" value={n.label} onChange={label=>edit({label})} placeholder={n.id}/>
      {scopeName&&<button disabled={!port} onClick={()=>nameDialog('Anschluss')}>Als Anschluss freigeben</button>}
      <div className="sl-row">{['X','Y','Z'].map((l,i)=><Field key={l} label={l} value={n.at[i]} onChange={v=>edit({at:n.at.map((x,j)=>i===j?parse(v):x)})}/>)}</div>
      {current?<><button onClick={()=>open(n.call)}>ƒ {n.call} bearbeiten</button>
        {Object.entries(current.params).map(([k,base])=><div key={k}>
          {typeof base==='number'&&(!scopeName||n.argSources?.[k])&&<CardChoice label={k+' · Zahlenquelle'} value={n.argSources?.[k]}
            entries={scopeName?[]:numbers} onChange={v=>setWire(n.id,'arg:'+k,v)}/>}
          {n.argSources?.[k]?<small>{k} · {readValue(n.argSources[k])??'?'}</small>:
            <Field label={k} value={String(n.args?.[k]??base)} onChange={v=>edit({args:{...n.args,[k]:parse(v)}})}/>}
        </div>)}</>:
        <>
          <div className="sl-pairs">{Object.entries(catalog[n.block].fields).map(([k,v])=>{
            const state=n.state
            const params=Object.fromEntries(Object.keys(def.params).map(name=>['='+name,'ƒ '+name]))
            return <Choice key={k} label={{axis:'Achse',facing:'Richtung',powered:'Aktiv',open:'Offen'}[k]||k} options={{'':'Standard',...options(v),...params}} value={state[k]}
              onChange={s=>{const next={...state,[k]:s};if(!s)delete next[k];edit({auto:false,state:next})}}/>
          })}</div>
          {n.data?.ScrollValue!=null&&<Field label="Einstellwert" value={n.speed??n.data.ScrollValue} onChange={v=>edit({speed:parse(v)})}/>}
          {n.block==='tracks:track_mount'&&<Choice label="Bestückung" value={n.track||n.data?.HeldTrackItem?.id} options={{'tracks:small_track_drive_wheel':'Antriebsrad','tracks:small_suspension_track':'Laufrolle'}} onChange={track=>edit({track,state:{...n.state,suspension_model:String(track.endsWith('suspension_track'))}})}/>}
          {n.block==='aeroworks:control_desk'&&<>
            <Choice label="Computer" value={n.computer} options={{'':'Kein Computer','computercraft:computer_advanced':'Advanced Computer','computercraft:computer_normal':'Computer'}} onChange={computer=>edit({computer})}/>
            <details><summary>Pultmodule · {n.data?.Modules?.length||0} eingesetzt</summary>
              <small>Steckplatz 2 belegt den Platz von 0 und 1.</small>
              {[2,0,1,3,4,5].map(Socket=>{
                const modules=n.data?.Modules||[]
                const types=Object.keys(moduleCatalog).filter(id=>moduleCatalog[id].sockets.includes(Socket))
                return <Choice key={Socket} label={'Steckplatz '+Socket} value={modules.find(m=>m.Socket===Socket)?.Type}
                  options={{'':'Leer',...options(types)}} onChange={Type=>{
                    const next=modules.filter(m=>m.Socket!==Socket)
                    if(Type)next.push({Type,Socket,Config:{},Values:{}})
                    edit({data:{...n.data,id:'aeroworks:console',Modules:next}})
                  }}/>
              })}
            </details>
            {n.computer&&<><Choice label="Programm" value={n.program} options={{...Object.fromEntries(Object.entries(p.programs||{}).map(([k,v])=>[k,v.name])),...programOptions}} onChange={program=>update((d,root)=>{
              const g=sources.find(x=>x.id===program)
              if(g){root.programs??={};const source=copy(g.document);if(source.studio)delete source.studio.sublevel;root.programs[program]={name:g.name,document:source,library:g.library}}
              d.nodes.find(x=>x.id===n.id).program=program
            })}/>
            <Field label="Pflichtgeräte · mit Komma trennen" value={(n.requires||[]).join(',')} onChange={v=>edit({requires:v.split(',').map(x=>x.trim()).filter(Boolean)})}/></>}
          </>}
        </>}
      <details open={n.when!=null||n.repeat!=null}><summary>{n.call||n.repeat!=null?'Bedingung und Wiederholung':'Bedingung'}</summary>
        <Field label="Aktiv wenn" value={n.when==null?'':String(n.when)} placeholder="=Anzahl > 1" onChange={v=>edit({when:v?parse(v):undefined})}/>
        {(n.call||n.repeat!=null)&&<><div className="sl-row"><Field label="Anzahl" value={n.repeat} placeholder="1" onChange={v=>edit({repeat:v?parse(v):undefined})}/>
          <Field label="Abstand" value={n.step} placeholder="1" onChange={v=>edit({step:v?parse(v):undefined})}/>
          <Choice label="Richtung" value={n.direction||'east'} options={labels} onChange={direction=>edit({direction})}/></div>
        <small>i zählt ab 1. Für den dritten Durchlauf gilt =i == 3.</small></>}
        <small>Ausdrücke beginnen mit =. Für eine Reihe den Knoten „Blockreihe“ verwenden.</small>
      </details>
      <button onClick={()=>nameDialog('Funktion')}>Aus Auswahl Funktion erstellen ({selection.length})</button>
      <button className="danger" onClick={remove}>Auswahl entfernen</button>
    </>
  }

  function add(kind,at){
    if(kind==='BLOCK'){showPicker();setMount(false);dropPoint.current=at;return}
    dropPoint.current=at
    makeOperator(kind)
  }
  const visible=enabled||!!scopeName||!!n
  const tools=visible&&<div className="sl-tools" role="group" aria-label="Sublevel-Werkzeuge">
    {scopeName&&<button onClick={()=>open('')}>← Zum Fahrzeug</button>}
    {Object.keys(p.functions).length>0&&<select aria-label="Baugruppe bearbeiten" value={scopeName} onChange={e=>open(e.target.value)}>
      <option value="">Fahrzeug</option>
      {Object.keys(p.functions).map(name=><option key={name} value={name}>ƒ {name}</option>)}
    </select>}
    <button disabled={addDisabled} onClick={()=>add('BLOCK')}>+ Block</button>
    {['BLOCK_SIDE','BLOCK_JOIN','BLOCK_ROW','BLOCK_IF','COUNT','ERROR'].map(kind=><button key={kind} disabled={addDisabled}
      onClick={()=>add(kind)}>+ {operation({kind}).title}</button>)}
    <select aria-label="Verbindung ziehen" value={linkMode} onChange={e=>setLinkMode(e.target.value)}>
      <option value="main">Hauptanschluss</option><option value="shaft">Funktion · Welle</option>
      <option value="fluid">Funktion · Flüssigkeit</option><option value="device">Gerät · Link</option>
    </select>
    {linkMode==='device'&&<input aria-label="Gerätename" value={linkName} onChange={e=>setLinkName(e.target.value)}/>}
    <button onClick={json}>Projekt-JSON</button>
    <button onClick={()=>setModal('export')}>Export &amp; Material</button>
  </div>
  const inspector=<div className="sl-panel">
    {!n&&!scopeName&&<>
      <Field label="Fahrzeugname" value={p.name} readOnly={readOnly} onChange={v=>update((d,root)=>root.name=v)}/>
      <div className="sl-tools">
        <button disabled={readOnly} onClick={()=>load(rowExample(newBlock,emptyProject))}>Wellenstrecke</button>
        <button disabled={readOnly} onClick={()=>load(referenceDrill())}>Kettenbohrer laden</button>
        <button disabled={readOnly} onClick={()=>load(displayExample())}>Pultdemo · 42</button>
        <button disabled={readOnly} onClick={()=>load(emptyProject())}>Leeres Sublevel</button>
      </div>
      {p.outputs&&<button disabled={readOnly} onClick={()=>update(d=>delete d.outputs)}>Alle freien Blockausgänge übernehmen</button>}
    </>}
    {n&&result.failures.has(n.id)&&<div className="sl-failure" role="alert">
      {[...new Set(result.failures.get(n.id))].map(m=><div key={m}>{m}</div>)}
    </div>}
    {n&&result.notices.has(n.id)&&<div className="sl-notice" role="status">
      {[...new Set(result.notices.get(n.id))].map(m=><div key={m}>{m}</div>)}
    </div>}
    <fieldset disabled={readOnly}>
      <div className="sl-kicker">{scopeName?'ƒ '+scopeName:'FAHRZEUG'} {readOnly?' · NUR LESEN':''}</div>
      {n&&editFields()}
      <details open={!!scopeName}><summary>Parameter und Anschlüsse</summary>
        {Object.entries(def.params).map(([k,v])=><Field key={k} label={k} value={String(v)} onChange={s=>update(d=>d.params[k]=parse(s))}/>)}
        <button onClick={()=>nameDialog('Parameter')}>+ Parameter</button>
        {Object.entries(def.ports).map(([k,v])=><div key={k} className="sl-line">{k} · {v.id} / {v.port}<button onClick={()=>update(d=>delete d.ports[k])}>×</button></div>)}
      </details>
      {!n&&<div className="sl-explain"><h3>Block oder Baugruppe wählen</h3>
        <p>Wähle am Block unter „Anbauen“ die gewünschten Seitenausgänge. Verbinde den türkisfarbenen Blockausgang und die gelben Seiten mit „Block aneinander“ oder „Blockreihe“. Für ein bestimmtes Exemplar nutze „Blockseite“.</p>
        <p>Ein Doppelklick auf eine Leitung löst sie. Im Modell erzeugt „Anbauen“ die passenden Knoten.</p>
        <p>Mit Umschalt + Klick gruppierst du mehrere Knoten zu einer Funktion. Doppelklick öffnet ihre Definition.</p></div>}
      {def.links.map((l,i)=><div key={i} className="sl-line">{l.from} → {l.to} · {l.kind==='device'?l.name:l.kind==='fluid'?'Flüssigkeit':'Welle'}
        <button onClick={()=>update(d=>d.links.splice(i,1))}>×</button></div>)}
    </fieldset>
  </div>
  const dialog=modal&&<Modal title={({add:'Bauteil wählen',export:'Fahrzeug ausgeben',json:'Sublevel-Projekt'})[modal]||modal} className="sl-modal" onClose={()=>setModal('')}>
      {modal==='add'?<>
        <input type="search" data-autofocus aria-label="Bauteil suchen" placeholder="Suchen nach Block, Funktion oder Mod …" value={search} onChange={e=>setSearch(e.target.value)}/>
        {end&&!operation(n)&&<label className="sl-check"><input type="checkbox" checked={mount} onChange={e=>setMount(e.target.checked)}/>An {title(n)} · {labels[port]||port} anbauen</label>}
        {mount&&<Choice label="Eingang einer Baugruppe" options={{'':'Erster Anschluss',...options([...new Set(Object.values(p.functions).flatMap(d=>Object.keys(d.ports)))])}} value={inlet} onChange={setInlet}/>}
        <div className="sl-list">{[...Object.keys(p.functions).filter(k=>k!==scopeName).map(id=>({id,label:'ƒ '+id,call:true})),...Object.values(catalog)]
          .filter(x=>(x.label+' '+x.id).toLowerCase().includes(search.toLowerCase())).map(x=>
          <button key={x.id} onClick={()=>insert(x.id,x.call)}><strong>{x.label}</strong><small>{x.call?'Baugruppe':x.id}</small></button>)}</div>
      </>:modal==='export'?<>
        <label className="sl-check"><input type="checkbox" checked={survival} onChange={e=>setSurvival(e.target.checked)}/>Survival · Module und Räder aus dem Inventar einsetzen</label>
        {survival&&full.materials.has('create:creative_motor')&&<p className="sl-yellow">Der originale Kreativmotor ist im Survivalmodus regulär nicht erhältlich. Für eine baubare Variante den Motor in einer Kopie austauschen.</p>}
        <div className="sl-top">{['create','sable'].map(fmt=><button key={fmt} className="primary" disabled={!full.cells.length||!!full.errors.length} onClick={()=>compressedBlueprint(p,full,fmt,survival).then(blob=>download(file+(survival?'-survival-':'-')+fmt+'.nbt',blob)).catch(e=>setError(e.message))}>{fmt==='create'?'Create':'Sable'} · NBT</button>)}
          <button disabled={!control.file} onClick={()=>download(file+'.vehicle.json',new Blob([JSON.stringify(control.file)],{type:'application/json'}))}>Steuerungsdatei</button>
        </div>
        <p>Lege die NBT-Datei im Minecraft-Ordner unter <code>schematics</code> (Create) oder <code>Sable-Schematics</code> (Sable) ab. Die Steuerungsdatei gehört nach <code>graphstudio</code>. Baue das Fahrzeug in Ruheposition und öffne am Pult die Modulübersicht → GS.</p>
        {scopeName&&result.errors.map(m=><p key={'scope-'+m} className="sl-red">{scopeName} · {m}</p>)}
        {full.errors.map(m=><p key={m} className="sl-red">{m}</p>)}
        {control.error&&!full.errors.length&&<p className="sl-red">Steuerung · {control.error}</p>}
        {full.warnings.map(m=><p key={m} className="sl-yellow">{m}</p>)}
        <h3>Material · {full.cells.length} Blockpositionen</h3>
        <small>Richtwerte inklusive Einbauten. Den tatsächlichen Verbrauch der Baukanone im Spiel prüfen.</small>
        <div className="sl-material">{[...full.materials].map(([id,count])=><div className="sl-line" key={id}><span>{catalog[id]?.label||id}</span><b>{count} ×</b></div>)}</div>
      </>:modal==='json'?<>
        <textarea spellCheck={false} aria-label="Sublevel JSON" value={text} onChange={e=>setText(e.target.value)}/>
        <div className="sl-top"><button onClick={()=>download(file+'.sublevel.json',standaloneProject(p,readValue))}>Projekt herunterladen</button>
          <input type="file" accept=".json" onChange={e=>e.target.files[0]?.text().then(setText)}/>
          <button className="primary" disabled={readOnly} onClick={()=>attempt(()=>load(JSON.parse(text)))}>Übernehmen</button></div>
      </>:<form className="sl-top" onSubmit={e=>{e.preventDefault();attempt(submitName)}}><input data-autofocus placeholder="Name" value={text} onChange={e=>setText(e.target.value)}/><button className="primary">Anlegen</button></form>}
      {error&&<p role="alert" className="sl-red">{error}</p>}
    </Modal>
  const pick=(cell,face)=>{
    if(!cell)return focus(null)
    cell=result.cells.find(c=>c.path===cell.path)||cell
    const copies=result.assembly?.occurrences[cell.owner]||[]
    const index=copies.findIndex(ports=>Object.values(ports).some(p=>p.cell===cell))
    const k=Object.entries(copies[index]||result.available[cell.owner]||{}).find(([,v])=>v.cell===cell&&v.side===face)?.[0]
    focus(cell.owner,k||'')
    if(index>=0&&copies.length>1)setPicked({id:cell.owner,port:k,index})
    const owner=def.nodes.find(x=>x.id===cell.owner)
    if(owner?.call&&!k)setError('Interne Fläche · nur die benannten Anschlüsse sind verfügbar.')
    else setError('')
  }
  function disconnect(edge){
    if(readOnly||!edge)return
    if(edge.targetHandle===resultHandle)update(d=>d.outputs=outputs.filter(id=>id!==localId(edge.source)))
    else if(!isPart(edge.source)||(edge.sourceHandle==='out'||isSideHandle(edge.sourceHandle))&&edge.targetHandle!=='aux')setWire(localId(edge.target),edge.targetHandle,'')
    else update(d=>d.links.splice(Number(localId(edge.id).slice(1)),1))
  }
  function compatible(c){
    if(!isPart(c.source))return !scopeName&&isPart(c.target)&&!!cardSourceFor(c,p,cardValues)
    const source=localId(c.source)
    if(c.targetHandle===resultHandle)return enabled&&c.target===root.id&&c.sourceHandle==='out'&&output(def.nodes.find(n=>n.id===source))==='Block'
    if(!isPart(c.target))return false
    return (c.sourceHandle==='out'||isSideHandle(c.sourceHandle))?accepts(def,source,localId(c.target),c.targetHandle,c.sourceHandle,p):
      c.sourceHandle==='linkOut'&&c.targetHandle==='link'&&c.source!==c.target
  }
  function connectView(c){
    if(!compatible(c))return
    const source=localId(c.source)
    if(!isPart(c.source))return setWire(localId(c.target),c.targetHandle,'card:'+cardSourceFor(c,p,cardValues).node.id)
    if(c.targetHandle===resultHandle)update(d=>d.outputs=[...new Set([...(d.outputs||[]),source])])
    else connect({...c,source,target:localId(c.target)})
  }
  function editProject(fn){
    const next=copy(p)
    fn(scopeName?next.functions[scopeName]:next)
    return checkProject(next)
  }
  function move(moved){
    return editProject(d=>{
      for(const item of moved){
        const node=d.nodes.find(node=>partId(node.id)===item.id)
        if(node)node.xy={...item.position}
      }
    })
  }
  function duplicate(linked){
    const ids=new Map(selection.map(k=>[k,newId()]))
    const next=editProject(d=>{
      const copies=d.nodes.filter(x=>ids.has(x.id)).map(node=>{
        const item=copy(node),pos=layoutById[node.id]
        if(!linked)for(const port of cardInputs(item,p))if(port.source)setCardInput(item,port.id,'')
        item.id=ids.get(node.id)
        item.xy={x:pos.x+38,y:pos.y+50}
        for(const [key,id] of Object.entries(item.inputs||{})){
          if(linked&&ids.has(id))item.inputs[key]=ids.get(id)
          else clearWire(item,key)
        }
        if(item.member)item.member=ids.get(item.member)
        return item
      })
      d.nodes.push(...copies)
      if(linked)d.links.push(...d.links.filter(l=>ids.has(l.from)&&ids.has(l.to)).map(l=>({...l,from:ids.get(l.from),to:ids.get(l.to)})))
    })
    change(next);select([...ids.values()].map(partId))
  }
  const scene=useMemo(()=>{
    const selected=n&&(result.assembly?.trees[n.id]||result.cells.filter(c=>c.owner===n.id))
    const graph=scopeName?result:full
    const cells=previewMode==='selected'?(selected||[]):graph.cells
    const paths=new Set(selected?.map(c=>c.path))
    const highlighted=cells.filter(c=>paths.has(c.path))
    const endpoint=end&&{...end,cell:cells.find(c=>c.path===end.cell.path)}
    return {cells,highlighted,endpoint,collisions:graph.collisions}
  },[n,result,full,scopeName,previewMode,end])
  const preview={
    scene,pick,fitKey:'vehicle/'+workspace+'/'+scopeName+'/'+revision+'/'+(previewMode==='selected'?n?.id:'all'),
    exportFile:()=>setModal('export'),
    details:<>
      <div className="preview-meta" role="status">{scene.cells.length} {scene.cells.length===1?'Block':'Blöcke'}</div>
      <p className="preview-meta">{scopeName||p.name}</p>
      {previewMode==='selected'&&!n&&<p className="preview-meta">Wähle einen Block oder eine Baugruppe.</p>}
      <button className={errors.length?'sl-red':checked.warnings.length?'sl-yellow':'sl-green'} onClick={()=>setModal('export')}>
        {errors.length} Fehler<br/>{checked.warnings.length} {checked.warnings.length===1?'Hinweis':'Hinweise'}</button>
    </>
  }
  return {enabled,visible,scopeName,n,selection,outputs,nodes,edges,tools,dialog,inspector,preview,add,move,counts,
    hasNode:(next,id)=>{
      const project=next.studio?.sublevel
      const group=scopeName?project?.functions[scopeName]:project
      return !!group?.nodes.some(n=>partId(n.id)===id)
    },
    remove:()=>editProject(d=>removeParts(d,selection)),duplicate,compatible,connect:connectView,disconnect,
    open,focus,status:error||errors[0]||checked.warnings[0],invalid:!!(error||errors.length)}
}
