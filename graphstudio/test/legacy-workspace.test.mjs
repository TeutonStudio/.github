import test from 'node:test'
import assert from 'node:assert/strict'
import {migrateLegacyScripts} from '../adapters/copycat/web/src/legacy-workspace.mjs'

const graph=(id='script',name='Lua')=>({id,name,graph:{schema:18,nodes:[{id:'result',kind:'RESULT',resultType:'PROGRAM'}]}})
const workspace=(patch={})=>({schema:1,drafts:{},graphs:[],nodeGroups:[],mods:[],documentNames:{},...patch})
const copy=g=>JSON.parse(JSON.stringify(g))
const run=w=>migrateLegacyScripts(w,copy)
test('migration preserves geometry, metadata, versions and input object',()=>{
 const geometry={id:'geom-v3',documentId:'geom',version:3,document:{graph:{schema:18,nodes:[{id:'roof',roofEdges:[{id:'0:0:0',mode:'FACADE',source:'wall'}]}]}},library:{forms:{a:1}},materials:{wall:'minecraft:stone'},references:['wall@1']}
 const draft={mode:'building',fileIdentity:'geom',document:geometry.document}
 const before=workspace({graphs:[geometry],drafts:{graph:draft},_revision:7,scriptVersions:[{version:2,graph:graph()}],scriptDraft:graph()})
 const snapshot=copy(before),after=run(before)
 assert.deepEqual(before,snapshot)
 assert.deepEqual(after.graphs[0],geometry)
 assert.deepEqual(after.drafts.graph,draft)
 assert.equal(after._revision,7)
 assert.equal(after.graphs[1].version,2)
 assert.equal(after.graphs[1].documentId,'script')
 assert.equal(after.drafts['building:script'].document.id,'script')
 assert.deepEqual(run(after),after)
})
test('same identity draft collision keeps both editable drafts',()=>{
 const current={mode:'building',fileIdentity:'script',document:graph('script','New')}
 const old=workspace({drafts:{graph:current,'building:script':current},scriptDraft:graph('script','Old')})
 const next=run(old)
 assert.deepEqual(next.drafts.graph,current)
 assert.deepEqual(next.drafts['building:script'],current)
 assert.equal(next.drafts['building:legacy-script-draft:script'].document.name,'Old')
 assert.equal(next.drafts['building:legacy-script-draft:script'].fileIdentity,'legacy-script-draft:script')
 assert.deepEqual(run(next),next)
})
test('identical current draft does not create duplicate cards',()=>{
 const current={mode:'building',fileIdentity:'script',document:graph()}
 const next=run(workspace({drafts:{graph:current,'building:script':current},scriptDraft:graph()}))
 assert.equal(Object.keys(next.drafts).length,2)
})
test('frozen identity/version collision is rejected atomically',()=>{
 const before=workspace({graphs:[{id:'existing',documentId:'script',version:2,document:graph('script','Other')}],scriptVersions:[{version:2,graph:graph()}]})
 const snapshot=copy(before)
 assert.throws(()=>run(before),/kollidiert/)
 assert.deepEqual(before,snapshot)
})
test('equal frozen payload deduplicates independent of key order and keeps original ID',()=>{
 const original={id:'existing',documentId:'script',version:2,document:{name:'Lua',graph:graph().graph,id:'script'}}
 const next=run(workspace({graphs:[original],scriptVersions:[{version:2,graph:graph()}]}))
 assert.equal(next.graphs.length,1)
 assert.equal(next.graphs[0].id,'existing')
})
test('limits are enforced without truncating the library',()=>{
 const graphs=Array.from({length:500},(_,i)=>({id:'g'+i,documentId:'g'+i,version:1}))
 assert.throws(()=>run(workspace({graphs,scriptVersions:[{version:1,graph:graph()}]})),/500/)
 assert.throws(()=>run(workspace({scriptVersions:Array(501).fill({version:1,graph:graph()})})),/500/)
 assert.throws(()=>run(workspace({scriptVersions:[null]})),/Skriptversion/)
})
