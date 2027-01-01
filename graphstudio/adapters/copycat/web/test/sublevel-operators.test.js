import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {newCard} from '../src/cards.js'
import {selectSublevel} from '../src/studio-graph.js'
import {writeGraph,readGraph} from '../src/model.js'
import {emptyProject,extract,referenceDrill,solve} from '../src/sublevel/engine.js'
import {defaultOutputs,removeParts} from '../src/sublevel/workbench.js'
import {newBlock,sides,axis,opposite} from '../src/sublevel/catalog.js'
import {blueprint,controlFile} from '../src/sublevel/export.js'
import {explicitProject,operator,wire,joinNodes,rowExample,accepts,sideOutputs,setSideOutputs,changeSingleSide,sideHandle,handleFor,resizeJoin,inputs,nodeSpacing} from '../src/sublevel/block-graph.js'

const block=(id,type='create:shaft')=>newBlock(id,type)
const project=(...nodes)=>({...emptyProject(),nodes})
const side=(id,block,side='east',extra={})=>operator('BLOCK_SIDE',id,{block},{side,...extra})
const row=(id,block,side,count)=>operator('BLOCK_ROW',id,{block,side},{count})
const join=(left,a,sideA,right,b,sideB,id='AB')=>joinNodes(left,a,sideA,right,b,sideB,[id+'a',id+'b',id])
const demo=()=>rowExample(newBlock,emptyProject)
const byId=(p,id)=>p.nodes.find(n=>n.id===id)
const geometry=r=>r.cells.map(c=>[c.at,c.block,c.state,c.data]).sort((a,b)=>a[0].join().localeCompare(b[0].join()))
function ok(p){
  const r=solve(p)
  assert.deepEqual(r.errors,[])
  assert.equal(new Set(r.cells.map(c=>c.path)).size,r.cells.length)
  return r
}

test('a block is the sole source of its faces, side readers do not create copies',()=>{
  const p=project(block('W'),side('A','W'),side('B','W','west'))
  const r=ok(p)
  assert.equal(r.cells.length,1)
  assert.equal(r.available.A.side.cell,r.cells[0])
  assert.equal(r.available.B.side.side,'west')
  assert.equal(accepts(p,'A','B','block'),false)
  assert.throws(()=>wire(p,p,'B','block','A'),/Anschlusstyp/)
  p.nodes.push(row('R','W','A',1))
  assert.equal(accepts(p,'R','A','block'),false)
  byId(p,'A').inputs.block='R'
  assert.match(solve(p).errors.join(),/Kreis/)
})

test('row counts include the original and support inline expressions, wires and each direction',()=>{
  const p=project(block('W'),side('A','W'),row('R','W','A',1))
  assert.deepEqual(ok(p).cells.map(c=>c.at),[[0,0,0]])
  p.params.Länge=3
  byId(p,'R').count='=Länge'
  for(const [name,dir] of Object.entries(sides)){
    byId(p,'A').side=name
    assert.deepEqual(ok(p).cells.map(c=>c.at),[[0,0,0],dir,dir.map(v=>v*2)])
  }
  p.nodes.push(operator('COUNT','N',{},{count:'=Länge+1'}))
  wire(p,p,'R','count','N')
  assert.equal(ok(p).materials.get('create:shaft'),4)
  for(const v of [0,-1,513]){
    byId(p,'N').count=v
    assert.match(solve(p).errors.join(),/Anzahl/)
  }
  wire(p,p,'R','count','')
  assert.equal(ok(p).cells.length,3)
})

test('all 36 face pairs snap, rotating directional state and axes of the second operand',()=>{
  const a=block('A','minecraft:iron_block'),b=block('B','create:mechanical_drill')
  a.at=[12,-3,6]
  b.at=[50,9,7]
  for(const dir of Object.keys(sides))for(const face of Object.keys(sides)){
    b.state.facing=face
    const p=project(a,b,...join('A','A',dir,'B','B',face))
    const r=ok(p)
    assert.deepEqual(r.positions.A,a.at)
    assert.deepEqual(r.positions.B,a.at.map((v,i)=>v+sides[dir][i]))
    assert.equal(r.cells[1].state.facing,opposite[dir])
    assert.equal(r.available.B[face].side,opposite[dir])
    assert.equal(b.state.facing,face)
    assert.equal(r.warnings.length,0)
    const shaft=block('B')
    shaft.state.axis=axis(face)
    p.nodes[1]=shaft
    assert.equal(ok(p).cells[1].state.axis,axis(dir))
  }
})

