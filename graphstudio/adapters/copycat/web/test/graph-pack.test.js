import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {graphPack,zipGraphPack} from '../src/graph-pack.js'
import {compileStudio} from '../src/studio-graph.js'

const fixture = JSON.parse(readFileSync(new URL('../src/examples/shared-count.json', import.meta.url)))
const decode = bytes => JSON.parse(new TextDecoder().decode(bytes))

test('mixed script export keeps the visible card and the exact native value used by Lua', async () => {
  const entries = graphPack({document:fixture,mode:'building',library:{},workspace:{}})
  const manifest = decode(entries.get('manifest.json'))
  const card = manifest.cards[0]
  assert.equal(card.file,'main.lua')
  const decoded = decode(entries.get(card.path).subarray(card.offset,card.offset+card.length))
  assert.equal(decoded.nodes.length,fixture.graph.nodes.length)
  assert.equal(decoded.nodes.find(node=>node.kind==='COUNT').params.staticValue,4)
  assert.match(compileStudio(fixture,{}),/for _gsi1 = 1, 4 do/)
  const zip = new Uint8Array(await (await zipGraphPack(entries)).arrayBuffer())
  assert.deepEqual([...zip.subarray(0,4)],[0x50,0x4b,3,4])
})
