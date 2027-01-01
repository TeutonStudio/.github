import test from 'node:test'
import assert from 'node:assert/strict'
import {newCard,selectionCard} from '../src/cards.js'
import {newNode,previewGraph} from '../src/studio-engine.mjs'
import {replaceNodes,inspect,connections,applyWires,writeGraph,readGraph,editNode} from '../src/model.js'
import {configureDocument} from '../src/node-controls.js'
import {duplicateNodes} from '../src/studio-actions.js'
import {insertSavedReference,groupViews} from '../src/reference-groups.js'
import {checkDiagnostics,compileStudio,resultOf,exportGeometry,importLuaProjectCard,selectSublevel} from '../src/studio-graph.js'
import {syntaxErrorParams,parseLua} from '../src/lua-syntax.js'
import {graphPack} from '../src/graph-pack.js'
import {emptyProject,solve,extract,checkProject} from '../src/sublevel/engine.js'
import {operator,output,accepts,wire as connectBlock,sideHandle} from '../src/sublevel/block-graph.js'
import {defaultOutputs,setErrorSeverity,standaloneProject,vehicleEntries} from '../src/sublevel/workbench.js'
import {newBlock} from '../src/sublevel/catalog.js'
import {blueprint,controlFile} from '../src/sublevel/export.js'