test('switching from two to three blocks adds the second joint, shrinking removes only that joint',()=>{
  const j=operator('BLOCK_JOIN','Verbindung',{left:'A',right:'B'})
  const p=project(block('A'),block('B','create:gearbox'),block('C'),j)
  const spacing=nodeSpacing(j)
  setSideOutputs(p,p,'B',['west','up'])
  setSideOutputs(p,p,'C',['west','down'])
  wire(p,p,j.id,'sideA','A')
  wire(p,p,j.id,'sideB','B',sideHandle('west'))
  const original=structuredClone(j)
  assert.deepEqual(Object.values(inputs(j)),['Block 1','Seite 1','Seite 2','Block 2'])
  assert.equal(accepts(p,'C',j.id,'blockC','out'),false)
  resizeJoin(j,3)
  assert.deepEqual(Object.values(inputs(j)),['Block 1','Seite 1','Seite 2','Block 2','Seite 3','Seite 4','Block 3'])
  assert.ok(nodeSpacing(j)>spacing)
  assert.match(solve(p).errors.join(),/Seite 3 fehlt.*Seite 4 fehlt.*Block 3 fehlt/)
  assert.equal(accepts(p,'C',j.id,'blockC',sideHandle('west')),false)
  assert.equal(accepts(p,'B',j.id,'sideBOut','out'),false)
  wire(p,p,j.id,'sideBOut','B',sideHandle('up'))
  wire(p,p,j.id,'sideC','C',sideHandle('west'))
  wire(p,p,j.id,'blockC','C')
  assert.deepEqual(defaultOutputs(p),[j.id])
  assert.deepEqual(ok(p).positions.C,[1,1,0])
  const doc=selectSublevel(newCard())
  doc.studio.sublevel=p
  const loaded=readGraph(JSON.parse(JSON.stringify(writeGraph('building',doc))),'building').studio.sublevel
  assert.deepEqual(loaded,p)
  assert.deepEqual(geometry(ok(loaded)),geometry(ok(p)))
  const {project:g,id}=extract(loaded,'',['B'],'Mitte')
  assert.equal(sideOutputs(byId(g,id),g).length,2)
  assert.deepEqual(geometry(ok(g)),geometry(ok(p)))
  resizeJoin(j,2)
  assert.deepEqual(j.inputs,original.inputs)
  assert.deepEqual(j.inputSides,original.inputSides)
  assert.deepEqual(defaultOutputs(p),['C',j.id])
  resizeJoin(j,3)
  assert.equal(j.inputs.sideBOut,undefined)
  assert.equal(j.inputSides.sideC,undefined)
})

test('the third block follows the selected outlet of the rotated middle row',()=>{
  const j=operator('BLOCK_JOIN','Chain',{left:'A',sideA:'Start',sideB:'In',right:'R',
    sideBOut:'Out',sideC:'C',blockC:'C'},{blockCount:3})
  const p=project(block('A'),side('Start','A','up'),block('B'),side('Out','B'),row('R','B','Out',3),
    side('In','R','west'),block('C'),j)
  byId(p,'A').state.axis='y'
  byId(p,'C').outputSide='east'
  p.outputs=[j.id]
  const r=ok(p)
  assert.deepEqual(r.cells.map(c=>c.at),Array.from({length:5},(_,i)=>[0,i,0]))
  assert.deepEqual(r.warnings,[])
  assert.deepEqual(r.connections.map(c=>[c.from,c.to]),[['A','B'],['R[3]/B','C']])
  assert.equal(r.assembly.sizes.Chain,5)
  assert.equal(blueprint(p,r,'create').blocks.length,5)
  assert.equal(blueprint(p,r,'sable').sub_levels[0].blocks.length,5)
  assert.deepEqual(geometry(ok(extract(p,'',['A','R','C'],'Gruppe').project)),geometry(r))
  j.fixed=true
  j.placement=r.assembly.placements.Chain
  byId(p,'R').count=1
  assert.deepEqual(ok(p).positions.C,[0,2,0])
  j.when=false
  assert.deepEqual(ok(p).cells.map(c=>c.path),['A'])
})

