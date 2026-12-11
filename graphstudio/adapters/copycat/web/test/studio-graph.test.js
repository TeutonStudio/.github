import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as native from '../src/generated/engine.mjs'
import {newNode,previewGraph} from '../src/studio-engine.mjs'
import {newCard,openCard,selectionCard} from '../src/cards.js'
import {replaceNodes,inspect,connections,applyWires,writeGraph,readGraph,editNode} from '../src/model.js'
import {configureDocument} from '../src/node-controls.js'
import {duplicateNodes} from '../src/studio-actions.js'
import {insertSavedReference,groupViews} from '../src/reference-groups.js'
import {compileStudio,geometryDocument,isScript,resultOf,exportGeometry,importScript} from '../src/studio-graph.js'
import {newGraph} from '../src/lua-graph.mjs'
import {emptyWorkspace,validateWorkspace,migrateWorkspace} from '../src/storage.js'
import {appendVersion} from '../src/documents.js'
import {draftEntries} from '../src/version-groups.js'
const library={forms:{},modules:{}}
const n=(kind,id,extra={})=>({...newNode(true,kind,id,0,0,true),...extra})
const config=(d,path,value)=>configureDocument('building',d,resultOf(d).id,path,value)
const wire=(d,source,target,port)=>{const rows=inspect('building',d);return applyWires('building',d,rows,[...connections(rows).filter(w=>w.target!==target||w.port!==port),{source,target,port}])}
function program() {
 let d=newCard();d=replaceNodes(d,[...d.graph.nodes,n('COUNT','count',{countValue:3}),n('LUA_REPEAT','repeat'),n('LUA_PRINT','print')]);d=config(d,'resultType','PROGRAM')
 d=wire(d,'count','repeat','count');d=wire(d,'print','repeat','body');return wire(d,'repeat',resultOf(d).id,'resultSource')
}
test('one count feeds a native segment and a Lua repetition in one card',()=>{
 let d=program();d=replaceNodes(d,[...d.graph.nodes,n('ROTATION_SEGMENT','segment')]);d=wire(d,'count','segment','length')
 const rows=inspect('building',d)
 assert.equal(rows.find(r=>r.node.id==='segment').ports.find(p=>p.id==='length').source,'count')
 assert.equal(rows.find(r=>r.node.id==='repeat').ports.find(p=>p.id==='count').source,'count')
 assert.equal(compileStudio(d),'for _gsi1 = 1, 3 do\n    print("Hallo")\nend\n')
 const g=geometryDocument(d);assert.ok(g.graph.nodes.every(n=>!isScript(n)));assert.equal(g.graph.nodes.find(n=>n.id==='segment').dimensions.length,'count')
})
test('the editable shared example produces both native geometry and Lua from one count',()=>{
 let d=JSON.parse(readFileSync(new URL('../src/examples/shared-count.json',import.meta.url)))
 assert.match(compileStudio(d),/= 1, 4 do/)
 d=editNode('building',d,{...d.graph.nodes.find(n=>n.id==='count'),countValue:6})
 assert.match(compileStudio(d),/= 1, 6 do/)
 d=config(d,'resultType','WALL');assert.equal(previewGraph(true,d,library,'').count,6)
 d=config(d,'resultType','PROGRAM');assert.match(compileStudio(d),/= 1, 6 do/)
})
test('result type changes preserve geometry, Lua source, identities and all other connections',()=>{
 const d=program(),ids=d.graph.nodes.map(n=>n.id)
 let next=config(d,'resultType','COPYCAT')
 assert.equal(previewGraph(true,next,library,'').count,1)
 assert.deepEqual(next.graph.nodes.map(n=>n.id).sort(),[...ids].sort())
 assert.equal(next.graph.nodes.find(n=>n.id==='repeat').scriptInputs.count,'count')
 next=config(next,'resultType','PROGRAM');assert.equal(compileStudio(next),compileStudio(d))
 assert.throws(()=>exportGeometry(next),/Geometrie-Ergebnistyp/)
})
test('editing Lua connections and shared values keeps the inactive native result binding',()=>{
 let d=newCard();d=replaceNodes(d,[...d.graph.nodes,n('COUNT','count',{countValue:4}),n('ROTATION_SEGMENT','segment'),n('LUA_REPEAT','repeat'),n('LUA_PRINT','print')])
 d=config(config(d,'resultType','WALL'),'resultMode','VALUE');d=wire(d,'count','segment','length');d=wire(d,'segment',resultOf(d).id,'resultSource')
 d=config(d,'resultType','PROGRAM');d=wire(d,'print','repeat','body');d=wire(d,'count','repeat','count');d=wire(d,'repeat',resultOf(d).id,'resultSource')
 d=editNode('building',d,{...d.graph.nodes.find(n=>n.id==='count'),countValue:6})
 assert.match(compileStudio(d),/= 1, 6 do/)
 d=config(d,'resultType','WALL');assert.equal(resultOf(d).resultSource,'segment')
 assert.equal(inspect('building',d).find(r=>r.node.id==='segment').ports.find(p=>p.id==='length').source,'count')
 d=config(d,'resultType','PROGRAM');assert.match(compileStudio(d),/= 1, 6 do/)
})
test('complete browser JSON roundtrip keeps script nodes and native projection is explicit',()=>{
 const d=program(),json=writeGraph('building',d),next=readGraph(JSON.parse(JSON.stringify(json)),'building')
 assert.equal(json.format,'graphstudio.graph');assert.equal(json.studio.schema,1)
 assert.equal(compileStudio(next),compileStudio(d));assert.equal(next.graph.nodes.length,d.graph.nodes.length)
 assert.throws(()=>readGraph(json,'form'),/gemeinsame Graphkarte/)
 const geometry=exportGeometry(config(next,'resultType','COPYCAT'))
 assert.equal(geometry.format,undefined);assert.ok(!geometry.graph.nodes.some(isScript))
 assert.throws(()=>readGraph({...json,studio:{schema:99}},'building'),/schema/)
})
test('runtime values cannot feed static geometry, bad types and cross-domain cycles fail atomically',()=>{
 let d=program();d=replaceNodes(d,[...d.graph.nodes,n('LUA_REDSTONE_IN','sensor'),n('BOOLEAN_LOGIC','logic',{inputs:['','']})])
 assert.throws(()=>wire(d,'sensor','logic','in:0'),/statische Geometrie/)
 assert.throws(()=>wire(d,'print','repeat','count'),/Inkompatible/)
 assert.throws(()=>wire(d,'repeat','repeat','body'),/Zyklus/)
 assert.equal(d.graph.nodes.find(n=>n.id==='logic').inputs[0],'')
})
test('native signed division, overflow, counts and hB positions retain Kotlin semantics in Lua',()=>{
 let d=program();d=replaceNodes(d,[...d.graph.nodes,n('INT','negative',{countValue:-7}),n('INT','three',{countValue:3}),n('INT_DIVIDE','quotient',{inputs:['negative','three']}),n('POSITION','position',{translation:{x:16,y:-8,z:1}})])
 d=wire(d,'quotient','print','value');assert.match(compileStudio(d),/print\(-2\)/)
 d=wire(d,'position','print','value');assert.match(compileStudio(d),/x=16, y=-8, z=1/)
 let overflow=replaceNodes(d,[...d.graph.nodes,n('INT','max',{countValue:2147483647}),n('INT_ADD','sum',{inputs:['max','three']})])
 overflow=wire(overflow,'sum','print','value');assert.throws(()=>compileStudio(overflow),/overflow/i)
})
test('duplicate and deletion remap script connections while retaining native nodes',()=>{
 const d=program(),copy=duplicateNodes('building',d,['count','print','repeat'],['count2','print2','repeat2'],true)
 assert.equal(copy.graph.nodes.find(n=>n.id==='repeat2').scriptInputs.count,'count2')
 assert.equal(copy.graph.nodes.find(n=>n.id==='repeat2').scriptInputs.body,'print2')
 const rows=inspect('building',copy),deleted=applyWires('building',copy,rows,connections(rows).filter(w=>w.source!=='count2'&&w.target!=='count2'),['count2'])
 assert.equal(deleted.graph.nodes.find(n=>n.id==='repeat2').scriptInputs.count,undefined)
 assert.equal(compileStudio(deleted),compileStudio(d))
})
test('alpha imports retain IDs, positions, UTF-8, draft and immutable version identities',()=>{
 const alpha=newGraph();alpha.name='Älterer Entwurf';alpha.nodes[0].params.value='Grüße\n"Welt"';alpha.nodes[0].x=-123
 const imported=importScript(alpha)
 assert.equal(imported.id,alpha.id);assert.equal(imported.graph.nodes.find(n=>n.id===alpha.nodes[0].id).x,-123)
 assert.match(compileStudio(imported),/Grüße\\010/)
 const old={...emptyWorkspace(),scriptDraft:alpha,scriptVersions:[{version:2,graph:alpha}]}
 const migrated=migrateWorkspace(validateWorkspace(old))
 assert.equal(migrated.graphs[0].documentId,alpha.id);assert.equal(migrated.graphs[0].version,2)
 assert.equal(compileStudio(migrated.drafts.graph.document),compileStudio(imported))
 assert.deepEqual(migrateWorkspace(validateWorkspace(migrated)),migrated)
 assert.equal(openCard({document:alpha},library).document.format,'graphstudio.graph')
 const saved=appendVersion([], {name:imported.name,mode:'building',document:writeGraph('building',imported)},alpha.id)
 assert.equal(saved[0].documentId,alpha.id)
})
test('simultaneous geometry and alpha drafts remain separately reachable without duplicate entries',()=>{
 const geometry={mode:'building',document:newCard(),library,materials:{},references:[]},alpha=newGraph()
 alpha.name='Alpha-Entwurf'
 const workspace=migrateWorkspace(validateWorkspace({...emptyWorkspace(),drafts:{graph:geometry,building:geometry},scriptDraft:alpha}))
 assert.deepEqual(workspace.drafts.graph,geometry)
 const entries=draftEntries(workspace);assert.equal(entries.length,2)
 assert.ok(entries.some(e=>e.document.id===alpha.id));assert.ok(entries.some(e=>e.document.name===geometry.document.name))
 assert.equal(workspace.graphs.length,0)
})
test('mixed frozen references and selections share the same library and survive JSON roundtrip',()=>{
 const source=program(),entry={id:'v1',documentId:'script',version:1,name:'Dreimal Hallo',mode:'building',document:source,library,collection:'graphs'}
 let inserted=insertSavedReference({mode:'building',document:newCard(),library,materials:{},entry})
 const group=groupViews(inserted.document,inspect('building',inserted.document)).find(g=>g.id===inserted.nodeId)
 assert.equal(group.outputs[0].type,'SCRIPT')
 let d=config(inserted.document,'resultType','PROGRAM');d=wire(d,group.outputs[0].id,resultOf(d).id,'resultSource')
 assert.equal(compileStudio(d),compileStudio(source))
 assert.equal(compileStudio(readGraph(JSON.parse(JSON.stringify(writeGraph('building',d))),'building')),compileStudio(source))
 const selection=selectionCard('building',source,['repeat'],'Wiederholung',{},library)
 assert.equal(compileStudio(selection.document),compileStudio(source))
 assert.equal(selection.mode,'building')
})
test('static shared native graph references still evaluate inside a mixed card',()=>{
 let value=config(newCard(),'resultType','COUNT');value=config(value,'resultMode','VALUE');value=replaceNodes(value,[...value.graph.nodes,n('COUNT','quantity',{countValue:7})]);value=wire(value,'quantity',resultOf(value).id,'resultSource')
 const inserted=insertSavedReference({mode:'building',document:program(),library,materials:{},entry:{id:'q1',documentId:'quantity',version:1,name:'Menge',mode:'building',document:value,library,collection:'graphs'}})
 const d=wire(inserted.document,inserted.nodeId,'repeat','count');assert.match(compileStudio(d),/= 1, 7 do/)
})
