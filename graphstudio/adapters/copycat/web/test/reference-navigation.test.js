import test from 'node:test'
import assert from 'node:assert/strict'
import {newCard,openCard} from '../src/cards.js'
import {configureDocument} from '../src/node-controls.js'
import {replaceNodes,inspect,applyWires,connections,readGraph,writeGraph} from '../src/model.js'
import {newNode,previewGraph} from '../src/studio-engine.mjs'
import {insertSavedReference,libraryReferenceEntries} from '../src/reference-groups.js'
import {referenceAt,resolveReference,availableVersions,workingEntry} from '../src/reference-navigation.js'
import {appendVersion} from '../src/documents.js'
import {selectProgram} from '../src/studio-graph.js'
import {emptyWorkspace,validateWorkspace,migrateWorkspace} from '../src/storage.js'
import shared from '../src/examples/shared-count.json' with {type:'json'}
import assembly from '../../examples/building-graph-assembly.json' with {type:'json'}
import exampleLibrary from '../../examples/library.json' with {type:'json'}

const library={forms:{},modules:{}}
const entry=(documentId,version,document)=>({id:`${documentId}-v${version}`,documentId,version,name:documentId,document,library,materials:{},mode:'building',collection:'graphs'})
const insert=(document,source)=>insertSavedReference({mode:'building',document,library,materials:{},entry:source})
function quantity(value) {
 let d=newCard(),root=d.graph.nodes.find(n=>n.resultType)
 d=configureDocument('building',d,root.id,'resultType','COUNT')
 d=replaceNodes(d,[...d.graph.nodes,{...newNode(true,'COUNT','fallback',0,0,true),countValue:value},{...newNode(true,'GROUP_INPUT','argument',230,0,true),valueType:'COUNT',name:'Menge',defaultSource:'fallback'}])
 d=configureDocument('building',d,root.id,'resultMode','VALUE')
 return applyWires('building',d,inspect('building',d),[...connections(inspect('building',d)),{source:'argument',target:root.id,port:'resultSource'}])
}
test('nested reference navigation opens the exact embedded versions and original defaults, independent of instance values and newer workspace versions',()=>{
 const c=entry('C',3,quantity(4)),bInsert=insert(newCard(),c),b=entry('B',1,bInsert.document)
 const a=insert(newCard(),b),workspace={...emptyWorkspace(),graphs:[entry('B',2,newCard()),entry('C',4,quantity(9))]}
 const sourceB=resolveReference(a.document,a.nodeId,a.library,workspace)
 assert.equal(sourceB.version,1)
 const sourceC=resolveReference(sourceB.document,bInsert.nodeId,sourceB.library,workspace)
 assert.equal(sourceC.version,3)
 assert.equal(previewGraph(true,sourceC.document,sourceC.library,'').value,'Anzahl: 4')
 const external={...newNode(true,'COUNT','external',20,90,true),countValue:20}
 const d=replaceNodes(bInsert.document,[...bInsert.document.graph.nodes,external])
 const instanced=applyWires('building',d,inspect('building',d),[...connections(inspect('building',d)),{source:'external',target:bInsert.nodeId,port:'arg:argument'}])
 assert.equal(previewGraph(true,instanced,bInsert.library,bInsert.nodeId).value,'Anzahl: 20')
 assert.equal(previewGraph(true,resolveReference(instanced,bInsert.nodeId,bInsert.library,workspace).document,library,'').value,'Anzahl: 4')
 assert.deepEqual(a.document,readGraph(JSON.parse(JSON.stringify(writeGraph('building',a.document))),'building'))
})
test('mixed references preserve original source IDs, materials and nested closure through JSON and workspace round trips',()=>{
 const definition=entry('Lua',2,shared);definition.materials={body:'minecraft:gold_block'}
 const inserted=insert(newCard(),definition),original=structuredClone(definition.document)
 definition.document.graph.nodes[0].name='Changed later'
 const restored=readGraph(JSON.parse(JSON.stringify(writeGraph('building',inserted.document))),'building')
 const source=resolveReference(restored,inserted.nodeId,inserted.library,emptyWorkspace())
 assert.deepEqual(source.document,original);assert.equal(source.version,2)
 assert.deepEqual(source.materials,{body:'minecraft:gold_block'})
 const w=emptyWorkspace();w.drafts.graph={document:restored,mode:'building',library:inserted.library,materials:{}}
 assert.equal(migrateWorkspace(validateWorkspace(JSON.parse(JSON.stringify(w)))).drafts.graph.document.studio.referenceSources['Lua@2'].version,2)
 assert.throws(()=>insertSavedReference({mode:'building',document:restored,library:inserted.library,materials:{},entry:definition}),/kollidiert/)
})
test('a legacy geometry card accepts mixed reference nodes after a lossless schema upgrade',()=>{
 const document=openCard({document:assembly,library:exampleLibrary},exampleLibrary).document,before=previewGraph(true,document,exampleLibrary,'').count
 const inserted=insertSavedReference({mode:'building',document,library:exampleLibrary,materials:{},entry:entry('Lua',1,shared)})
 assert.equal(inserted.document.graph.schema,14)
 assert.equal(previewGraph(true,inserted.document,inserted.library,'').count,before)
 assert.deepEqual(resolveReference(inserted.document,inserted.nodeId,inserted.library).document,shared)
})
test('legacy Copycat references remain intact and open their embedded form instead of a newer saved graph',()=>{
 const form={schema:3,id:'old',version:2,name:'Alte Form',parts:[{source:'copycats:copycat_slab'}]}
 const l={forms:{'old@2':form},modules:{}}
 const d=replaceNodes(newCard(),[...newCard().graph.nodes,{...newNode(true,'COPYCAT','old-node',80,70,true),form:'old@2',inlinePart:null,libraryReference:{documentId:'old',version:2,name:'Alte Form'},surfaces:{body:'minecraft:stone'}}])
 const before=structuredClone(d),target=resolveReference(d,'old-node',l,{...emptyWorkspace(),graphs:[entry('old',3,newCard())]})
 assert.equal(target.version,2);assert.equal(target.document.graph.nodes.find(n=>n.resultType).resultType,'COPYCAT')
 assert.deepEqual(d,before);assert.equal(referenceAt(d,'old-node',l).documentId,'old')
 assert.deepEqual(resolveReference(d,'old-node',l).document,target.document,'legacy conversion must have stable node and form IDs')
})
test('new saved Copycats use general graph references; library versions share an identity and implicit legacy sources remain browsable',()=>{
 const first={schema:3,id:'shape',version:1,name:'Form',parts:[{source:'copycats:copycat_slab'}]},second={...first,version:3}
 const l={forms:{'shape@1':first,'shape@3':second,'full@1':first},modules:{}}
 const options=libraryReferenceEntries(l).filter(e=>e.key.startsWith('shape@'))
 assert.equal(options[0].documentId,options[1].documentId)
 const inserted=insertSavedReference({mode:'building',document:newCard(),library:l,materials:{},entry:options[0]})
 assert.equal(inserted.document.graph.nodes.find(n=>n.id===inserted.nodeId).kind,'GRAPH_REFERENCE')
 assert.equal(resolveReference(inserted.document,inserted.nodeId,inserted.library).version,1)
 const legacy={...newCard(),graph:{...newCard().graph,nodes:[...newCard().graph.nodes,{id:'implicit',kind:'COPYCAT',x:10,y:20}]}}
 assert.equal(resolveReference(legacy,'implicit',l).version,1)
})
test('missing exact versions, conflicting sources and disagreeing pins diagnose rather than select a newer version',()=>{
 const inserted=insert(newCard(),entry('B',1,newCard()))
 const d=structuredClone(inserted.document);delete d.graph.graphDefinitions['B@1']
 assert.throws(()=>resolveReference(d,inserted.nodeId,library,{...emptyWorkspace(),graphs:[entry('B',2,newCard())]}),/genaue Version/)
 const conflicting=entry('B',1,quantity(8))
 assert.throws(()=>resolveReference(d,inserted.nodeId,library,{...emptyWorkspace(),graphs:[entry('B',1,newCard()),conflicting]}),/unterschiedliche Quellen/)
 inserted.document.graph.nodes.find(n=>n.id===inserted.nodeId).libraryReference.version=2
 assert.throws(()=>resolveReference(inserted.document,inserted.nodeId,inserted.library,emptyWorkspace()),/widersprechen/)
})
test('a result opens its active reference producer, while switching to Lua or a value hides the inactive reference',()=>{
 const inserted=insert(newCard(),entry('B',1,quantity(4))),ref=inserted.document.graph.nodes.find(n=>n.id===inserted.nodeId)
 const root=inserted.document.graph.nodes.find(n=>n.resultType)
 const document={...inserted.document,graph:{...inserted.document.graph,nodes:inserted.document.graph.nodes.map(n=>n.id===root.id?{...n,resultType:'COUNT',producerKind:'GRAPH_REFERENCE',referenceKey:ref.referenceKey,libraryReference:ref.libraryReference}:n)}}
 assert.equal(resolveReference(document,root.id,inserted.library).version,1)
 assert.equal(referenceAt(selectProgram(document),root.id,inserted.library),null)
 document.graph.nodes.find(n=>n.id===root.id).resultMode='VALUE'
 assert.equal(referenceAt(document,root.id,inserted.library),null)
})
test('unversioned working state survives persistence; an absent state starts at the latest known version and numbering includes embedded versions',()=>{
 const versions=[entry('B',1,quantity(4)),entry('B',4,quantity(9))],workspace=emptyWorkspace()
 assert.deepEqual(workingEntry(workspace,'B',versions,library).document,versions[1].document)
 workspace.drafts['building:B']={fileIdentity:'B',mode:'building',document:quantity(20),library,materials:{}}
 const reloaded=migrateWorkspace(validateWorkspace(JSON.parse(JSON.stringify(workspace))))
 assert.deepEqual(workingEntry(reloaded,'B',versions,library).document,workspace.drafts['building:B'].document)
 assert.equal(appendVersion([],entry('B',1,newCard()),'B',versions).at(-1).version,5)
 const inserted=insert(newCard(),versions[1])
 assert.ok(availableVersions(inserted.document,inserted.library,workspace).some(v=>v.documentId==='B'&&v.version===4))
})
