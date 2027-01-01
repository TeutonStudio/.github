import test from 'node:test'
import assert from 'node:assert/strict'
import {newCard} from '../src/cards.js'
import {newNode} from '../src/studio-engine.mjs'
import {selectSublevel,sharedValueForPack} from '../src/studio-graph.js'
import {readGraph,writeGraph,replaceNodes} from '../src/model.js'
import {selectPickerEntries,pickerEntries} from '../src/node-picker.js'
import {portStyle} from '../src/port-styles.js'
import {defaultOutputs,projectOnCard,removeParts,vehicleEntries,partId,localId,isPart,standaloneProject} from '../src/sublevel/workbench.js'
import {newBlock} from '../src/sublevel/catalog.js'
import {emptyProject,solve} from '../src/sublevel/engine.js'
import {rowExample,wire} from '../src/sublevel/block-graph.js'

const demo=()=>rowExample(newBlock,emptyProject)
test('vehicle entries work in the existing picker with category, search, output and typed preview ports',()=>{
  const list=selectPickerEntries(vehicleEntries,{category:'sublevel'})
  assert.equal(list.length,7)
  assert.equal(selectPickerEntries(list,{query:'Fehler'})[0].output,'NO_OUTPUT')
  assert.equal(selectPickerEntries(list,{query:'Blockreihe'})[0].inputs,3)
  assert.equal(selectPickerEntries(list,{output:'VEHICLE_SIDE'})[0].label,'Blockseite')
  assert.equal(selectPickerEntries(list,{output:'VEHICLE_BLOCK'}).length,4)
  const join=list.find(e=>e.preview.node.vehicleKind==='BLOCK_JOIN')
  assert.equal(selectPickerEntries(list,{query:'Blöcke aneinander'})[0],join)
  assert.deepEqual(join.preview.ports.map(port=>portStyle(port.types[0]).name),['Block','Blockseite','Blockseite','Block'])
})
test('unavailable catalog previews cannot discard the remaining choices',()=>{
  const failed=[]
  const list=pickerEntries(['BOOLEAN','INVALID_TEST_KIND','AREA'],'building',{}, {},{},{},k=>failed.push(k))
  assert.deepEqual(failed,['INVALID_TEST_KIND'])
  assert.deepEqual(list.map(n=>n.kind),['BOOLEAN','AREA'])
})
test('the unified canvas positions old diagrams once and keeps persisted ids independent',()=>{
  const p=demo(),copy=structuredClone(p)
  const cardNodes=[{id:'Welle',x:10,y:15},{id:'result',x:650,y:40,resultType:'SUBLEVEL'}]
  const placed=projectOnCard(p,cardNodes)
  assert.deepEqual(p,copy)
  assert.ok(placed.nodes.every(n=>n.xy.x+200<10))
  assert.equal(projectOnCard(placed,cardNodes),placed)
  assert.ok(isPart(partId('Welle')))
  assert.equal(localId(partId('Welle')),'Welle')
  assert.ok(!isPart('Welle'))
})
test('the result takes free block outputs or the explicitly connected branch',()=>{
  const p=demo()
  assert.deepEqual(defaultOutputs(p),['Gesamt'])
  assert.equal(solve(p).cells.length,6)
  p.outputs=['Strecke']
  assert.deepEqual(solve(p).cells.map(c=>c.block),Array(4).fill('create:shaft'))
  p.outputs=[]
  assert.equal(solve(p).cells.length,0)
  delete p.outputs
  assert.equal(solve(p).cells.length,6)
  p.outputs=['Gesamt']
  removeParts(p,['Gesamt'])
  assert.deepEqual(p.outputs,[])
  assert.deepEqual(defaultOutputs(p).sort(),['Antrieb','Getriebe'])
})
test('native number nodes drive block rows and survive a graph JSON round trip',()=>{
  let card=selectSublevel(newCard())
  const number={...newNode(true,'COUNT','count_source',102,315,true),countValue:7}
  card=replaceNodes(card,[...card.graph.nodes,number])
  const p=card.studio.sublevel=demo()
  const row=p.nodes.find(n=>n.id==='Strecke')
  row.countSource=number.id
  const next=readGraph(JSON.parse(JSON.stringify(writeGraph('building',card))),'building')
  const read=id=>sharedValueForPack(next,{forms:{},modules:{}},id).value
  const sub=next.studio.sublevel
  assert.deepEqual(solve(sub,'',{},read).errors,[])
  assert.equal(solve(sub,'',{},read).cells.length,9)
  assert.equal(solve(sub,'',{},()=>2).cells.length,4)
  assert.match(solve(sub).errors.join(),/Graphkarte/)
  const standalone=standaloneProject(sub,read)
  assert.equal(solve(standalone).cells.length,9)
  assert.equal(sub.nodes.find(n=>n.id===row.id).countSource,number.id)
  wire(p,p,row.id,'count','')
  assert.equal(solve(p).cells.length,6)
})