const library={forms:{},modules:{}}
const message='Eingang sollte 2 oder größer sein'
const node=(kind,id,fields={})=>({...newNode(true,kind,id,0,0,true),...fields})
const configure=(d,path,value)=>configureDocument('building',d,resultOf(d).id,path,value)
const roundTrip=d=>readGraph(JSON.parse(JSON.stringify(writeGraph('building',d))),'building')
const set=(d,id,patch)=>editNode('building',d,{...d.graph.nodes.find(n=>n.id===id),...patch})
const wire=(d,source,target,port)=>{
  const rows=inspect('building',d)
  const rest=connections(rows).filter(w=>w.target!==target||w.port!==port)
  return applyWires('building',d,rows,source?[...rest,{source,target,port}]:rest)
}
function checked(value=2){
  let d=configure(newCard(),'resultType','COUNT')
  d=replaceNodes(d,[...d.graph.nodes,node('COUNT','f',{countValue:value}),
    node('GROUP_INPUT','argument',{name:'Eingang',valueType:'COUNT',defaultSource:'f'}),
    node('COUNT','two',{countValue:2}),node('INT_COMPARE','check',{inputs:['argument','two'],operation:'LESS'}),
    node('ERROR','err',{message})])
  d=configure(d,'resultMode','VALUE')
  d=wire(d,'argument',resultOf(d).id,'resultSource')
  return wire(d,'check','err','condition')
}
test('Fehler is a typed sink and checks native arguments at the strict boundary',()=>{
  let d=checked(1)
  assert.deepEqual(checkDiagnostics(d,library),[{nodeId:'err',blocking:true,message}])
  assert.throws(()=>previewGraph(true,d,library,''),{message})
  assert.throws(()=>exportGeometry(d,library),{message})
  assert.throws(()=>wire(d,'f','err','condition'))
  assert.throws(()=>wire(d,'err','check','in:0'))
  assert.deepEqual(checkDiagnostics(wire(d,'','err','condition'),library),[])
  d=roundTrip(d)
  assert.throws(()=>previewGraph(true,d,library,''),{message})
  d=set(d,'f',{countValue:2})
  assert.equal(previewGraph(true,d,library,'').value,'Anzahl: 2')
  assert.ok(!exportGeometry(d,library).graph.nodes.some(n=>n.kind==='ERROR'))
  const copy=duplicateNodes('building',d,['err','check'],['e2','c2'])
  assert.equal(copy.graph.nodes.find(n=>n.id==='e2').scriptInputs.condition,'c2')
})
test('a saved selection keeps its return value and the dependencies of an optional check',()=>{
  const entry=selectionCard('building',checked(1),['argument','err'],'Geprüfte Zahl',{},library)
  const d=roundTrip(entry.document)
  assert.equal(resultOf(d).resultSource,'argument')
  assert.throws(()=>previewGraph(true,d,library,''),{message})
  assert.equal(previewGraph(true,set(d,'f',{countValue:2}),library,'').value,'Anzahl: 2')
})
test('saved graph references check the actual call argument and preserve the original default',()=>{
  const entry={id:'M-v1',documentId:'M',version:1,name:'Mindestlänge',document:checked(),library,materials:{},mode:'building',collection:'graphs'}
  const inserted=insertSavedReference({mode:'building',document:newCard(),library,materials:{},entry})
  let d=inserted.document
  const group=groupViews(d,inspect('building',d)).find(g=>g.id===inserted.nodeId)
  assert.equal(group.ports[0].name,'Eingang')
  const target=group.ports[0],source=group.outputs[0].id
  assert.equal(previewGraph(true,d,library,source).value,'Anzahl: 2')
  d=replaceNodes(d,[...d.graph.nodes,node('COUNT','external',{countValue:1})])
  d=roundTrip(wire(d,'external',target.targetNode,target.targetPort))
  const [diagnostic]=checkDiagnostics(d,library)
  assert.equal(diagnostic.blocking,false)
  assert.ok(group.nodes.includes(diagnostic.nodeId))
  assert.throws(()=>previewGraph(true,d,library,source),/Mindestlänge · Eingang sollte/)
  d=configure(d,'resultType','COUNT')
  d=configure(d,'resultMode','VALUE')
  d=wire(d,source,resultOf(d).id,'resultSource')
  assert.throws(()=>previewGraph(true,d,library,''),/Mindestlänge · Eingang sollte/)
  assert.equal(previewGraph(true,set(d,'external',{countValue:3}),library,'').value,'Anzahl: 3')
  assert.equal(previewGraph(true,entry.document,library,'').value,'Anzahl: 2')
})
test('Lua error belongs only to its true branch, quotes plain messages and uses the existing CCVisual call format',()=>{
  let d=configure(newCard(),'resultType','PROGRAM')
  d=replaceNodes(d,[...d.graph.nodes,node('LUA_ARG_NUMBER','arg'),node('LUA_LESS','lt',{params:{b:2}}),
    node('LUA_IF','branch'),node('LUA_ERROR','action',{params:{message}})])
  for(const [from,to,input] of [['arg','lt','a'],['lt','branch','condition'],['action','branch','yes'],['branch',resultOf(d).id,'resultSource']])d=wire(d,from,to,input)
  d=roundTrip(d)
  const code=compileStudio(d,library)
  assert.match(code,/< 2\) then\n    error\("Eingang sollte 2 oder größer sein"\)\nend/)
  parseLua(compileStudio(set(d,'action',{params:{message:'Wert "falsch"\n\\Zeile'}}),library))
  const pack=graphPack({document:d,library,workspace:{},mode:'building'})
  const data=JSON.parse(new TextDecoder().decode(pack.get('cards/0.data')))
  const call=data.nodes.find(n=>n.id==='action')
  assert.equal(call.kind,'LUA_ADDON_CALL')
  assert.equal(call.params.api,'_G')
  assert.equal(call.params.method,'error')
  assert.equal(call.params.arg_0,message)
})
test('imported Lua functions accept a conditional or unconditional error statement',()=>{
  const condition=node('LUA_SYNTAX_EXPRESSION','cond')
  condition.params.pieces=['Eingang < 2']
  const action=node('LUA_SYNTAX_ERROR','action',{params:syntaxErrorParams(message,true),scriptInputs:{condition:'cond'}})
  const d=importLuaProjectCard({id:'demo',source:{output:'LUA_STATEMENT'},name:'Demo',rootId:'action',graphNodes:[condition,action]})
  assert.equal(compileStudio(roundTrip(d),library),'if Eingang < 2 then error("'+message+'") end')
  const always=set(d,'action',{params:syntaxErrorParams(message),scriptInputs:{}})
  assert.equal(compileStudio(always,library),'error("'+message+'")')
})
const check=()=>operator('ERROR','minimum',{},{when:'=Eingang < 2',message})
function assembly(){
  const p=emptyProject()
  p.functions.Welle={params:{Eingang:2},nodes:[newBlock('w','create:shaft','east'),check()],ports:{},links:[]}
  p.nodes=[{id:'Achse',call:'Welle',at:[0,0,0],args:{Eingang:1}}]
  return p
}
test('Sublevel checks run before construction, identify the call and block every build output',()=>{
  const p=assembly()
  p.functions.Welle.nodes[0].at[0]='=10 / (Eingang - 1)'
  let result=solve(p)
  assert.deepEqual(result.errors,['Achse · Welle · '+message])
  assert.deepEqual(result.failures.get('Achse'),result.errors)
  assert.equal(result.cells.length,0)
  for(const format of ['create','sable'])assert.throws(()=>blueprint(p,result,format),/Eingang sollte/)
  assert.throws(()=>controlFile(p,result),/Eingang sollte/)
  const d=selectSublevel(newCard())
  d.studio.sublevel=p
  const saved=roundTrip(d).studio.sublevel
  saved.nodes[0].args.Eingang=2
  result=solve(saved)
  assert.equal(result.cells.length,1)
  assert.deepEqual(result.errors,[])
  assert.deepEqual(solve(saved,'Welle',{Eingang:0}).failures.get('minimum'),['Welle · '+message])
})
test('Sublevel checks respect disabled, nested, repeated and excluded calls',()=>{
  const p=assembly()
  p.functions.Träger={params:{},nodes:p.nodes,ports:{},links:[]}
  p.nodes=[{id:'Bau',call:'Träger',at:[0,0,0],args:{},repeat:2,when:'=i == 2'}]
  assert.deepEqual(solve(p).failures.get('Bau'),['Bau[2]/Achse · Welle · '+message])
  p.outputs=[]
  assert.deepEqual(solve(p).errors,[])
  p.params.Eingang=1
  p.nodes.push(check())
  assert.deepEqual(solve(p).errors,[message])
  p.nodes.at(-1).when='=Eingang'
  assert.match(solve(p).errors[0],/wahr oder falsch/)
  p.nodes.at(-1).when=''
  assert.deepEqual(solve(p).errors,[])
})
test('an explicitly selected error node follows the extracted assembly and is optional',()=>{
  const p=emptyProject()
  p.params.Eingang=3
  p.nodes=[check(),newBlock('w','create:shaft','east')]
  const {project,id}=extract(p,'',['minimum','w'],'MitPrüfung')
  assert.equal(project.nodes.length,1)
  assert.equal(solve(project).cells.length,1)
  project.nodes[0].args.Eingang=0
  assert.match(solve(project).failures.get(id)[0],/Eingang sollte/)
  project.functions.MitPrüfung.nodes=project.functions.MitPrüfung.nodes.filter(n=>n.kind!=='ERROR')
  assert.deepEqual(solve(project).errors,[])
})

