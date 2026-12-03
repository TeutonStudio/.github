import test from 'node:test'
import assert from 'node:assert/strict'
import {compile,connect,newNode,validateGraph,mergeVersions} from '../overlay/lua-graph.mjs'
const n=(kind,id,params={},slots)=>({...newNode(kind,0,0,id),params,...(slots?{slots}: {})})
const g=(nodes,edges)=>({format:'graphstudio.declarative-lua',schema:1,id:'g',name:'test',nodes,edges})
const e=(from,to,port)=>({from,to,port})
test('sequence preserves action ordering and repeated action occurrences',()=>{
 const graph=g([n('RESULT','r'),n('SEQUENCE','s',{},['a','b','c']),n('TURTLE_FORWARD','f'),n('TURTLE_RIGHT','t')],[e('s','r','body'),e('f','s','a'),e('t','s','b'),e('f','s','c')])
 assert.equal(compile(graph),'turtle.forward()\nturtle.turnRight()\nturtle.forward()\n')
})
test('shared stable expression is emitted once at its first use',()=>{
 const graph=g([n('RESULT','r'),n('SEQUENCE','s',{},['a','b']),n('PRINT','p'),n('PRINT','q'),n('ADD','sum',{b:2}),n('ARG_NUMBER','arg')],[e('s','r','body'),e('p','s','a'),e('q','s','b'),e('sum','p','value'),e('sum','q','value'),e('arg','sum','a')])
 assert.equal(compile(graph),'local _gs1 = (tonumber(arg[1]) + 2)\nprint(_gs1)\nprint(_gs1)\n')
})
test('volatile reads stay live across consumers and loops',()=>{
 const graph=g([n('RESULT','r'),n('WHILE','w'),n('REDSTONE_IN','read'),n('REDSTONE_OUT','write')],[e('w','r','body'),e('read','w','condition'),e('write','w','body'),e('read','write','value')])
 assert.equal(compile(graph),'while redstone.getInput("left") do\n    redstone.setOutput("right", redstone.getInput("left"))\nend\n')
})
test('short-circuit and conditional body stay lazy',()=>{
 const graph=g([n('RESULT','r'),n('IF','i'),n('AND','a',{a:false}),n('REDSTONE_IN','read'),n('PRINT','p')],[e('i','r','body'),e('a','i','condition'),e('read','a','b'),e('p','i','yes')])
 assert.match(compile(graph),/if \(false and redstone.getInput\("left"\)\) then/)
})
test('bad edges and cycles rejected',()=>{
 const graph=g([n('RESULT','r'),n('SEQUENCE','s'),n('SEQUENCE','t'),n('INT','i',{value:1})],[])
 assert.throws(()=>connect(graph,'i','r','body'),/Inkompatible/)
 assert.throws(()=>connect(connect(graph,'s','t','a'),'t','s','a'),/Zyklus/)
 assert.throws(()=>compile(graph),/Skriptanschluss/)
})
test('Lua string quoting does not emit JSON unicode escapes',()=>{
 const graph=g([n('RESULT','r'),n('PRINT','p',{value:'ä\n"\\'})],[e('p','r','body')])
 assert.equal(compile(graph),'print("ä\\010\\"\\\\")\n')
})
test('versions immutable on merge',()=>{
 const graph=g([n('RESULT','r'),n('PRINT','p')],[e('p','r','body')])
 const a={graph,version:1};assert.equal(mergeVersions([a],[a]).length,1)
 assert.throws(()=>mergeVersions([a],[{version:1,graph:{...graph,name:'changed'}}]),/Versionskonflikt/)
})