test('two independent middle faces work even when all blocks share a template',()=>{
  const j=operator('BLOCK_JOIN','Chain',{left:'W',sideA:'Start',sideB:'In',right:'W',
    sideBOut:'Turn',sideC:'In',blockC:'W'},{blockCount:3})
  const p=project(block('W'),side('Start','W'),side('In','W','west'),side('Turn','W','south'),j)
  assert.deepEqual(ok(p).cells.map(c=>c.at),[[0,0,0],[1,0,0],[1,0,1]])
  assert.equal(accepts(p,j.id,'Turn','block','out'),false)
  byId(p,'Turn').side='west'
  assert.match(solve(p).errors.join(),/Seite 2 und Seite 3/)
})

test('only two or three blocks are allowed and the second outlet must belong to block 2',()=>{
  const j=operator('BLOCK_JOIN','Chain',{left:'A',sideA:'A',sideB:'B',right:'B',sideBOut:'A',sideC:'C',blockC:'C'})
  const p=project(...['A','B','C'].map(id=>({...block(id),outputSide:'east'})),j)
  for(const size of [null,1,2.5,'3',4,26]){
    assert.throws(()=>resizeJoin(j,size),/Blockanzahl/)
    const invalid=operator('BLOCK_JOIN','Invalid',{},{blockCount:size})
    assert.match(solve(project(invalid)).errors.join(),/Ungültiger Blockoperator/)
  }
  assert.match(solve(p).errors.join(),/Ungültiger Blockoperator/)
  j.blockCount=3
  assert.match(solve(p).errors.join(),/Seite 3 gehört nicht zu Block 2/)
})

test('a non-rotatable upright desk reports a conflict and manual placement stays available',()=>{
  const p=project(block('A','minecraft:iron_block'),block('B','aeroworks:control_desk'),...join('A','A','up','B','B','west'))
  const r=solve(p)
  assert.match(r.errors.join(),/Drehung/)
  assert.throws(()=>blueprint(p,r,'create'),/Drehung/)
  byId(p,'AB').rotate=false
  assert.match(ok(p).warnings.join(),/gegenüber/)
})

test('rows copy the extent of the entire joined input, further joins use the original block face',()=>{
  const p=project(block('A'),block('B'),...join('A','A','east','B','B','west'),
    side('D','A'),row('R','AB','D',3),block('C'),...join('R','B','east','C','C','west','End'))
  const r=ok(p)
  assert.deepEqual(r.cells.map(c=>c.at[0]),[0,1,2,3,4,5,6])
  assert.equal(r.materials.get('create:shaft'),7)
  assert.equal(r.connections.length,4)
  assert.equal(r.assembly.trees.R.length,6)
  assert.equal(r.assembly.sizes.AB,2)
  assert.equal(r.assembly.sizes.R,6)
  assert.equal(r.assembly.sizes.End,7)
  assert.equal(r.assembly.occurrences.B.length,3)
  assert.equal(blueprint(p,r,'sable').sub_levels[0].blocks.length,7)
  wire(p,p,'D','block','AB')
  assert.match(solve(p).errors.join(),/Ursprungsblock/)
  byId(p,'D').member='B'
  assert.deepEqual(geometry(ok(p)),geometry(r))
  byId(p,'Enda').side='up'
  byId(p,'Enda').index=1
  assert.deepEqual(ok(p).positions.C,[3,1,0])
  byId(p,'Enda').index=4
  assert.match(solve(p).errors.join(),/Exemplar/)
})

test('functional connections remain paired within each copy of an assembly',()=>{
  const p=project(block('A'),block('B'),...join('A','A','east','B','B','west'),
    side('D','A','south'),row('R','AB','D',3))
  p.links.push({from:'A',to:'B',a:'east',b:'west',kind:'shaft'})
  const r=ok(p)
  assert.equal(r.connections.length,6)
  assert.deepEqual(r.warnings,[])
  assert.deepEqual(r.connections.filter(c=>c.main).map(c=>c.from),r.connections.filter(c=>!c.main).map(c=>c.from))
})

