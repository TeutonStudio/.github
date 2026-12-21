import {useEffect,useState} from 'react'
import {aeroworksTypedExamples,aeroworksTypedGraph,aeroworksTypedDocument} from './aeroworks-examples.js'
import {importScript} from './studio-graph.js'
import './lua-project.css'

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
  return <main className="studio lua-project lua-project-inspector-body desk-library">
    <h2>CC-Aeroworks · Pult-Demos</h2>
    <section className="desk-starter" aria-labelledby="desk-title">
      <h3 id="desk-title">Skript für den Deskcomputer erstellen</h3>
      <p>Wähle die freie Anzeige in deiner stationären Pultreihe. Die Zählung beginnt bei 1 und überspringt gebundene Anzeigen.</p>
      <form method="get">
        <input type="hidden" name="editor" value="graph"/>
        <input type="hidden" name="luaProject" value="cc-aeroworks"/>
        <label>Anzeige Nr.<input name="display" type="number" min="1" defaultValue="1" required/></label>
        <label>Zahl<input name="value" type="number" min="-99" max="999" defaultValue="42" required/></label>
        <button type="submit" name="example" value="embedded">Zahl als Graph öffnen</button>
        <button type="submit" name="example" value="desk-touch">Touch-Graph öffnen</button>
      </form>
      <p>Der Touch-Graph zeigt bei jedem Tippen die Spaltennummer an. Er braucht einen Advanced-Computer und ein Advanced-Display.
        Beide Programme lassen sich als Lua oder als Graphpaket für CCVisual exportieren.</p>
    </section>
    <div className="desk-examples">
      <section>
        <h3>Typisierte Graphen</h3>
        {list(aeroworksTypedExamples,item=>'?editor=graph&luaProject=cc-aeroworks&example='+item.id)}
      </section>
      <section>
        <h3>Mitgelieferte Lua-Demos</h3>
        {error?<p role="alert">{error}</p>:demos?list(demos,item=>'?editor=graph&luaProject='+item.slug+'&luaGraph='+encodeURIComponent(item.graph)):
          <p role="status">Pult-Demos werden geladen …</p>}
      </section>
    </div>
  </main>
}

export function AeroworksExample({id,Studio}) {
  try {
    const query=new URLSearchParams(window.location.search)
    const options={display:Number(query.get('display')??1),value:Number(query.get('value')??42)}
    const document=aeroworksTypedDocument(importScript(aeroworksTypedGraph(id,options)),id)
    const identity=document.id
    return <Studio mode="building" active importedEntry={{id:identity+'@1',documentId:identity,version:1,mode:'building',name:document.name,document}}/>
  } catch(error) {
    return <p role="alert">{error.message}</p>
  }
}
