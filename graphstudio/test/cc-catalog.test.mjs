import test from 'node:test'
import assert from 'node:assert/strict'
import {inferCallables,readCcCatalog} from '../adapters/copycat/web/src/cc-catalog.js'
import {compile,connect,newNode} from '../adapters/copycat/web/src/lua-graph.mjs'

test('repository declarations retain aliases, module names and dynamic arguments', () => {
  const calls = inferCallables(`
    class Channels : ILuaAPI {
      override fun getModuleName() = "mod.channels"
      @LuaFunction("send", mainThread = true)
      fun sendChannel(key: String, args: IArguments): Boolean = true
    }`, 'src/main/kotlin/ChannelsApi.kt', 'sample')
  assert.deepEqual(calls.map(x=>[x.mod,x.receiver,x.api,x.method,x.output,x.arguments,x.dynamicArguments]), [
    ['sample','module','mod.channels','send','BOOLEAN',[{name:'key',type:'STRING'}],true],
  ])
})

test('repository manifests keep exact source commit and produce a peripheral call', async () => {
  const [signature] = await readCcCatalog([{path:'ccvisual.api.json'}], async () => JSON.stringify({
    schema:1,calls:[{receiver:'nickname',method:'set',arguments:[{name:'Strength',type:'INT'}],output:'SCRIPT'}],
  }), 'sample', 'a'.repeat(40))
  assert.equal(signature.commit,'a'.repeat(40))
  const result = newNode('RESULT',0,0,'result')
  const call = {...newNode('ADDON_CALL',0,0,'call'),params:{...signature, address:'Motor',arg_0:42}}
  const graph = connect({format:'graphstudio.declarative-lua',schema:1,id:'project',name:'Project',nodes:[result,call],edges:[]},'call','result','body')
  assert.equal(compile(graph),'peripheral.call(require("ccvisual.peripherals").resolveNickname("Motor"), "set", 42)\n')
})
