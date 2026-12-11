import {useEffect,useMemo,useState} from 'react'
import {Background,Controls,Handle,Position} from '@xyflow/react'
import {GraphCanvas} from './GraphCanvas.jsx'
import {luaProjectRelations,projectReference,projectSource,projectSourceUrl,loadLuaProject} from './lua-project-model.js'
import './lua-project.css'

const kinds={project:'Lua-Projekt',folder:'Ordner',module:'Lua-Datei',function:'Lua-Funktion'}
const noDrag=()=>{}

function ProjectNode({data,selected}) {
  return <div className={`lua-project-node${selected?' is-selected':''}`}>
    {!data.origin && <Handle type="target" position={Position.Left} isConnectable={false}/>}
    <strong>{data.name}</strong>
    <small>{data.detail}</small>
    {data.origin && <Handle type="source" position={Position.Right} isConnectable={false}/>}
  </div>
}
const nodeTypes={luaProject:ProjectNode}
const locationText=graph=>graph.file ? graph.file+':'+graph.line : kinds[graph.kind]

export function LuaProject({projectName}) {
  const [project,setProject]=useState(null), [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    loadLuaProject(projectName).then(project=>{if(active)setProject(project)})
      .catch(error=>{if(active)setError(error.message)})
    return ()=>{active=false}
  },[projectName])
  if(error)return <main><p role="alert">{error}</p></main>
  if(!project)return <main><p role="status">Lua-Projekt wird geladen …</p></main>
  return <main><ProjectGraph project={project}/></main>
}