test('Fehler accepts assemblies in both modes and disconnects only its disappearing output',()=>{
  const entry=vehicleEntries.find(e=>e.kind==='VEHICLE_ERROR')
  assert.deepEqual(entry.preview.ports.map(p=>[p.name,p.types[0]]),[['Baugruppe','VEHICLE_BLOCK'],['Fehler wenn','BOOLEAN']])
  const p=assembly(),err=operator('ERROR','Prüfung',{},{when:true,message})
  const reader=operator('BLOCK_SIDE','Seite'),row=operator('BLOCK_ROW','Reihe',{side:'Seite'})
  p.nodes[0].args.Eingang=2
  p.nodes.push(err,reader,row,operator('COUNT','Zahl'))
  assert.equal(err.severity,'fatal')
  delete err.severity // legacy project
  assert.equal(output(err),null)
  assert.equal(accepts(p,'Zahl',err.id,'block'),false)
  assert.equal(accepts(p,reader.id,err.id,'block'),false)
  assert.equal(accepts(p,'Achse',err.id,'block',sideHandle('east')),false)
  connectBlock(p,p,err.id,'block','Achse')
  assert.equal(accepts(p,err.id,reader.id,'block'),false)
  p.outputs=['Achse']
  assert.deepEqual(solve(p).errors,[message])
  setErrorSeverity(p,err,'warning')
  assert.equal(output(err),'Block')
  for(const n of [reader,row])connectBlock(p,p,n.id,'block',err.id)
  assert.equal(accepts(p,row.id,err.id,'block'),false)
  p.outputs=[err.id,'Achse']
  setErrorSeverity(p,err,'fatal')
  assert.deepEqual(p.outputs,['Achse'])
  assert.deepEqual(row.inputs,{side:'Seite'})
  assert.deepEqual(reader.inputs,{})
  assert.deepEqual(err.inputs,{block:'Achse'})
  err.when=false
  assert.equal(solve(p).cells.length,1)
  err.severity='other'
  assert.throws(()=>checkProject(p),/Ungültiger Blockoperator/)
})

