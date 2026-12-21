import test from 'node:test'
import assert from 'node:assert/strict'
import luaparse from 'luaparse'
import {aeroworksDemoProjects} from '../scripts/aeroworks-demos.mjs'
import {catalog,compile,newNode} from '../adapters/copycat/web/src/lua-graph.mjs'
import {aeroworksTypedExamples,aeroworksTypedGraph} from '../adapters/copycat/web/src/aeroworks-examples.js'

test('all packaged desk demos have source and launch requirements',()=>{
  const projects=aeroworksDemoProjects()
  assert.equal(projects.length,13)
  assert.equal(projects.find(project=>project.metadata.id==='touch-test').metadata.startMode,'display-handler')
  for(const {metadata,project} of projects){
    assert.deepEqual(metadata.requirements,['cc_aeroworks@1.6.0'])
    assert.ok(project.documents['module:'+metadata.entrypoint])
    luaparse.parse(project.files[metadata.entrypoint],{luaVersion:'5.3'})
  }
})

test('wired, embedded, inputs, pixel, handler and telemetry graphs generate Lua',()=>{
  for(const {id} of aeroworksTypedExamples){
    const lua=compile(aeroworksTypedGraph(id))
    luaparse.parse(lua,{luaVersion:'5.3'})
    if(id==='wired'||id==='embedded'){
      assert.equal(lua.match(/setDisplayNumber/g)?.length,1)
      assert.match(lua,/, 42\)/)
    }
  }
})

test('deskcomputer resolves one unbound display and passes both results to the writer',()=>{
  const graph=aeroworksTypedGraph('embedded',{display:2,value:-7})
  const lua=compile(graph)
  assert.match(lua,/local _gs1, _gs2 = require\("cc_aeroworks.peripherals"\)\["getDisplayTarget"\]\(2\)/)
  assert.match(lua,/assert\(_gs1, .*\)\)\["setDisplayNumber"\]\(_gs2, -7\)/)
  assert.equal(lua.match(/getDisplayTarget/g).length,1)
  assert.throws(()=>aeroworksTypedGraph('embedded',{display:0}),/ab 1/)
  assert.throws(()=>aeroworksTypedGraph('embedded',{value:1.5}),/ganze Zahl/)
  assert.notEqual(graph.id,aeroworksTypedGraph('embedded').id)
})

test('live desk graph blocks on a tap before writing its X coordinate',()=>{
  const lua=compile(aeroworksTypedGraph('desk-touch'))
  assert.match(lua,/while true do\n +local .*os.pullEvent\("cc_aeroworks_console_touch"\)/)
  assert.match(lua,/\["setDisplayNumber"\]\(_gs\d+, _gs6, true\)/)
  assert.equal(lua.match(/os.pullEvent/g).length,1)
})

test('sequenced calls expose distinct indexed results and only execute once',()=>{
  const kind='AERO.event.cc_aeroworks_console_input'
  assert.equal(catalog[kind+'.return.6'].output,'INT|NIL')
  const steps=[
    newNode(kind,0,0,'event'),
    newNode(kind+'.return.6',1,0,'a'),
    newNode(kind+'.return.9',1,1,'b'),
    newNode('PRINT',2,0,'printA'),
    newNode('PRINT',2,1,'printB'),
    {...newNode('SEQUENCE',3,0,'sequence'),slots:['first','second','third']},
    newNode('RESULT',4,0,'result'),
  ]
  const edge=(from,to,port)=>({from,to,port})
  const edges=[edge('event','a','call'),edge('event','b','call'),edge('a','printA','value'),edge('b','printB','value'),
    edge('event','sequence','first'),edge('printA','sequence','second'),edge('printB','sequence','third'),edge('sequence','result','body')]
  const graph={format:'graphstudio.declarative-lua',schema:1,id:'event',name:'Event',nodes:steps,edges}
  const generated=compile(graph)
  assert.equal(generated.match(/os.pullEvent/g)?.length,1)
  assert.match(generated,/print\(_gs6\)\nprint\(_gs9\)/)
  assert.throws(()=>compile({...graph,edges:edges.map(e=>e.to==='sequence'&&e.port==='first'?{...e,from:'printA'}:e)}),/vor seiner Rückgabe/)
})

test('tank panel shares one typed chain across refresh and touch callbacks',()=>{
  const graph=aeroworksTypedGraph('tankliste')
  assert.equal(graph.nodes.length,7)
  const lua=compile(graph)
  for(const name of ['onTap','onDraw','onRefresh']) assert.ok(lua.includes(name+' = function(_gs_event)'))
  for(const name of ['getStorageView','getStorageContents','getTankLevels','showStorage']){
    assert.equal(lua.split(name).length,4)
    assert.ok(catalog['AERO.touchdisplay.'+name].description)
  }
  assert.equal(aeroworksTypedExamples.find(item=>item.id==='tankliste').startMode,'display-handler')
  graph.nodes.find(n=>n.id==='view').params.arg_1=5
  assert.ok(compile(graph).includes('(_gs_event, 5)'))
})

test('responsive text and two-page monitor export as typed display handlers',()=>{
  const text=compile(aeroworksTypedGraph('schrift'))
  assert.match(text,/showText.*_gs_event, "OK"/)
  const monitor=compile(aeroworksTypedGraph('tankmonitor'))
  for(const name of ['getStorageGroup','getFlow','getRemainingTime','isThreshold','touchButton','getPage','showText','showSvg','showTrend','showAlarm']){
    assert.ok(monitor.includes('["'+name+'"]('),name)
    assert.ok(catalog['AERO.touchdisplay.'+name].description)
  }
  assert.equal(monitor.split('["touchButton"]').length,3)
  assert.ok(monitor.includes('onRefresh = function'))
  assert.ok(monitor.includes('onTap = function'))
})
