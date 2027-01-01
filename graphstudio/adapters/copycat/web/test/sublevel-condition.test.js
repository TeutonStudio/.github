import test from 'node:test'
import assert from 'node:assert/strict'
import {newCard} from '../src/cards.js'
import {readGraph,writeGraph,replaceNodes} from '../src/model.js'
import {selectSublevel,sharedValueForPack} from '../src/studio-graph.js'
import {newNode} from '../src/studio-engine.mjs'
import {pickerEntries,selectPickerEntries} from '../src/node-picker.js'
import {accepts,operator,wire} from '../src/sublevel/block-graph.js'
import {newBlock} from '../src/sublevel/catalog.js'
import {emptyProject,solve,extract,checkProject} from '../src/sublevel/engine.js'
import {blueprint} from '../src/sublevel/export.js'
import {defaultOutputs,partId,removeCardSources,standaloneProject,vehicleEntries} from '../src/sublevel/workbench.js'
import {cardSources,cardSourceFor} from '../src/sublevel/card-wiring.js'

function tracks(){
  const wheel={...newBlock('Rad','tracks:track_mount'),outputSides:['south','north']}
  const roller={...structuredClone(wheel),id:'Rolle',track:'tracks:small_suspension_track'}
  roller.state.suspension_model='true'
  const row=operator('BLOCK_ROW','Reihe',{block:'Rolle',side:'Rolle'},{count:5,inputSides:{side:'south'}})
  const join=(id,left,sideA,right,sideB)=>operator('BLOCK_JOIN',id,{left,sideA,right,sideB},
    {inputSides:{sideA:'south',sideB:'north'}})
  return {...emptyProject(),nodes:[wheel,roller,row,
    join('Start','Rad','Rad','Reihe','Rolle'),join('Lang','Start','Rolle','Rad','Rad'),
    join('Kurz','Rad','Rad','Rad','Rad'),operator('BLOCK_IF','Wahl',{yes:'Lang',no:'Kurz'})]}
}

test('one condition entry offers the Sublevel variant in the shared picker and inside a vehicle function',()=>{
  const list=(kinds,condition)=>pickerEntries(kinds,'building',{},{},{condition},{},undefined,vehicleEntries)
  const kinds=['CONDITIONAL','LUA_IF']
  const [entry]=selectPickerEntries(list(kinds),{query:'Wenn … dann … sonst'})
  assert.equal(entry.kind,'CONDITIONAL')
  assert.equal(selectPickerEntries(list(kinds,'VEHICLE_BLOCK_IF'),{query:'Wenn dann sonst'})[0].kind,'VEHICLE_BLOCK_IF')
  assert.deepEqual(entry.modeOptions.map(([,label])=>label),['Wert / Geometrie','Skript','Sublevel'])
  for(const entries of [list(kinds),list(kinds,'LUA_IF'),list(kinds,'VEHICLE_BLOCK_IF'),list([])]){
    assert.equal(entries.filter(e=>e.family==='condition').length,1)
    const [part]=selectPickerEntries(entries,{category:'sublevel',output:'VEHICLE_BLOCK',query:'Wenn wahr'})
    assert.equal(part.preview.node.vehicleKind,'BLOCK_IF')
    assert.deepEqual(part.preview.ports.map(p=>[p.id,p.types[0]]),[
      ['yes','VEHICLE_BLOCK'],['condition','BOOLEAN'],['no','VEHICLE_BLOCK']])
  }
})

test('shared wheel template switches between seven and two wheels in preview, materials and both blueprints',()=>{
  const p=tracks()
  p.params.Länge=7
  p.nodes.at(-1).when='=Länge > 2'
  p.nodes[2].count='=Länge - 2' // invalid on the short branch and must not run there
  assert.deepEqual(defaultOutputs(p),['Wahl'])
  for(const length of [7,2,7]){
    const result=solve(p,'',{Länge:length})
    assert.deepEqual(result.errors,[])
    assert.deepEqual(result.cells.map(c=>c.at),Array.from({length},(_,i)=>[0,0,i]))
    assert.equal(result.assembly.trees.Wahl.length,length)
    assert.ok(result.disabled.has(length===7?'Kurz':'Lang'))
    assert.equal(result.materials.get('tracks:small_track_drive_wheel'),2)
    assert.equal(result.materials.get('tracks:small_suspension_track')??0,length-2)
    assert.equal(blueprint(p,result,'create').blocks.length,length)
    assert.equal(blueprint(p,result,'sable').sub_levels[0].blocks.length,length)
    p.outputs=['Wahl']
  }
  const {project}=extract(p,'',['Wahl'],'Kette')
  assert.equal(solve(project,'',{Länge:2}).cells.length,2)
  assert.equal(solve(project,'',{Länge:7}).cells.length,7)
})