test('nested row and join rotate all member positions and their original faces together',()=>{
  const p=project(block('A'),block('B'),side('S','B'),row('R','B','S',2),
    row('D','R','S',2),...join('A','A','up','D','B','west'))
  const r=ok(p)
  assert.deepEqual(r.cells.map(c=>c.at),[0,1,2,3,4].map(y=>[0,y,0]))
  assert.ok(r.cells.slice(1).every(c=>c.state.axis==='y'))
  assert.equal(r.available.B.east.side,'up')
  assert.deepEqual(r.available.B.east.at,[0,4,0])
})

test('two assembled inputs use the selected internal blocks to align the complete groups',()=>{
  const p=project(block('A'),block('B'),block('C'),block('D'),
    ...join('A','A','east','B','B','west','AB'),...join('C','C','east','D','D','west','CD'),
    ...join('AB','B','south','CD','C','west','End'))
  const r=ok(p)
  assert.deepEqual(r.cells.map(c=>c.at),[[0,0,0],[1,0,0],[1,0,1],[1,0,2]])
  assert.deepEqual(r.cells.map(c=>c.state.axis),['x','x','z','z'])
  assert.deepEqual(r.available.D.east.at,[1,0,2])
  assert.equal(r.available.D.east.side,'south')
  assert.equal(r.cells.length,4)
})

test('a side from a different branch of a shared block cannot be passed as a local anchor',()=>{
  const p=project(block('A'),side('A1','A'),side('A2','A','south'),
    row('First','A','A1',2),row('Second','A','A2',2),side('End','First'),row('Final','Second','End',2))
  assert.match(solve(p).errors.join(),/anderen Baugruppe/)
})

test('wrong ownership, missing ports and mistyped connections block physical export',()=>{
  const p=demo()
  wire(p,p,'Strecke','side','Ausgang')
  assert.match(solve(p).errors.join(),/gehört nicht/)
  wire(p,p,'Strecke','side','')
  assert.match(solve(p).errors.join(),/Seite fehlt/)
  byId(p,'Strecke').inputs.side='Welle'
  assert.match(solve(p).errors.join(),/falschen Typ/)
})

test('a fixed join retains its transform when the preceding count changes and can be released',()=>{
  const p=demo(),end=byId(p,'Gesamt')
  end.placement=ok(p).assembly.placements.Gesamt
  end.fixed=true
  byId(p,'Strecke').count=2
  assert.deepEqual(ok(p).positions.Getriebe,[5,0,0])
  assert.match(ok(p).warnings.join(),/gegenüber/)
  end.fixed=false
  assert.deepEqual(ok(p).positions.Getriebe,[3,0,0])
  byId(p,'Welle').when=false
  const off=ok(p)
  assert.equal(off.cells.length,1)
  assert.ok(off.disabled.has('Getriebe'))
  byId(p,'Welle').when=true
  assert.equal(ok(p).cells.length,4)
})

test('function extraction retains external side references for simple sources, rows and nested joins',()=>{
  const p=demo()
  for(const id of ['Welle','Strecke','Antrieb','Gesamt']){
    const {project:q,id:call}=extract(p,'',[id],'Teil')
    assert.deepEqual(geometry(ok(q)),geometry(ok(p)))
    const row=byId(q.functions.Teil,'Strecke')
    if(!row)continue
    q.functions.Teil.params.Länge=4
    row.count='=Länge'
    byId(q,call).args.Länge=7
    const r=ok(q)
    assert.equal(r.cells.length,9)
    assert.deepEqual(r.cells.find(c=>c.block==='create:gearbox').at,[8,0,0])
  }
})

test('graph card persistence keeps typed inputs, counts, layout and placements',()=>{
  const source=JSON.parse(readFileSync(new URL('../src/examples/shared-count.json',import.meta.url)))
  const d=selectSublevel(source)
  d.studio.sublevel=demo()
  const restored=readGraph(JSON.parse(JSON.stringify(writeGraph('building',d))),'building')
  assert.deepEqual(restored.studio.sublevel,d.studio.sublevel)
  assert.equal(ok(restored.studio.sublevel).cells.length,6)
})

