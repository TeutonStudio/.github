import {useEffect,useMemo,useState} from 'react'
import {createLuaEditorProject} from './lua-project-editor.js'
import {loadLuaProject} from './lua-project-model.js'
import {importLuaProjectCard} from './studio-graph.js'

export function LuaProjectEntry({projectName,graphId,Studio}) {
  const [project,setProject]=useState(null), [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    loadLuaProject(projectName).then(project=>{if(active)setProject(createLuaEditorProject(project))})
      .catch(error=>{if(active)setError(error.message)})
    return ()=>{active=false}
  },[projectName])
  const opened=useMemo(()=>{
    if(!project)return null
    try {
      const card=project.card(graphId)
      if(!card)throw new Error('Diesen Lua-Graphen über die Projektübersicht oder eine Graphreferenz öffnen.')
      return {entry:luaProjectEntry(card)}
    } catch(error) {return {error:error.message}}
  },[project,graphId])
  if(error || opened?.error)return <p role="alert">{error || opened.error}</p>
  if(!opened)return <p role="status">Importierter Lua-Graph wird geladen …</p>
  return <Studio mode="building" active project={project} importedEntry={opened.entry}/>
}

export function luaProjectEntry(source) {
  return {id:source.id+'@1',documentId:source.id,version:1,mode:'building',name:source.name,
    collection:'luaProject',document:importLuaProjectCard(source),materials:{}}
}