function ProjectGraph({project}) {
  const [trail,setTrail]=useState([])
  const [current,setCurrent]=useState({id:project.root,selected:null,viewport:null,query:''})
  const [flow,setFlow]=useState(null)
  const [search,setSearch]=useState('')
  const graph=project.documents[current.id]
  const selected=graph.graph.nodes.find(node=>node.id===current.selected)
  const target=projectReference(project,selected)
  const nodeQuery=current.query.trim().toLocaleLowerCase('de')
  const visible=useMemo(()=>graph.graph.nodes.filter(node=>
    [node.name,node.libraryReference.name,luaProjectRelations[node.relation]].some(value=>value?.toLocaleLowerCase('de').includes(nodeQuery))
  ),[graph,nodeQuery])
  const docs=useMemo(()=>Object.values(project.documents),[project])
  const results=useMemo(()=>{
    const query=search.trim().toLocaleLowerCase('de')
    if(query.length<2)return []
    return docs.filter(item=>item.kind!=='project' && [item.name,item.file].some(value=>value?.toLocaleLowerCase('de').includes(query))).slice(0,30)
  },[docs,search])
  const saveView=()=>({...current,viewport:flow?.getViewport() || current.viewport})
  const returnTo=index=>{
    setCurrent(trail[index])
    setTrail(trail.slice(0,index))
    setFlow(null)
    setSearch('')
  }
  const open=id=>{
    if(id===current.id)return
    const ancestor=trail.findIndex(parent=>parent.id===id)
    if(ancestor>=0){returnTo(ancestor);return}
    setTrail([...trail,saveView()])
    setCurrent({id,selected:null,viewport:null,query:''})
    setFlow(null)
    setSearch('')
  }
  const openReference=node=>{
    const ref=projectReference(project,node)
    if(ref)open(ref.id)
  }
  const nodes=useMemo(()=>{
    const columnHeight=Math.min(8,Math.max(3,Math.ceil(Math.sqrt(visible.length))))
    return [{id:'origin',type:'luaProject',position:{x:0,y:95*(columnHeight-1)/2},
      data:{name:graph.name,detail:kinds[graph.kind],origin:true}},...visible.map((node,index)=>({
        id:node.id,type:'luaProject',selected:node.id===current.selected,
        position:{x:350+Math.floor(index/columnHeight)*300,y:(index%columnHeight)*95},
        data:{name:node.name,detail:luaProjectRelations[node.relation] || 'Graphreferenz'}
      }))]
  },[graph,visible,current.selected])
  const edges=useMemo(()=>visible.map(node=>({id:'edge:'+node.id,source:'origin',target:node.id,
    style:{stroke:node.relation==='call'?'#d8b260':'#83b1c6',strokeWidth:1.6}})),[visible])
  const shown=target || graph
  const source=projectSource(project,shown)
  const refLine=selected?.lines?.[0]
  return <div className="studio lua-project">
    <div className="workbench lua-project-workbench">
      <section className="canvas-panel" aria-label="Lua-Graph">
        <nav className="graph-breadcrumb" aria-label="Graphpfad">
          <button type="button" disabled={!trail.length} onClick={()=>returnTo(trail.length-1)}>← Zurück</button>
          <ol>{trail.map((parent,index)=><li key={parent.id}>
            <button type="button" onClick={()=>returnTo(index)}>{project.documents[parent.id].name}</button><span aria-hidden="true">›</span>
          </li>)}<li aria-current="page"><strong>{graph.name}</strong></li></ol>
        </nav>
        <div className="panel-heading lua-project-heading">
          <span>{kinds[graph.kind]} · {visible.length} {visible.length===1?'Referenz':'Referenzen'}</span>
          <input type="search" aria-label="Graphreferenzen filtern" placeholder="Referenzen filtern …" value={current.query}
            onChange={event=>setCurrent({...current,query:event.target.value})}/>
        </div>
        <div className="canvas">
          <GraphCanvas key={current.id+':'+nodeQuery} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={setFlow}
            onNodesChange={noDrag} onNodeDragStop={noDrag} nodesDraggable={false} nodesConnectable={false}
            edgesReconnectable={false} zoomOnDoubleClick={false} deleteKeyCode={null} fitView={!current.viewport || Boolean(nodeQuery)} defaultViewport={current.viewport || undefined}
            fitViewOptions={{padding:.12,maxZoom:1.05}} minZoom={.035} maxZoom={2}
            onNodeClick={(_,node)=>setCurrent({...current,selected:node.id})}
            onNodeDoubleClick={(_,node)=>openReference(graph.graph.nodes.find(ref=>ref.id===node.id))}
            onPaneClick={()=>setCurrent({...current,selected:null})}
            onlyRenderVisibleElements colorMode="dark" aria-label="Lua-Projektgraph">
            <Background gap={22} size={1} color="#46606d"/><Controls showInteractive={false}/>
          </GraphCanvas>
        </div>
        <div className="canvas-footer">Statische Quellansicht · v1 · {project.revision.slice(0,12)}</div>
      </section>
      <aside className="inspector lua-project-inspector" aria-label="Lua-Inspektor">
        <div className="panel-heading">Lua-Inspektor</div>
        <div className="lua-project-inspector-body">
          <label>Im Projekt suchen<input type="search" aria-label="Im Projekt suchen" placeholder="Dateipfad oder Funktionsname"
            value={search} onChange={event=>setSearch(event.target.value)}/></label>
          {search.trim().length>=2 && <ul className="lua-project-results">
            {results.map(item=><li key={item.id}><button type="button" onClick={()=>open(item.id)}>
              <strong>{item.name}</strong><small>{locationText(item)}</small>
            </button></li>)}
            {!results.length && <li>Keine passenden Graphen.</li>}
          </ul>}
          <h2>{shown.name}</h2>
          {target && <>
            <p>{luaProjectRelations[selected.relation]} · {selected.libraryReference.name} · v{selected.libraryReference.version}</p>
            <button type="button" className="primary" onClick={()=>openReference(selected)}>Referenzierten Graph öffnen</button>
            {refLine && <p><a href={projectSourceUrl(project,graph,refLine)} target="_blank" rel="noreferrer">Verweis im Quellcode, Zeile {refLine} ↗</a></p>}
          </>}
          {shown.file && <>
            <a className="lua-edit-link" href={'?editor=graph&luaProject='+encodeURIComponent(project.slug || project.name)+'&luaGraph='+encodeURIComponent(shown.id)}>Im Graph-Editor bearbeiten</a>
            <p>{shown.file} · Zeilen {shown.line}–{shown.endLine}</p>
            {shown.kind==='function' && <p>Parameter {shown.params?.join(', ') || 'keine'}</p>}
            {projectSourceUrl(project,shown) && <a href={projectSourceUrl(project,shown)} target="_blank" rel="noreferrer">Original auf GitHub ↗</a>}
            <pre className="lua-project-source" tabIndex={0} aria-label="Lua-Quelltext">{source}</pre>
          </>}
          {!shown.file && <p>Wähle eine Graphreferenz auf der Karte. Per Doppelklick öffnest du den Zielgraphen.</p>}
          {shown.unresolved?.length>0 && <details>
            <summary>{shown.unresolved.length} Aufrufe ohne statisch aufgelöstes Ziel</summary>
            <ul>{shown.unresolved.map(call=><li key={call.label}>
              <a href={projectSourceUrl(project,shown,call.lines[0])} target="_blank" rel="noreferrer">{call.label}</a>
              {' · Zeile '+call.lines.join(', ')}
            </li>)}</ul>
          </details>}
          {graph.kind==='project' && !target && <details><summary>Lizenz des Lua-Projekts</summary><pre className="lua-project-source">{project.license}</pre></details>}
        </div>
      </aside>
    </div>
  </div>
}