test('legacy connections open as explicit nodes without altering the TerrA vehicle',()=>{
  const old=referenceDrill(),p=explicitProject(old)
  assert.equal(p.nodes.filter(n=>n.kind==='BLOCK_JOIN').length,3)
  assert.equal(p.nodes.filter(n=>n.kind==='BLOCK_SIDE').length,6)
  assert.ok(!p.nodes.some(n=>n.join))
  assert.equal(explicitProject(p),p)
  const r=ok(p),before=ok(old)
  assert.equal(r.cells.length,50)
  assert.deepEqual(r.warnings,[])
  assert.deepEqual(geometry(r),geometry(before))
  const files=[controlFile(p,r),controlFile(old,before)]
  // The graph is evaluated by terminal, the control protocol identifies blocks by path.
  for(const file of files)file.blocks.sort((a,b)=>a.id.localeCompare(b.id))
  assert.deepEqual(files[0],files[1])
})

test('direct side outlets stay typed and all six choices drive rows without reader nodes',()=>{
  const p=project(block('W'),row('R','W','',3))
  assert.ok(accepts(p,'W','R','side','sideOut'))
  assert.ok(!accepts(p,'W','R','side','out'))
  assert.ok(!accepts(p,'W','R','block','sideOut'))
  wire(p,p,'R','side','W')
  assert.equal(p.nodes.length,2)
  for(const [side,dir] of Object.entries(sides)){
    byId(p,'W').outputSide=side
    assert.deepEqual(ok(p).cells.map(c=>c.at),[0,1,2].map(n=>dir.map(x=>n*x||0)))
  }
  const doc=selectSublevel(newCard())
  doc.studio.sublevel=p
  const loaded=readGraph(JSON.parse(JSON.stringify(writeGraph('building',doc))),'building')
  assert.deepEqual(geometry(ok(loaded.studio.sublevel)),geometry(ok(p)))
  wire(p,p,'R','side','')
  assert.match(solve(p).errors.join(),/Seite fehlt/)
})
test('direct sides rotate with joined blocks, survive extraction and coexist with another reader',()=>{
  const A=block('A'),B=block('B')
  A.outputSide='up';B.outputSide='west'
  const p=project(A,B,operator('BLOCK_JOIN','AB',{left:'A',sideA:'A',right:'B',sideB:'B'}),
    side('Extra','B','east'),row('Repeat','AB','Extra',2))
  const original=ok(p)
  assert.equal(original.cells.length,4)
  assert.deepEqual(original.positions.B,[0,1,0])
  const group=extract(p,'',['A'],'Funktion')
  assert.equal(byId(group.project,'AB').inputs.sideA,group.id)
  assert.ok(byId(group.project,group.id).outputSide)
  assert.deepEqual(geometry(ok(group.project)),geometry(original))
  const doc=selectSublevel(newCard())
  doc.studio.sublevel=group.project
  const loaded=readGraph(JSON.parse(JSON.stringify(writeGraph('building',doc))),'building')
  assert.deepEqual(geometry(ok(loaded.studio.sublevel)),geometry(original))
})

test('Anbauen permits any of the 64 subsets and only accepts a visible, named output',()=>{
  const p=project(block('W'),row('R','W','',3))
  const W=byId(p,'W'),R=byId(p,'R')
  const faces=Object.keys(sides)
  for(let mask=0;mask<64;mask++){
    const selected=faces.filter((_,i)=>mask&(1<<i))
    setSideOutputs(p,p,'W',selected)
    assert.deepEqual(sideOutputs(W,p),selected)
    assert.ok(accepts(p,'W','R','block','out'))
    assert.equal(accepts(p,'W','R','side','sideOut'),selected.length===1)
    for(const face of faces){
      assert.equal(accepts(p,'W','R','side',sideHandle(face)),selected.includes(face))
      assert.equal(accepts(p,'W','R','block',sideHandle(face)),false)
      if(!selected.includes(face)){
        assert.throws(()=>wire(p,p,'R','side','W',sideHandle(face)),/Anschlusstyp/)
        continue
      }
      wire(p,p,'R','side','W',sideHandle(face))
      assert.equal(handleFor(W,R,'side'),sideHandle(face))
      assert.deepEqual(ok(p).cells.at(-1).at,sides[face].map(x=>2*x||0))
    }
  }
})

