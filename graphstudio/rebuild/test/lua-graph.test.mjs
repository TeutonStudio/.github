import test from 'node:test'
import assert from 'node:assert/strict'
import {compile,connect,newNode,validateGraph,mergeVersions,portsFor} from '../overlay/lua-graph.mjs'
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
test('Redstone normalizes German text and Seite nodes while ordinary text stays intact',()=>{
 const nodes=[
   n('RESULT','r'), n('SEQUENCE','s',{},['a','b','c']),
   n('REDSTONE_ANALOG_OUT','analog',{value:7}), n('REDSTONE_OUT','digital',{side:'OBEN',value:true}),
   n('PRINT','print'), n('STRING','text',{value:'  Vorne '}), n('SIDE','side',{value:'back'}),
 ]
 const edges=[
   e('s','r','body'),e('analog','s','a'),e('digital','s','b'),e('print','s','c'),
   e('side','analog','side'),e('text','digital','side'),e('text','print','value'),
 ]
 assert.equal(compile(g(nodes,edges)), 'redstone.setAnalogOutput("back", 7)\nredstone.setOutput("front", true)\nprint("  Vorne ")\n')
 assert.match(compile(g(nodes,edges.filter(edge=>edge.to!=='digital'))), /redstone\.setOutput\("top"/)
 nodes.find(node=>node.id==='text').params.value='Nord'
 assert.throws(()=>compile(g(nodes,edges)),/Unbekannte Redstone-Seite/)
})
test('two Boolean inputs compile all four routes in the requested order and read each input once',()=>{
 const branch=n('IF','i',{twoConditions:true})
 assert.deepEqual(portsFor(branch).map(port=>port.id),['yes','condition','both','condition2','secondOnly','no'])
 const ports=['yes','both','secondOnly','no']
 const nodes=[
   n('RESULT','r'),branch,n('REDSTONE_IN','first',{side:'links'}),n('REDSTONE_IN','second',{side:'rechts'}),
   ...ports.map((port,index)=>n('PRINT',port,{value:index+1})),
 ]
 const graph=g(nodes,[e('i','r','body'),e('first','i','condition'),e('second','i','condition2'),...ports.map(port=>e(port,'i',port))])
 assert.equal(compile(graph),`local _gs1 = redstone.getInput("left")
local _gs2 = redstone.getInput("right")
if _gs1 then
    if _gs2 then
        print(2)
    else
        print(1)
    end
else
    if _gs2 then
        print(3)
    else
        print(4)
    end
end
`)
})
test('versions immutable on merge',()=>{
 const graph=g([n('RESULT','r'),n('PRINT','p')],[e('p','r','body')])
 const a={graph,version:1};assert.equal(mergeVersions([a],[a]).length,1)
 assert.throws(()=>mergeVersions([a],[{version:1,graph:{...graph,name:'changed'}}]),/Versionskonflikt/)
})
