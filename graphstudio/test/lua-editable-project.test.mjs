import assert from 'node:assert/strict'
import test from 'node:test'
import {buildLuaProject} from '../scripts/lua-project.mjs'
import {createLuaEditorProject} from '../adapters/copycat/web/src/lua-project-editor.js'
import {exportLuaSyntax,freezeLuaSources,luaDraftResolver,renderLuaSyntax} from '../adapters/copycat/web/src/lua-syntax.js'

const files={
  'startup.lua':'local power = require("util.power")\nreturn power\n',
  'util/power.lua':`-- Signed arithmetic
local power = {}
function power.scale(x)
    -- Preserve these comments and this spelling.
    local callback = function(n) return 0x10 + n end
    return (callback(x) - 2)
end
return power
`,
  'large.lua':'local t = {\n'+Array.from({length:500},(_,i)=>'  '+i+',').join('\n')+'\n}\nreturn t\n',
}
const project=buildLuaProject(files,{name:'test',revision:'a'.repeat(40)})
const makeCard=({id,name,graphNodes,rootId,source})=>({
  id,name,graph:{nodes:[...graphNodes,{id:'result',resultType:'PROGRAM',resultSource:rootId}]},studio:{luaSource:source}
})
const moduleId='module:util/power.lua'
const isRef=(node,relation)=>node.libraryReference?.relation===relation

test('structural cards round-trip the exact source, formatting and lexical scope',()=>{
  const editor=createLuaEditorProject(project)
  for(const entry of Object.values(project.documents).filter(entry=>entry.file)) {
    const card=makeCard(editor.card(entry.id))
    assert.equal(renderLuaSyntax(card),files[entry.file].slice(entry.start,entry.end))
    assert.match(exportLuaSyntax(card),/\S/)
  }
  const startup=makeCard(editor.card('module:startup.lua'))
  const requireNode=startup.graph.nodes.find(node=>isRef(node,'require'))
  assert.match(requireNode.name,/require/)
  assert.equal(editor.fromReference(requireNode.libraryReference).source.graphId,moduleId)
  assert.equal(editor.fromReference({...requireNode.libraryReference,version:2}),null)
})

test('node edits flow from nested functions into a module and can be frozen for exchange',()=>{
  const editor=createLuaEditorProject(project)
  const module=makeCard(editor.card(moduleId))
  const outerRef=module.graph.nodes.find(node=>isRef(node,'definition')).libraryReference
  const outer=makeCard(editor.fromReference(outerRef))
  const callbackRef=outer.graph.nodes.find(node=>isRef(node,'definition')).libraryReference
  const callback=makeCard(editor.fromReference(callbackRef))
  const token=callback.graph.nodes.find(node=>node.params?.pieces[0]==='0x10')
  token.params.pieces[0]='0x20'
  const drafts=new Map([[outer.id,outer],[callback.id,callback]])
  const resolve=ref=>drafts.get(ref.documentId)
  assert.match(exportLuaSyntax(callback),/^return function\(n\) return 0x20 \+ n end/)
  assert.equal(exportLuaSyntax(module,{resolve}),files['util/power.lua'].replace('0x10','0x20'))
  const frozen=JSON.parse(JSON.stringify(freezeLuaSources(module,resolve)))
  assert.equal(exportLuaSyntax(frozen),exportLuaSyntax(module,{resolve}))
  const changed=structuredClone(callback)
  changed.graph.nodes.find(node=>node.id===token.id).params.pieces[0]='('
  assert.throws(()=>exportLuaSyntax(changed),/Ungültiges Lua im Export/)
  assert.equal(exportLuaSyntax(module),files['util/power.lua'])
  const onlyCallback=luaDraftResolver([{document:{name:'Vorhandener Entwurf'}},{fileIdentity:callback.id,document:callback}])
  assert.equal(exportLuaSyntax(module,{resolve:onlyCallback}),files['util/power.lua'].replace('0x10','0x20'))
})

test('large expressions open across bounded subgraphs and rebuild on a fresh editor session',()=>{
  const editor=createLuaEditorProject(project),card=makeCard(editor.card('module:large.lua'))
  const queue=card.graph.nodes.filter(node=>isRef(node,'fragment')).map(node=>node.libraryReference)
  const fresh=createLuaEditorProject(project)
  assert.ok(queue.length)
  let visited=0
  while(queue.length) {
    const fragment=makeCard(fresh.fromReference(queue.shift()))
    assert.ok(fragment.graph.nodes.length<=96)
    queue.push(...fragment.graph.nodes.filter(node=>isRef(node,'fragment')).map(node=>node.libraryReference))
    visited++
  }
  assert.ok(visited>1)
  assert.equal(exportLuaSyntax(card),files['large.lua'])
})
