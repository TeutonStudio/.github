import {memo,useEffect,useMemo,useRef,useState} from 'react'
import {Background,Controls,Handle,MiniMap,Position,ReactFlow,useUpdateNodeInternals} from '@xyflow/react'
import {catalog,portsFor,compatible,compile,newGraph,newNode,connect,validateGraph,mergeVersions} from './lua-graph.mjs'
import {useWorkspace} from './Workspace.jsx'
import './script-studio.css'
const colors={SCRIPT:'#e8b85d',INT:'#8ecf70',COUNT:'#8ecf70',NUMBER:'#8ecf70',BOOLEAN:'#f18f93',STRING:'#66b5ff',POSITION:'#c59bff',VALUE:'#a2abb1'}
const display=t=>({SCRIPT:'Skript',INT:'Ganzzahl',COUNT:'Anzahl',NUMBER:'Zahl',BOOLEAN:'Boolean',STRING:'Text',POSITION:'Position',VALUE:'Wert'}[t]||t)
const ScriptNode=memo(function ScriptNode({id,data,selected}){
 const n=data.node,d=catalog[n.kind],ports=portsFor(n),update=useUpdateNodeInternals()
 const signature=ports.map(p=>p.id).join('|')
 useEffect(()=>update(id),[id,signature,update])
 return <div className={'diagram-node '+(selected?'selected ':'')+(n.kind==='RESULT'?'result-node':'')}>
  <div className="node-heading"><span className="node-symbol">◇</span><div><strong>{d.label}</strong><small>{display(d.output)}</small></div>
  {n.kind!=='RESULT'&&<Handle type="source" position={Position.Right} id="out" style={{background:colors[d.output]}} title={display(d.output)}/>}</div>
  {d.literal&&<div className="port">{String(n.params.value)}</div>}
  {ports.map(p=><div className="port" key={p.id}><Handle type="target" position={Position.Left} id={p.id} style={{background:colors[p.type]}} title={display(p.type)}/><span>{p.label}</span><small>{display(p.type)}</small></div>)}
 </div>
})
const nodeTypes={script:ScriptNode}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function Field({label,type,value,onChange}){
 const numeric=['INT','NUMBER','COUNT'].includes(type)
 return <label>{label}{type==='BOOLEAN'?<input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked)}/>:<input type={numeric?'number':'text'} step={type==='NUMBER'?'any':1} min={type==='COUNT'?0:undefined} value={value??''} onChange={e=>onChange(numeric?e.target.valueAsNumber:e.target.value)}/>}</label>
}
export default function ScriptStudio(){
 const {data,update}=useWorkspace()
 const fallback=useMemo(()=>newGraph(),[])
 const [loaded,setLoaded]=useState(false),[selected,setSelected]=useState(''),[edgeSelected,setEdgeSelected]=useState(''),[kind,setKind]=useState('PRINT'),[error,setError]=useState(''),[drag,setDrag]=useState({}),[past,setPast]=useState([]),[future,setFuture]=useState([])
 const file=useRef(null),graph=data.scriptDraft||fallback
 const versions=data.scriptVersions||[]
 const setGraph=next=>update(w=>({...w,scriptDraft:next}))
 useEffect(()=>{if(loaded)return;setLoaded(true);const key=new URLSearchParams(location.search).get('scriptId');const found=versions.find(v=>v.graph.id+'@'+v.version===key);if(found)setGraph(structuredClone(found.graph))},[loaded])
 const commit=next=>{try{validateGraph(next,{draft:true});setPast(p=>[...p.slice(-49),graph]);setFuture([]);setGraph(next);setError('')}catch(e){setError(e.message)}}
 const undo=()=>{if(!past.length)return;setFuture(f=>[graph,...f]);setGraph(past.at(-1));setPast(p=>p.slice(0,-1))}
 const redo=()=>{if(!future.length)return;setPast(p=>[...p,graph]);setGraph(future[0]);setFuture(f=>f.slice(1))}
 const byId=new Map(graph.nodes.map(n=>[n.id,n]))
 const current=byId.get(selected),d=current&&catalog[current.kind]
 const patch=next=>commit({...graph,nodes:graph.nodes.map(n=>n.id===current.id?next:n)})
 const patchParam=(id,v)=>{if(typeof v==='number'&&!Number.isFinite(v))return;patch({...current,params:{...current.params,[id]:v}})}
 const preview=useMemo(()=>{try{return {code:compile(graph)}}catch(e){return {error:e.message}}},[graph])
 const nodes=graph.nodes.map(n=>({id:n.id,type:'script',data:{node:n},position:drag[n.id]||{x:n.x,y:n.y},selected:n.id===selected}))
 const edges=graph.edges.map(e=>({id:e.to+':'+e.port,source:e.from,sourceHandle:'out',target:e.to,targetHandle:e.port,style:{stroke:colors[catalog[byId.get(e.from).kind].output],strokeWidth:1.7},selected:edgeSelected===e.to+':'+e.port}))
 const wire=c=>{try{commit(connect(graph,c.source,c.target,c.targetHandle))}catch(e){setError(e.message)}}
 const isValid=c=>{try{connect(graph,c.source,c.target,c.targetHandle);return true}catch{return false}}
 const remove=()=>{if(edgeSelected){commit({...graph,edges:graph.edges.filter(e=>e.to+':'+e.port!==edgeSelected)});setEdgeSelected('')}else if(current&&current.kind!=='RESULT'){commit({...graph,nodes:graph.nodes.filter(n=>n.id!==selected),edges:graph.edges.filter(e=>e.from!==selected&&e.to!==selected)});setSelected('')}}
 const save=()=>{try{const version=1+Math.max(0,...versions.filter(v=>v.graph.id===graph.id).map(v=>v.version));const next=mergeVersions(versions,[{version,graph:structuredClone(graph)}]);update(w=>({...w,scriptVersions:next,scriptDraft:graph}));setError('')}catch(e){setError(e.message)}}
 return <div className="script-studio"><div className="toolbar">
 <button onClick={()=>commit(newGraph())}>Neues Skript</button>
 <input aria-label="Graphname" value={graph.name} maxLength={120} onChange={e=>commit({...graph,name:e.target.value})}/>
 <button className="primary" onClick={save}>Graph speichern</button>
 <select aria-label="Skriptbibliothek" value="" onChange={e=>{const v=versions.find(v=>v.graph.id+'@'+v.version===e.target.value);if(v)commit(structuredClone(v.graph))}}><option value="">Skriptgraph öffnen …</option>{versions.map(v=><option key={v.graph.id+'@'+v.version} value={v.graph.id+'@'+v.version}>{v.graph.name} · v{v.version}</option>)}</select>
 <button onClick={()=>file.current.click()}>JSON öffnen</button><input ref={file} type="file" accept=".json" hidden onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{commit(JSON.parse(await f.text()))}catch(err){setError(err.message)}}}/>
 <button onClick={()=>download('skriptgraph.json',JSON.stringify(graph,null,2),'application/json')}>JSON exportieren</button>
 <button disabled={!preview.code} onClick={()=>download('main.lua',preview.code,'text/plain')}>Lua exportieren</button>
 <button onClick={undo} disabled={!past.length}>Rückgängig</button><button onClick={redo} disabled={!future.length}>Wiederholen</button>
 </div><div className="workbench"><section className="canvas-panel"><div className="panel-heading graph-heading"><span>Skriptgraph · {graph.nodes.length} Knoten</span><div className="button-row"><select aria-label="Knotentyp" value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(catalog).filter(([id])=>id!=='RESULT').map(([id,v])=><option key={id} value={id}>{v.label}</option>)}</select><button onClick={()=>{const n=newNode(kind,80+graph.nodes.length*12,60+graph.nodes.length*18);commit({...graph,nodes:[...graph.nodes,n]});setSelected(n.id)}}>+ Knoten</button></div></div>
 <div className="canvas"><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView colorMode="dark" onlyRenderVisibleElements deleteKeyCode={null} onConnect={wire} isValidConnection={isValid} onNodeClick={(_,n)=>{setSelected(n.id);setEdgeSelected('')}} onEdgeClick={(_,e)=>{setEdgeSelected(e.id);setSelected('')}} onPaneClick={()=>{setSelected('');setEdgeSelected('')}} onNodeDrag={(_,n)=>setDrag({[n.id]:n.position})} onNodeDragStop={(_,n)=>{setDrag({});commit({...graph,nodes:graph.nodes.map(v=>v.id===n.id?{...v,x:n.position.x,y:n.position.y}:v)})}}><Background gap={22}/><Controls showInteractive={false}/><MiniMap pannable zoomable/></ReactFlow></div>
 <div className="canvas-footer" role="status">{error||'Skriptwerte über typisierte Anschlüsse komponieren. Keine Ablaufleitungen.'}</div></section>
 <div className="side"><section className="preview-panel"><div className="panel-heading">Lua-Vorschau · CC:Tweaked</div><pre className="lua-preview">{preview.code||preview.error}</pre><p className="hint">Quelltext wird nicht im Browser ausgeführt. Experimenteller Compiler.</p></section>
 <section className="inspector"><div className="panel-heading">Inspektor</div><div className="inspector-body">{current?<><h2>{d.label}</h2><p className="hint">Ausgang: {display(d.output)}</p>{d.literal&&<Field label="Wert" type={d.output} value={current.params.value} onChange={v=>patchParam('value',v)}/>}
 {portsFor(current).map((p,i)=>{const incoming=graph.edges.find(e=>e.to===current.id&&e.port===p.id);return <fieldset key={p.id}><legend>{p.label} · {display(p.type)}</legend><label>Quelle<select value={incoming?.from||''} onChange={e=>e.target.value?wire({source:e.target.value,target:current.id,targetHandle:p.id}):commit({...graph,edges:graph.edges.filter(v=>v.to!==current.id||v.port!==p.id)})}><option value="">Offen</option>{graph.nodes.filter(n=>n.id!==current.id&&compatible(catalog[n.kind].output,p.type)).map(n=><option key={n.id} value={n.id}>{catalog[n.kind].label} · {n.id.slice(0,6)}</option>)}</select></label>
 {!incoming&&p.type!=='SCRIPT'&&<Field label="Wert" type={p.type==='VALUE'?'STRING':p.type} value={current.params[p.id]??p.value} onChange={v=>patchParam(p.id,v)}/>}
 {d.variadic&&<div className="button-row"><button disabled={i===0} onClick={()=>{const slots=[...current.slots];[slots[i-1],slots[i]]=[slots[i],slots[i-1]];patch({...current,slots})}}>↑</button><button disabled={i===current.slots.length-1} onClick={()=>{const slots=[...current.slots];[slots[i+1],slots[i]]=[slots[i],slots[i+1]];patch({...current,slots})}}>↓</button><button disabled={current.slots.length<=1} onClick={()=>commit({...graph,nodes:graph.nodes.map(n=>n.id===current.id?{...n,slots:n.slots.filter(s=>s!==p.id)}:n),edges:graph.edges.filter(e=>e.to!==current.id||e.port!==p.id)})}>Entfernen</button></div>}</fieldset>})}
 {d.variadic&&<button disabled={current.slots.length>=64} onClick={()=>patch({...current,slots:[...current.slots,crypto.randomUUID()]})}>+ Aktion</button>}</>:<p className="hint">Knoten oder Verbindung auswählen.</p>}
 <button disabled={!edgeSelected&&(!current||current.kind==='RESULT')} onClick={remove}>Auswahl löschen</button></div></section></div></div></div>
}
