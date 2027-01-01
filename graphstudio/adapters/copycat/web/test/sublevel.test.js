import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {checkProject,emptyProject,extract,referenceDrill,solve,value} from '../src/sublevel/engine.js'
import {newBlock} from '../src/sublevel/catalog.js'
import {blueprint,compressedBlueprint,controlFile,encodeNbt} from '../src/sublevel/export.js'
import drill from '../src/sublevel/drill.json' with {type:'json'}
import {compileStudio,selectSublevel,resultOf} from '../src/studio-graph.js'
import {configureDocument} from '../src/node-controls.js'
import {writeGraph,readGraph} from '../src/model.js'

test('TerrA: exact 43-block chassis plus the seven resting rotor blocks',()=>{
  const p=referenceDrill(),r=solve(p)
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.warnings,[])
  assert.equal(r.cells.length,50)
  for(const sample of drill){
    const c=r.cells.find(c=>String(sample.at)===String(c.at))
    assert.ok(c,String(sample.at))
    for(const key of Object.keys(sample))assert.deepEqual(c[key],sample[key])
  }
  assert.equal(r.materials.get('tracks:small_track_drive_wheel'),4)
  assert.equal(r.materials.get('tracks:small_suspension_track'),10)
  assert.equal(r.materials.get('computercraft:computer_advanced'),1)
  assert.equal(r.materials.get('aeroworks:control_desk'),3)
  assert.equal(r.materials.get('create:belt_connector'),1)
  const file=controlFile(p,r)
  assert.equal(file.mounts.length,1)
  assert.equal(file.mounts[0].parts.length,7)
  assert.deepEqual(file.programs,{})
  assert.doesNotMatch(JSON.stringify(file),/ComputerId|ComputerID|UUID|Inventory|Items|PosX/)
})

test('native schematics have local coordinates and Survival excludes removable equipment',async()=>{
  const p=referenceDrill(),r=solve(p)
  for(const fmt of ['create','sable']){
    const normal=blueprint(p,r,fmt),survival=blueprint(p,r,fmt,true)
    const blocks=b=>fmt==='create'?b.blocks:b.sub_levels[0].blocks
    assert.equal(blocks(normal).length,50)
    assert.equal(blocks(survival).length,50)
    assert.match(JSON.stringify(normal),/HeldTrackItem/)
    assert.doesNotMatch(JSON.stringify(survival),/HeldTrackItem|copper_yoke|throttle_quadrant|computer_advanced/)
    const blob=await compressedBlueprint(p,r,fmt)
    const raw=gunzipSync(new Uint8Array(await blob.arrayBuffer()))
    assert.equal(raw[0],10)
    if(fmt==='create'){
      assert.deepEqual(normal.size,[5,7,8])
      assert.deepEqual([...raw],[...encodeNbt(normal)])
    }
  }
})

test('switching a card result keeps the Lua wire, embedded design and native result',()=>{
  const source=JSON.parse(readFileSync(new URL('../src/examples/shared-count.json',import.meta.url)))
  const d=selectSublevel(source)
  d.studio.sublevel=referenceDrill()
  const restored=readGraph(JSON.parse(JSON.stringify(writeGraph('building',d))),'building')
  assert.equal(resultOf(restored).resultType,'SUBLEVEL')
  assert.equal(compileStudio(restored),compileStudio(source))
  const config=(card,to)=>configureDocument('building',card,resultOf(card).id,'resultType',to)
  const geometry=config(restored,'WALL')
  assert.equal(resultOf(geometry).resultType,'WALL')
  assert.equal(compileStudio(config(geometry,'PROGRAM')),compileStudio(source))
  assert.equal(solve(config(geometry,'SUBLEVEL').studio.sublevel).cells.length,50)
})