test('two outlets control different steps, preserve their wiring through reload and publish separate function ports',()=>{
  const p=project(block('A'),block('B'),operator('BLOCK_JOIN','AB',{left:'A',right:'B'}),row('R','AB','',2))
  setSideOutputs(p,p,'A',['up','east'])
  setSideOutputs(p,p,'B',['west'])
  wire(p,p,'AB','sideA','A',sideHandle('east'))
  wire(p,p,'AB','sideB','B',sideHandle('west'))
  wire(p,p,'R','side','A',sideHandle('up'))
  const original=ok(p)
  assert.deepEqual(original.cells.map(c=>c.at),[[0,0,0],[1,0,0],[0,1,0],[1,1,0]])
  const doc=selectSublevel(newCard())
  doc.studio.sublevel=p
  const loaded=readGraph(JSON.parse(JSON.stringify(writeGraph('building',doc))),'building').studio.sublevel
  assert.deepEqual(geometry(ok(loaded)),geometry(original))
  const {project:g,id}=extract(loaded,'',['A'],'Anker')
  const call=byId(g,id)
  assert.equal(sideOutputs(call,g).length,2)
  assert.notEqual(byId(g,'AB').inputSides.sideA,byId(g,'R').inputSides.side)
  assert.deepEqual(geometry(ok(g)),geometry(original))
  assert.ok(!g.nodes.some(n=>n.kind==='BLOCK_SIDE'))
  setSideOutputs(g,g,id,[])
  assert.deepEqual(sideOutputs(call,g),[])
  assert.equal(byId(g,'AB').inputs.left,id)
  assert.equal(byId(g,'AB').inputs.sideA,undefined)
  assert.equal(byId(g,'R').inputs.side,undefined)
})

test('removing a face only disconnects its consumers and leaves block and independent side readers intact',()=>{
  const p=project(block('W'),side('Extra','W','down'),row('R','W','',2),row('S','R','',3))
  wire(p,p,'R','side','W')
  setSideOutputs(p,p,'W',Object.keys(sides))
  wire(p,p,'S','side','W',sideHandle('up'))
  assert.equal(ok(p).cells.length,6)
  setSideOutputs(p,p,'W',['east'])
  assert.deepEqual(byId(p,'R').inputSides,{side:'east'})
  assert.deepEqual(byId(p,'S').inputs,{block:'R'})
  assert.equal(byId(p,'S').inputSides,undefined)
  assert.match(solve(p).errors.join(),/Seite fehlt/)
  wire(p,p,'S','side','Extra','out')
  assert.equal(ok(p).cells.length,6)
  changeSingleSide(p,p,'W','north')
  assert.equal(byId(p,'R').inputSides.side,'north')
  assert.deepEqual(ok(p).cells[1].at,[0,0,-1])
  setSideOutputs(p,p,'W',[])
  assert.equal(byId(p,'R').inputs.block,'W')
  assert.equal(byId(p,'Extra').inputs.block,'W')
  assert.equal(byId(p,'S').inputs.side,'Extra')
  setSideOutputs(p,p,'W',['north'])
  wire(p,p,'R','side','W')
  removeParts(p,['W'])
  assert.equal(byId(p,'R').inputSides,undefined)
  assert.deepEqual(byId(p,'R').inputs,{})
})

test('invalid outlets are rejected and a hidden face cannot be smuggled in via a saved wire',()=>{
  const p=project(block('W'),row('R','W','W',2))
  const W=byId(p,'W'),R=byId(p,'R')
  W.outputSides=['east','east']
  assert.match(solve(p).errors.join(),/Seitenausgang/)
  W.outputSides=['east']
  R.inputSides={side:'north'}
  assert.match(solve(p).errors.join(),/Ungültige Blockseite/)
  R.inputSides={block:'east'}
  assert.match(solve(p).errors.join(),/Blockoperator/)
})