test('the card supplies only static booleans and standalone JSON freezes the current choice',()=>{
  const base=selectSublevel(newCard())
  const flag={...newNode(true,'BOOLEAN','flag',0,0,true),booleanValue:false}
  const card=replaceNodes(base,[...base.graph.nodes,flag])
  card.studio.sublevel=tracks()
  card.studio.sublevel.nodes.at(-1).conditionSource=flag.id
  const next=readGraph(JSON.parse(JSON.stringify(writeGraph('building',card))),'building')
  const p=next.studio.sublevel
  const read=id=>sharedValueForPack(next,{forms:{},modules:{}},id).value
  const sources=cardSources([{node:flag,outputType:'BOOLEAN'},{node:{kind:'COUNT',id:'num'},outputType:'COUNT'},
    {node:{kind:'LUA_LESS',id:'lua'},outputType:'BOOLEAN'}])
  const source=id=>cardSourceFor({target:partId('Wahl'),targetHandle:'condition',source:id,sourceHandle:'out'},p,sources)
  assert.equal(source('flag').node.id,'flag')
  for(const id of ['num','lua'])assert.equal(source(id),undefined)
  assert.equal(solve(p,'',{},read).cells.length,2)
  const copy=standaloneProject(p,read)
  assert.equal(copy.nodes.at(-1).when,false)
  assert.equal(solve(copy).cells.length,2)
  next.graph.nodes.find(n=>n.id==='flag').booleanValue=true
  assert.equal(solve(p,'',{},read).cells.length,7)
  assert.match(solve(p).errors.join(),/Graphkarte/)
  assert.match(solve(p,'',{},()=>1).errors.join(),/wahr oder falsch/)
  removeCardSources(p,new Set(['flag']))
  assert.equal(solve(p).cells.length,7)
})

test('the unchosen call never runs, even inside another switch, and the result feeds a row',()=>{
  const p=tracks()
  p.functions.Invalid={params:{},links:[],ports:{},nodes:[
    operator('ERROR','Stop',{},{when:true,message:'Inaktiver Aufruf'})]}
  p.nodes.push({id:'Fehler',call:'Invalid',at:[0,0,0]},operator('BLOCK_IF','Auswahl',{yes:'Wahl',no:'Fehler'}),
    operator('BLOCK_ROW','Doppelt',{block:'Auswahl',side:'Rad'},{count:2,inputSides:{side:'south'}}))
  assert.deepEqual(defaultOutputs(p),['Doppelt'])
  assert.deepEqual(solve(p).errors,[])
  assert.equal(solve(p).cells.length,14)
  p.nodes.at(-2).when=false
  assert.match(solve(p).errors.join(),/Inaktiver Aufruf/)
})

test('a direct face reference cannot bring back a roller from the inactive branch',()=>{
  const p=tracks()
  p.nodes.at(-1).when=false
  p.nodes[1].at[0]='=unknown'
  p.nodes.push(operator('BLOCK_ROW','Weiter',{block:'Wahl',side:'Rolle'},{inputSides:{side:'south'}}))
  const result=solve(p)
  assert.match(result.errors.join(),/im gewählten Zweig/)
  assert.ok(result.disabled.has('Rolle'))
  assert.equal(result.materials.has('tracks:small_suspension_track'),false)
})

test('invalid branches, cycles and non-boolean conditions cannot be exported',()=>{
  const p=tracks(),node=p.nodes.at(-1)
  p.nodes.push(operator('COUNT','Zahl'))
  assert.equal(accepts(p,'Zahl','Wahl','no'),false)
  assert.equal(accepts(p,'Wahl','Lang','left'),false)
  assert.equal(accepts(p,'Rad','Wahl','condition'),false)
  node.when=1
  assert.throws(()=>checkProject(p),/Ungültiger Blockoperator/)
  node.when='=1'
  const invalid=solve(p)
  assert.equal(invalid.cells.length,0)
  assert.throws(()=>blueprint(p,invalid,'create'),/wahr oder falsch/)
  node.when=true
  wire(p,p,'Wahl','no','')
  assert.match(solve(p).errors.join(),/Wenn falsch fehlt/)
  node.inputs.no='Wahl'
  assert.match(solve(p).errors.join(),/Kreis/)
})