function drive(){
  const p=emptyProject()
  p.functions.Strecke={params:{Länge:2},nodes:[{...newBlock('Stab','create:shaft'),repeat:'=Länge'}],
    links:[],ports:{Anfang:{id:'Stab',port:'west'},Ende:{id:'Stab',port:'east'}}}
  p.nodes=[newBlock('Motor','create:creative_motor'),
    {id:'Welle',call:'Strecke',at:[0,0,0],args:{},join:{id:'Motor',port:'east',inlet:'Anfang'}},
    {...newBlock('Getriebe','create:gearbox'),join:{id:'Welle',port:'Ende'},auto:true},
    {...newBlock('Rumpf','minecraft:iron_block'),at:[5,0,0],fixed:true}]
  return p
}
test('length 2, 4 and 3 moves gearbox and leaves the fixed hull in place',()=>{
  const p=drive()
  for(const [length,x] of [[2,3],[4,5],[3,4]]){
    p.nodes[1].args.Länge=length
    const r=solve(p)
    assert.deepEqual(r.positions.Getriebe,[x,0,0])
    assert.deepEqual(r.positions.Rumpf,[5,0,0])
    if(x===5){
      assert.throws(()=>blueprint(p,r,'create'),/Kollision/)
      assert.throws(()=>controlFile(p,r),/Kollision/)
    } else assert.deepEqual(r.errors,[])
  }
})
test('conditional primary ports deactivate descendants and preserve secondary connections',()=>{
  const p=drive()
  p.nodes[2].when=false
  p.nodes.push({...newBlock('Pumpe','create:mechanical_pump'),join:{id:'Getriebe',port:'up'}})
  p.links.push({from:'Rumpf',a:'west',to:'Getriebe',b:'east',kind:'shaft'})
  const off=solve(p)
  assert.deepEqual([...off.disabled],['Getriebe','Pumpe'])
  assert.ok(off.warnings.some(w=>w.includes('Zusatzanschluss')))
  assert.ok(!off.materials.has('create:mechanical_pump'))
  assert.equal(blueprint(p,off,'create').blocks.length,4)
  p.nodes[2].when=true
  assert.deepEqual(solve(p).positions.Pumpe,[3,1,0])
  assert.equal(solve(p).disabled.size,0)
})
test('extract preserves joins through nested groups and repetition passes i to parameters',()=>{
  const p=drive()
  const {project}=extract(p,'',['Welle','Getriebe'],'Antrieb')
  assert.deepEqual(solve(project).cells.map(c=>String(c.at)).sort(),solve(p).cells.map(c=>String(c.at)).sort())
  const q=emptyProject()
  q.functions.Modul={params:{Kupplung:false},nodes:[{...newBlock('K','create:clutch'),when:'=Kupplung'}],ports:{},links:[]}
  q.nodes=[{id:'Modul',call:'Modul',args:{Kupplung:'=i==3'},repeat:4,at:[0,0,0]}]
  assert.deepEqual(solve(q).cells.map(c=>c.at),[[2,0,0]])
  assert.throws(()=>value('=globalThis.process()'))
  assert.throws(()=>value('=5/0'))
})
test('manual alignment warns, bad state and placement cycles prevent physical export',()=>{
  const p=drive(),shaft=p.functions.Strecke.nodes[0]
  shaft.state.axis='z'
  assert.match(solve(p).warnings.join(),/Welle/)
  assert.equal(blueprint(p,solve(p),'create').blocks.length,5)
  shaft.state.axis='q'
  assert.throws(()=>blueprint(p,solve(p),'sable'),/Zustand/)
  p.nodes[0].join={id:'Getriebe',port:'west'}
  assert.match(solve(p).errors.join(),/Kreis/)
})
test('missing sensors and invalid Lua only block control data',()=>{
  const p=emptyProject()
  const desk={...newBlock('Pult','aeroworks:control_desk'),computer:'computercraft:computer_normal',program:'test',requires:['hoehe']}
  p.nodes.push(desk)
  assert.throws(()=>controlFile(p,solve(p)),/Pflichtgerät/)
  p.nodes.push({...newBlock('Link','teutonlib:peripheral_link'),at:[2,0,0]},
    {...newBlock('Fass','minecraft:barrel'),at:[1,0,0]})
  p.links.push({from:'Pult',to:'Link',a:'east',b:'west',kind:'device',name:'hoehe'})
  const r=solve(p)
  assert.throws(()=>controlFile(p,r,()=>'local = )'))
  assert.equal(blueprint(p,r,'sable').sub_levels.length,1)
  assert.equal(controlFile(p,r,()=>'print(42)').programs.Pult,'print(42)')
})

test('untrusted portable settings reject inventories, arbitrary items and malformed modules',()=>{
  const p=referenceDrill(),desk=p.functions.Pult.nodes.find(n=>n.computer)
  desk.data.Items=[{id:'minecraft:diamond',count:64}]
  assert.throws(()=>checkProject(p),/Blockdaten/)
  delete desk.data.Items
  desk.data.Modules={}
  assert.throws(()=>checkProject(p),/Modulliste/)
  desk.data.Modules=[]
  desk.computer='minecraft:diamond'
  assert.throws(()=>checkProject(p),/Einbau/)
})
test('new age motor and misaligned functional link emit nonblocking warnings',()=>{
  const p=emptyProject()
  p.nodes=[newBlock('A','create_new_age:advanced_motor'),{...newBlock('B','create:shaft','south'),at:[1,0,0]}]
  p.links=[{from:'A',to:'B',a:'east',b:'west',kind:'shaft'}]
  assert.equal(solve(p).warnings.length,2)
  assert.equal(blueprint(p,solve(p),'create').blocks.length,2)
})
test('two displays in one row count four desk blocks and one computer',()=>{
  const p=emptyProject()
  p.nodes=Array.from({length:4},(_,i)=>({...newBlock('P'+i,'aeroworks:control_desk','south'),at:[i,0,0]}))
  p.nodes[0].computer='computercraft:computer_advanced'
  for(const n of p.nodes.slice(1,3))n.data.Modules=[{Type:'cc_aeroworks:two_digit_display',Socket:2}]
  const r=solve(p)
  assert.deepEqual(Object.fromEntries(r.materials),{'aeroworks:control_desk':4,'computercraft:computer_advanced':1,'cc_aeroworks:small_display':2})
})
