import {useState} from 'react'

export function LuaNodeSearch({nodes,onChoose}) {
  const [query,setQuery]=useState('')
  const needle=query.trim().toLocaleLowerCase('de')
  const results=needle ? nodes.filter(({data})=>data.node.name?.toLocaleLowerCase('de').includes(needle)).slice(0,20) : []
  return <div className="lua-node-search">
    <input type="search" aria-label="Lua-Knoten suchen" placeholder="Lua-Knoten suchen …" value={query} onChange={event=>setQuery(event.target.value)}/>
    {needle && <ul aria-label="Gefundene Lua-Knoten">
      {results.map(node=><li key={node.id}><button type="button" onClick={()=>{onChoose(node);setQuery('')}}>{node.data.node.name}</button></li>)}
      {!results.length && <li>Keine passenden Knoten.</li>}
    </ul>}
  </div>
}