test('an acceptable error passes the entire assembly through once and keeps exports available',()=>{
  const d=selectSublevel(newCard()),p=d.studio.sublevel=emptyProject()
  const block=newBlock('Pult','aeroworks:control_desk','south')
  block.outputSide='east'
  const row=operator('BLOCK_ROW','Reihe',{block:block.id,side:block.id},{count:3})
  const err=operator('ERROR','Prüfung',{block:row.id},{severity:'warning',message,conditionSource:'flag'})
  p.nodes=[block,row,err,operator('BLOCK_SIDE','Seite',{block:err.id},{side:'east'})]
  assert.deepEqual(defaultOutputs(p),[err.id])
  const saved=roundTrip(d).studio.sublevel
  assert.deepEqual(saved.nodes[2],err)
  const frozen=standaloneProject(saved,()=>true)
  for(const r of [solve(saved,'',{},()=>true),solve(frozen)]){
    assert.deepEqual(r.errors,[])
    assert.deepEqual(r.warnings,[message])
    assert.deepEqual(r.notices.get(err.id),[message])
    assert.equal(r.failures.size,0)
    assert.equal(r.assembly.sizes[err.id],3)
    assert.deepEqual(r.available.Seite.side.cell.at,[2,0,0])
    assert.equal(blueprint(saved,r,'create').blocks.length,3)
    assert.equal(blueprint(saved,r,'sable').sub_levels[0].blocks.length,3)
    assert.equal(controlFile(saved,r).blocks.length,3)
  }
  assert.match(solve(saved).errors.join(),/Graphkarte/)
  const ok=solve(saved,'',{},()=>false)
  assert.deepEqual(ok.warnings,[])
  assert.equal(ok.cells.length,3)
  saved.outputs=[]
  assert.deepEqual(solve(saved).errors,[])
  assert.equal(solve(saved).cells.length,0)
})

test('only checks attached to the active branch report, including inside function calls',()=>{
  const p=assembly(),f=p.functions.Welle
  const [shaft,err]=f.nodes
  err.inputs.block=shaft.id
  const branch=operator('BLOCK_IF','Wahl',{yes:'w',no:'Ersatz'},{when:false})
  f.nodes.push(newBlock('Ersatz','minecraft:iron_block'),branch)
  assert.deepEqual(solve(p).errors,[])
  branch.when=true
  assert.deepEqual(solve(p).errors,['Achse · Welle · '+message])
  setErrorSeverity(f,err,'warning')
  connectBlock(f,p,branch.id,'yes',err.id)
  assert.deepEqual(solve(p).notices.get('Achse'),['Achse · Welle · '+message])
  branch.when=false
  assert.deepEqual(solve(p).warnings,[])
  assert.equal(solve(p).cells[0].block,'minecraft:iron_block')
})
