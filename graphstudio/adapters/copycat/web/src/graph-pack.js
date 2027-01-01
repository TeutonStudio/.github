import {cardResult} from './card-types.js'
import {inspect} from './model.js'
import {checkArguments, importLuaProjectCard, isProgram, isScript, scriptEntry, sharedValueForPack} from './studio-graph.js'
import {isLuaSyntax, syntaxPorts} from './lua-syntax.js'
import {definitionFor, portsFor} from './lua-graph.mjs'
import {referenceAt, resolveReference} from './reference-navigation.js'
import {referenceKey} from './reference-sources.js'

const encoder = new TextEncoder()
const json = value => encoder.encode(JSON.stringify(value))
const maximum = 192 * 1024 * 1024
const archiveMaximum = 24 * 1024 * 1024
const maxCards = 32_000

function projectFile(source, file) {
  return typeof source?.file === 'string' && source.kind === 'module' ? source.file : file
}

/** Freeze the reachable version graph. Imported Lua projects also carry the complete
 * original module set for computed require/loadfile calls. */
export function graphPack({document, mode, library, workspace, project, resolveDraft}) {
  checkArguments(document,library)
  const sources = document.studio?.luaSource ? project?.project : null
  const files = Object.fromEntries(Object.entries(sources?.files || {}).map(([path, text]) => [path, encoder.encode(text)]))
  const task = [{id:'root', document, library, mode}]
  const queued = new Map([['root','root']])
  const cards = []
  const entries = new Map()
  const requirements = new Set(sources?.metadata?.requirements || document.studio?.requirements || [])
  const rootNode=cardResult(document)
  const handler=document.graph.nodes.find(node=>node.id===rootNode?.resultSource)?.kind==='LUA_AERO_HANDLER'
  const startMode = sources?.metadata?.startMode || document.studio?.startMode || (handler?'display-handler':undefined)
  let schema = requirements.size || startMode ? 2 : 1
  const rootSource = document.studio?.luaSource
  const entrypoint = rootSource?.file || 'main.lua'
  const compiledFiles = new Set()
  let bucket = [], bucketSize = 0, bucketIndex = 0
  function flush() {
    if (!bucket.length) return
    const bytes = new Uint8Array(bucketSize)
    let offset = 0
    for (const card of bucket) {
      bytes.set(card,offset)
      offset += card.length
    }
    entries.set('cards/' + bucketIndex++ + '.data', bytes)
    bucket = []
    bucketSize = 0
  }

  function enqueue(id, data) {
    if (rootSource?.identity && id === 'lua:' + rootSource.identity) return 'root'
    if (!queued.has(id)) {
      if (queued.size >= maxCards) throw new Error('Das Graphpaket überschreitet ' + maxCards + ' Karten.')
      const key = 'card-' + queued.size
      queued.set(id,key)
      task.push({id:key, ...data})
    }
    return queued.get(id)
  }

  function reference(card, node) {
    const ref = referenceAt(card.document, node.id, card.library)
    if (!ref) return null
    if (ref.collection === 'luaProject') {
      const original = project?.fromReference(ref)
      // Some migrated inline bodies only carry frozen source pieces.
      if (!original && node.params?.inline && !project) return null
      if (!original) throw new Error('Die genaue Lua-Definition fehlt: ' + (ref.name || ref.documentId))
      const draft = resolveDraft?.(ref, node)
      const dependency = draft?.graph?.nodes?.every(item => Number.isFinite(item.x)) ? draft : importLuaProjectCard(original)
      return enqueue('lua:' + ref.documentId, {document:dependency, library:card.library, mode:'building'})
    }
    const source = resolveReference(card.document, node.id, card.library, workspace)
    return enqueue('ref:' + referenceKey(ref), source)
  }

  if (sources) {
    const editedFiles = Object.values(workspace?.drafts || {}).map(draft=>draft.document?.studio?.luaSource)
      .filter(source=>source?.revision===sources.revision).map(source=>source.file)
    for (const path of new Set([entrypoint,...editedFiles])) {
      if (rootSource.kind === 'module' && path === entrypoint) continue
      const module = project.card('module:' + path)
      if (!module) continue
      const ref = {documentId:module.id, version:1, collection:'luaProject', revision:sources.revision}
      const edited = resolveDraft?.(ref)
      enqueue('lua:' + module.id, {document:edited || importLuaProjectCard(module), library, mode:'building'})
    }
  }

  for (let index = 0; index < task.length; index++) {
    const card = task[index]
    const graph = card.document
    const source = graph.studio?.luaSource
    const result = cardResult(graph)
    const syntax = Boolean(source)
    const program = isProgram(result) || Boolean(result?.studioProgramSource || graph.studio?.programSource)
    const kind = syntax ? 'syntax' : program || card.id === 'root' ? 'declarative' : 'reference'
    const root = (isProgram(result) ? result.resultSource : result?.studioProgramSource || graph.studio?.programSource) || null
    const syntaxOnly = syntax && graph.graph.nodes.every(node=>isScript(node) || isProgram(node) || node.id==='empty_wall')
    const inspected = syntaxOnly ? graph.graph.nodes.filter(node=>isScript(node) || isProgram(node)).map(scriptEntry) : inspect(card.mode, graph)
    const rows = new Map(inspected.map(row => [row.node.id, row]))
    const shared = new Set()
    for (const node of graph.graph.nodes) {
      if (isScript(node) && !isLuaSyntax(node)) {
        for (const id of Object.values(node.scriptInputs || {})) if (id) shared.add(id)
      }
    }
    const nodes = graph.graph.nodes.map(node => {
      const row = rows.get(node.id)
      const params = structuredClone(node.params || {})
      const target = reference(card, node)
      if (target && params.inline === true) params.pieces = ['']
      let inputs = (row?.ports || []).map(port => ({
        id:port.id, label:port.name || port.id, type:port.types?.[0] || 'ANY', source:port.source || null,
      }))
      if (isLuaSyntax(node)) {
        inputs = syntaxPorts(node).map(port => ({...port, source:node.scriptInputs?.[port.id] || null}))
      } else if (isScript(node)) {
        inputs = portsFor({...node,kind:node.kind.slice(4)}).map(port => ({
          id:port.id, label:port.label, type:port.type, source:node.scriptInputs?.[port.id] || null, default:port.value, optional:port.optional,
        }))
      }
      if (!isScript(node) && shared.has(node.id) && ['INT','COUNT','BOOLEAN','POSITION'].includes(row?.outputType)) {
        try {
          const value = sharedValueForPack(graph, card.library, node.id)
          params.staticValue = value.value
        } catch (error) {
          params.staticProblem = error.message
        }
      }
      if (node.kind.startsWith('LUA_AERO') || ['LUA_NIL','LUA_TABLE_GET','LUA_TABLE_VALUE','LUA_AS_NUMBER'].includes(node.kind)) {
        schema=2
        for(const dependency of definitionFor({...node,kind:node.kind.slice(4)}).requirements || [])requirements.add(dependency)
      }
      if (node.kind === 'LUA_ADDON_CALL'  && params.mod) requirements.add(params.mod)
      const label = node.name || row?.node.name || node.kind
      // Older CCVisual compilers already support calls on the global table.
      // Keep the editable ERROR node in the original card.
      if(node.kind==='LUA_ERROR'){
        Object.assign(params,{receiver:'global',api:'_G',method:'error',arguments:[{name:'Fehlermeldung',type:'STRING'}],output:'SCRIPT',arg_0:params.message})
        return {id:node.id,kind:'LUA_ADDON_CALL',label,params,x:node.x,y:node.y,output:'SCRIPT',inputs:inputs.map(p=>({...p,id:'arg_0'}))}
      }
      return {id:node.id, kind:node.kind, label, params, x:node.x ?? 0, y:node.y ?? 0, output:row?.outputType || null, inputs, reference:target}
    })
    for (const group of graph.graph.nodeGroups || []) {
      if (nodes.some(node => node.id === group.id)) continue
      const target = reference(card, group)
      if (!target) continue
      const members = nodes.filter(node => group.nodes?.includes(node.id))
      nodes.push({id:group.id, kind:'GRAPH_REFERENCE', label:group.name || 'Graphreferenz', output:null,
        x:members[0]?.x || 0, y:(members[0]?.y || 0)-80, params:{}, inputs:[], reference:target})
    }

    let file = projectFile(source, !rootSource && card.id === 'root' ? 'main.lua' : undefined)
    if (file && compiledFiles.has(file)) file = undefined
    if (file) compiledFiles.add(file)
    const {referenceSources, ...studio} = graph.studio || {}
    const {graphDefinitions, ...body} = graph.graph
    const original = syntaxOnly ? undefined : {...graph, studio, graph:body}
    const payload = json({mode:kind, root, nodes, original, origin:source})
    if (bucket.length >= 128 || bucketSize + payload.length > 1024 * 1024) flush()
    cards.push({id:card.id, path:'cards/' + bucketIndex + '.data', offset:bucketSize, length:payload.length, name:graph.name || card.id, file})
    bucket.push(payload)
    bucketSize += payload.length
  }

  flush()
  if (!compiledFiles.has(entrypoint) && !Object.hasOwn(files, entrypoint)) {
    throw new Error('Die Lua-Einstiegsdatei fehlt: ' + entrypoint)
  }
  if (Object.keys(files).length > 1024) throw new Error('Das Graphpaket überschreitet 1024 Dateien.')
  for (const [path, bytes] of Object.entries(files)) {
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(path) || path.split('/').some(part => part === '.' || part === '..')) {
      throw new Error('Ungültiger Paketpfad: ' + path)
    }
    entries.set('files/' + path, bytes)
  }
  entries.set('manifest.json', json({format:'graphstudio.graphpack', schema, name:document.name, root:'root',
    entrypoint, startMode, cards, requirements:[...requirements].sort(), files:Object.keys(files)}))
  return entries
}

