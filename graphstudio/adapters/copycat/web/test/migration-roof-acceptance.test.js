import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {previewGraph as nativePreview,roofEdgeModel as nativeRoof} from '../src/generated/engine.mjs'
import {newNode,previewGraph,roofEdgeModel} from '../src/studio-engine.mjs'
import {geometryDocument,compileStudio,resultOf} from '../src/studio-graph.js'
import {inspect,connections,applyWires,replaceNodes,readGraph,writeGraph} from '../src/model.js'
import {configureDocument} from '../src/node-controls.js'
import {migrateWorkspace,validateWorkspace,emptyWorkspace} from '../src/storage.js'
import {newGraph} from '../src/lua-graph.mjs'
import {draftEntries} from '../src/version-groups.js'

const library=JSON.parse(readFileSync(new URL('../../examples/library.json',import.meta.url)))
const configure=(d,type)=>configureDocument('building',d,resultOf(d).id,'resultType',type)
const wire=(d,source,target,port)=>{const rows=inspect('building',d);return applyWires('building',d,rows,[...connections(rows).filter(w=>w.target!==target||w.port!==port),{source,target,port}])}
const stats=p=>({count:p.count,raw:p.raw})
const load=h=>readGraph(JSON.parse(readFileSync(new URL('../public/examples/roof-edges-facade-'+h+'b-building.json',import.meta.url))),'building')
for(const [height,count,raw] of [[2,180,10016],[6,184,11920]])test('23 Nov acceptance: '+height+' B facade survives Lua mode and JSON',()=>{
 const original=load(height),root=resultOf(original),before=nativePreview(true,original,library,'')
 assert.equal(original.graph.schema,18)
 assert.deepEqual(stats(before),{count,raw})
 const edges=nativeRoof(original,library,root.id)
 assert.ok(edges.edges.some(e=>e.mode==='FACADE'))
 assert.ok(edges.edges.filter(e=>e.mode==='FACADE').every(e=>e.height===height))
 let d=replaceNodes(original,[...original.graph.nodes,newNode(true,'LUA_PRINT','migration_print',0,0,true)])
 d=configure(d,'PROGRAM')
 d=wire(d,'migration_print',root.id,'resultSource')
 assert.match(compileStudio(d,library),/print\("Hallo"\)/)
 const projection=geometryDocument(d)
 assert.deepEqual(stats(nativePreview(true,projection,library,'')),stats(before))
 assert.deepEqual(nativeRoof(projection,library,root.id),edges)
 d=readGraph(JSON.parse(JSON.stringify(writeGraph('building',d))),'building')
 assert.match(compileStudio(d,library),/print\("Hallo"\)/)
 d=configure(d,'ROOF')
 assert.deepEqual(resultOf(d).roofEdges,root.roofEdges)
 assert.deepEqual(roofEdgeModel(d,library,root.id),edges)
 assert.deepEqual(stats(previewGraph(true,d,library,'')),stats(before))
 assert.equal(d.graph.schema,18)
 assert.equal(d.graph.nodes.find(n=>n.id==='migration_print').kind,'LUA_PRINT')
})
test('actual alpha conversion retains a colliding current draft and all geometry resources',()=>{
 const alpha=newGraph(),geometry=load(2)
 const entry={mode:'building',document:geometry,library,materials:{wall:'minecraft:stone'},references:['wall@1'],fileIdentity:alpha.id}
 const old={...emptyWorkspace(),drafts:{graph:entry,['building:'+alpha.id]:entry},scriptDraft:alpha,scriptVersions:[{version:2,graph:alpha}]}
 const migrated=migrateWorkspace(validateWorkspace(old))
 assert.deepEqual(migrated.drafts.graph,entry)
 assert.equal(draftEntries(migrated).length,2)
 assert.equal(migrated.graphs[0].version,2)
 assert.match(compileStudio(migrated.graphs[0].document,library),/print/)
 assert.deepEqual(migrateWorkspace(validateWorkspace(migrated)),migrated)
})
