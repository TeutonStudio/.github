// Deliberately fail on upstream layout changes instead of silently publishing a broken overlay.
const once=(text,old,next)=>{
 const i=text.indexOf(old)
 if(i<0||text.indexOf(old,i+old.length)>=0)throw new Error('Expected exactly one upstream anchor: '+old.slice(0,100))
 return text.slice(0,i)+next+text.slice(i+old.length)
}
export function patchFiles(files){
 let main=files['main.jsx']
 main=once(main,"const Preview = lazy(() => import('./Preview.jsx'))","const ScriptStudio = lazy(() => import('./ScriptStudio.jsx'))\nconst Preview = lazy(() => import('./Preview.jsx'))")
 main=once(main,"const initialMode = query.get('editor') === 'form' || query.get('graph') === 'copycat' ? 'form' : 'building'","const initialMode = query.get('editor') === 'script' ? 'script' : query.get('editor') === 'form' || query.get('graph') === 'copycat' ? 'form' : 'building'")
 main=once(main,"<span>COPYCAT ARCHITECT · {model.release}</span>","<span>TEUTONSTUDIO · COPYCAT {model.release} · CC:TWEAKED</span>")
 main=once(main,`<button type="button" aria-pressed={mode === 'building'} onClick={() => setMode('building')}>Gebäudegraph</button>`, `<button type="button" aria-pressed={mode === 'building'} onClick={() => setMode('building')}>Gebäudegraph</button>
        <button type="button" aria-pressed={mode === 'script'} onClick={() => setMode('script')}>Skriptgraph (Alpha)</button>`)
 main=once(main,"<main>\n      <Studio","<main>\n      {mode === 'script' && <Suspense fallback={<p>Skriptgraph wird geladen …</p>}><ScriptStudio /></Suspense>}\n      <Studio")
 let storage=files['storage.js']
 storage="import {validateGraph,mergeVersions} from './lua-graph.mjs'\n"+storage
 storage=once(storage,"  return value\n}","  value.scriptVersions = mergeVersions([], value.scriptVersions || [])\n  if(value.scriptDraft) validateGraph(value.scriptDraft,{draft:true})\n  return value\n}")
 let workspace=files['Workspace.jsx']
 workspace="import {mergeVersions} from './lua-graph.mjs'\n"+workspace
 workspace=once(workspace,"        mods: [...new Map([...data.mods, ...restored.mods].map(item => [item.repo, item])).values()] }))", "        mods: [...new Map([...data.mods, ...restored.mods].map(item => [item.repo, item])).values()],\n        scriptVersions:mergeVersions(data.scriptVersions,restored.scriptVersions),\n        scriptDraft:data.scriptDraft||restored.scriptDraft }))")
 workspace=once(workspace,"{data.graphs.length} gespeicherte Graphen · {data.nodeGroups.length} Knotengruppen.","{data.graphs.length} Geometriegraphen · {data.nodeGroups.length} Knotengruppen · {(data.scriptVersions||[]).length} Skriptgraphversionen.")
 workspace=once(workspace,"          <p>Die Daten bleiben in diesem Browser","          <h3>Skriptgraphen</h3>\n          {(data.scriptVersions||[]).map(v=><article className=\"saved-entry\" key={v.graph.id+'@'+v.version}><strong>{v.graph.name}</strong><small>CC:Tweaked · v{v.version}</small><a href={'?editor=script&scriptId='+encodeURIComponent(v.graph.id+'@'+v.version)}>Öffnen</a></article>)}\n          <p>Die Daten bleiben in diesem Browser")
 return {'main.jsx':main,'storage.js':storage,'Workspace.jsx':workspace}
}
