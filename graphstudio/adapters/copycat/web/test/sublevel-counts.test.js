import test from 'node:test'
import assert from 'node:assert/strict'
import {newCard} from '../src/cards.js'
import {newNode} from '../src/studio-engine.mjs'
import {inspect,connections,readGraph,writeGraph,replaceNodes} from '../src/model.js'
import {selectSublevel,sharedValueForPack} from '../src/studio-graph.js'
import {operator,wire} from '../src/sublevel/block-graph.js'
import {trackRowCard,trackRowProject} from '../src/sublevel/examples.js'
import {checkProject,solve} from '../src/sublevel/engine.js'
import {blueprint} from '../src/sublevel/export.js'
import {countEntries,connectCount,cardSources,cardSourceFor} from '../src/sublevel/card-wiring.js'
import {cardInputs,partId,removeCardSources,setCardInput,standaloneProject} from '../src/sublevel/workbench.js'

const library={forms:{},modules:{}}
const roundTrip=card=>readGraph(JSON.parse(JSON.stringify(writeGraph('building',card))),'building')
const read=card=>id=>sharedValueForPack(card,library,id).value
const part=(project,id)=>project.nodes.find(n=>n.id===id)
const count=(id,value)=>operator('COUNT',id,{},{count:value,xy:{x:12.4,y:-30.9}})
const input=(target,port)=>[{target,port}]
const solveCard=card=>solve(card.studio.sublevel,'',{},read(card))

test('local counts share their value with group defaults and arithmetic without losing existing rows',()=>{
  const base=selectSublevel(newCard())
  const card=replaceNodes(base,[...base.graph.nodes,newNode(true,'GROUP_INPUT','length',0,0,true),
    newNode(true,'INT_SUBTRACT','sub',0,0,true)])
  const p=card.studio.sublevel=trackRowProject()
  p.canvas=true
  p.nodes.push(count('seven',7),count('two',2),operator('BLOCK_ROW','second',{count:'seven'}))
  wire(p,p,'Reihe','count','seven')
  const before=structuredClone(card)
  let next=connectCount(card,partId('seven'),input('length','defaultSource')).document
  assert.deepEqual(card,before)
  assert.equal(part(next.studio.sublevel,'seven'),undefined)
  for(const id of ['Reihe','second']){
    const row=part(next.studio.sublevel,id)
    assert.equal(row.countSource,'seven')
    assert.equal(row.inputs.count,undefined)
  }
  const source=next.graph.nodes.find(n=>n.id==='seven')
  assert.deepEqual([source.x,source.y,source.countValue],[12,-31,7])
  next=roundTrip(connectCount(next,partId('two'),input('sub','in:1')).document)
  assert.equal(read(next)('length'),7)
  assert.ok(connections(inspect('building',next)).some(w=>w.target==='sub'&&w.source==='two'&&w.port==='in:1'))
  next.graph.nodes.find(n=>n.id==='seven').countValue=12
  assert.equal(read(next)('length'),12)
})

test('promotion preserves namespaces, rejects invalid targets and keeps local expressions live',()=>{
  const card=trackRowCard(),project=card.studio.sublevel
  project.nodes.push(count('Standard',4),count('expression','=Länge'),count('negative',-1))
  assert.deepEqual(countEntries(project).map(e=>e.node.id),[partId('Standard')])
  assert.throws(()=>connectCount(card,partId('Standard'),input('result','resultSource')),/keine Anzahl/)
  assert.throws(()=>connectCount(card,partId('expression'),input('Laenge','defaultSource')),/ganze Anzahl/)
  const {document,id}=connectCount(card,partId('Standard'),input(partId('Hinten'),'arg:Länge'))
  assert.notEqual(id,'Standard')
  assert.equal(part(document.studio.sublevel,'Hinten').argSources.Länge,id)
  assert.equal(read(document)(id),4)
  assert.equal(read(document)('Standard'),7)
})

test('static card sources respect folded output handles and boolean versus numeric targets',()=>{
  const card=trackRowCard(),p=card.studio.sublevel
  const entries=inspect('building',card)
  entries.push({node:{id:'lua',kind:'LUA_LESS'},outputType:'BOOLEAN'})
  const sources=cardSources(entries,[{id:'ref',name:'Rechnung',nodes:['Standard','AnzahlRollen'],
    outputs:[{id:'AnzahlRollen',name:'Wert'}]}])
  const find=(source,sourceHandle,target,targetHandle)=>cardSourceFor({source,sourceHandle,target:partId(target),targetHandle},p,sources)?.node.id
  assert.equal(find('ref','AnzahlRollen','Reihe','count'),'AnzahlRollen')
  assert.equal(find('ref','Standard','Reihe','count'),undefined)
  assert.equal(find('Laenge','out','Hinten','arg:Länge'),'Laenge')
  assert.equal(find('Laenge','out','Minimum','condition'),undefined)
  assert.equal(find('ZuKurz','out','Minimum','condition'),'ZuKurz')
  assert.equal(find('ZuKurz','out','Reihe','count'),undefined)
  assert.equal(find('lua','out','Minimum','condition'),undefined)
})

test('track row uses both end wheels, n minus two rollers and no duplicate position, including at n=2',()=>{
  const card=roundTrip(trackRowCard()),project=trackRowProject()
  assert.equal(read(card)('Laenge'),7)
  for(const length of [7,2,3,9,1,0]){
    card.graph.nodes.find(n=>n.id==='Standard').countValue=length
    const frozen=standaloneProject(card.studio.sublevel,read(card))
    for(const result of [solveCard(card),solve(project,'',{Länge:length}),solve(frozen)]){
      if(length<2){
        assert.deepEqual(result.errors,['Die Kettenradreihe braucht mindestens 2 Räder.'])
        assert.equal(result.cells.length,0)
        for(const format of ['create','sable'])assert.throws(()=>blueprint(project,result,format),/mindestens 2/)
        continue
      }
      assert.deepEqual(result.errors,[])
      assert.deepEqual(result.cells.map(c=>c.at),Array.from({length},(_,i)=>[0,0,i]))
      assert.equal(result.materials.get('tracks:small_track_drive_wheel'),2)
      assert.equal(result.materials.get('tracks:small_suspension_track')||0,length-2)
      assert.deepEqual(result.cells.map(c=>c.state.suspension_model),['false',...Array(length-2).fill('true'),'false'])
      assert.equal(result.assembly.sizes.Reihe,length-2)
    }
  }
})

test('missing or mistyped card inputs fail closed and removing a source restores its fallback',()=>{
  const card=trackRowCard(),p=card.studio.sublevel
  assert.match(solve(p).errors.join(),/Bedingung aus der Graphkarte/)
  assert.match(solve(p,'',{},()=>7).errors.join(),/wahr oder falsch/)
  assert.throws(()=>standaloneProject(p,()=>1),/Verbindung/)
  setCardInput(part(p,'Hinten'),'arg:Länge','ZuKurz')
  assert.match(solveCard(card).errors.join(),/keine Ganzzahl/)
  removeCardSources(p,new Set(['ZuKurz','AnzahlRollen']))
  assert.ok(p.nodes.every(n=>cardInputs(n,p).every(port=>!port.source)))
  assert.equal(solve(p).cells.length,7)
  part(p,'Reihe').allowZero='false'
  assert.throws(()=>checkProject(p),/Ungültiger Blockoperator/)
  part(p,'Reihe').allowZero=true
  part(p,'Hinten').argSources={unbekannt:'Standard'}
  assert.throws(()=>checkProject(p),/Ungültige Angaben/)
})