const checksums = Uint32Array.from({length:256}, (_, index) => {
  for (let i = 0; i < 8; i++) index = (index >>> 1) ^ ((index & 1) ? 0xedb88320 : 0)
  return index
})
function crc32(bytes) {
  let crc = ~0
  for (const byte of bytes) crc = (crc >>> 8) ^ checksums[(crc ^ byte) & 255]
  return ~crc >>> 0
}

export async function zipGraphPack(entries) {
  if ([...entries.values()].some(bytes => bytes.length > 4 * 1024 * 1024) ||
      [...entries.values()].reduce((size, bytes) => size + bytes.length, 0) > maximum) {
    throw new Error('Das entpackte Graphpaket überschreitet das Größenlimit.')
  }
  const parts = [], directory = []
  let offset = 0, directorySize = 0
  for (const [path, bytes] of entries) {
    const name = encoder.encode(path)
    let compressed = bytes
    if (typeof CompressionStream === 'function') {
      const compressor = new CompressionStream('deflate-raw')
      const data = await new Response(new Blob([bytes]).stream().pipeThrough(compressor)).arrayBuffer()
      if (data.byteLength < bytes.length) compressed = new Uint8Array(data)
    }
    const method = compressed === bytes ? 0 : 8
    const crc = crc32(bytes)
    const local = new DataView(new ArrayBuffer(30))
    const entry = new DataView(new ArrayBuffer(46))
    local.setUint32(0, 0x04034b50, true)
    entry.setUint32(0, 0x02014b50, true)
    for (const [header, start] of [[local,4],[entry,6]]) {
      header.setUint16(start, 20, true)
      header.setUint16(start + 4, method, true)
      header.setUint32(start + 10, crc, true)
      header.setUint32(start + 14, compressed.length, true)
      header.setUint32(start + 18, bytes.length, true)
      header.setUint16(start + 22, name.length, true)
    }
    entry.setUint16(4, 20, true)
    entry.setUint32(42, offset, true)
    parts.push(local.buffer, name, compressed)
    directory.push(entry.buffer, name)
    offset += 30 + name.length + compressed.length
    directorySize += 46 + name.length
    if (offset + directorySize + 22 > archiveMaximum) throw new Error('Das Graphpaket überschreitet 24 MiB.')
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.size, true)
  end.setUint16(10, entries.size, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...directory, end.buffer], {type:'application/zip'})
}
