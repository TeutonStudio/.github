import {useEffect,useState} from 'react'
import {aeroworksTypedExamples,aeroworksTypedGraph,aeroworksTypedDocument} from './aeroworks-examples.js'
import {importScript} from './studio-graph.js'

export function AeroworksLibrary() {
  const [demos,setDemos]=useState(null), [error,setError]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    fetch('../lua-projects/cc-aeroworks.json',{signal:controller.signal}).then(response=>{
      if(!response.ok)throw new Error('Die Pult-Demos fehlen im Build.')
      return response.json()
    }).then(setDemos).catch(error=>{if(!controller.signal.aborted)setError(error.message)})
    return ()=>controller.abort()
  },[])
  const list=(items,link)=><ul className="lua-project-results">
    {items.map(item=><li key={item.id}>
      <a href={link(item)}><strong>{item.title}</strong></a>
      <p>{item.mode} · {item.prerequisite}{item.writes?' · Ändert Zustand':''}</p>
    </li>)}
  </ul>
  return <main className="studio lua-project lua-project-inspector-body">
    <h2>CC-Aeroworks · Pult-Demos</h2>
    <h3>Typisierte Graphen</h3>
    {list(aeroworksTypedExamples,item=>'?editor=graph&luaProject=cc-aeroworks&example='+item.id)}
    <h3>Mitgelieferte Lua-Demos</h3>
    {error?<p role="alert">{error}</p>:demos?list(demos,item=>'?editor=graph&luaProject='+item.slug+'&luaGraph='+encodeURIComponent(item.graph)):
      <p role="status">Pult-Demos werden geladen …</p>}
  </main>
}

export function AeroworksExample({id,Studio}) {
  try {
    const document=aeroworksTypedDocument(importScript(aeroworksTypedGraph(id)),id)
    const identity=document.id
    return <Studio mode="building" active importedEntry={{id:identity+'@1',documentId:identity,version:1,mode:'building',name:document.name,document}}/>
  } catch(error) {
    return <p role="alert">{error.message}</p>
  }
}
