import {readCcCatalog} from './cc-catalog.js'
import vanilla from './data/minecraft-materials.json' with { type: 'json' }

export const FAITHFUL = 'https://github.com/Faithful-Resource-Pack/Faithful-64x-Java/tree/1.21.1'
const resourcePattern = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/
export function resourceId(value) {
  const id = value.includes(':') ? value : `minecraft:${value}`
  if (!resourcePattern.test(id) || id.includes('..')) throw new Error(`Ungültige Ressourcen-ID: ${value}`)
  return id
}
export function parseMaterial(value) {
  const match = /^([^\[\]]+)(?:\[([^\]]*)\])?$/.exec(value)
  if (!match) throw new Error('Ungültiger Blockzustand.')
  const properties = {}
  for (const pair of (match[2] || '').split(',').filter(Boolean)) {
    const parts = pair.split('=')
    if (parts.length !== 2 || !parts.every(part => /^[a-z0-9_]+$/.test(part))) throw new Error('Ungültige Zustandseigenschaft.')
    properties[parts[0]] = parts[1]
  }
  return { block: resourceId(match[1]), properties }
}
export function materialValue(block, properties = {}) {
  const entries = Object.entries(properties).sort(([a], [b]) => a.localeCompare(b))
  return resourceId(block) + (entries.length ? `[${entries.map(([key, value]) => `${key}=${value}`).join(',')}]` : '')
}
export function stateOptions(state) {
  const options = {}
  const add = (key, value) => { if (!['OR', 'AND'].includes(key)) for (const item of String(value).split('|')) (options[key] ??= new Set()).add(item) }
  for (const key of Object.keys(state?.variants || {})) for (const pair of key.split(',').filter(Boolean)) { const [key, value] = pair.split('='); add(key, value) }
  const walk = condition => { for (const [key, value] of Object.entries(condition || {})) Array.isArray(value) ? value.forEach(walk) : add(key, value) }
  for (const part of state?.multipart || []) walk(part.when)
  return Object.fromEntries(Object.entries(options).map(([key, values]) => [key, [...values]]))
}
export function defaultProperties(state) {
  const preferred = ['false', 'y', 'north', 'bottom', 'lower', 'single', '0']
  return Object.fromEntries(Object.entries(stateOptions(state)).map(([key, values]) => [key, preferred.find(value => values.includes(value)) ?? values[0]]))
}
export function matchesState(condition, properties) {
  if (!condition) return true
  return Object.entries(condition).every(([key, value]) => key === 'OR' ? value.some(item => matchesState(item, properties))
    : key === 'AND' ? value.every(item => matchesState(item, properties)) : String(value).split('|').includes(properties[key]))
}
export function stateModels(state, properties) {
  const first = value => Array.isArray(value) ? value[0] : value
  if (state.variants) {
    const entry = Object.entries(state.variants).find(([key]) => matchesState(Object.fromEntries(key.split(',').filter(Boolean).map(pair => pair.split('='))), properties))
    return entry ? [first(entry[1])] : []
  }
  return (state.multipart || []).filter(part => matchesState(part.when, properties)).map(part => first(part.apply))
}
export function rotateFaces(faces, variant) {
  const normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  const rotated = Array(6).fill(null)
  normals.forEach((normal, face) => {
    let [x, y, z] = normal
    for (let q = 0; q < ((variant.x || 0) % 360 + 360) % 360 / 90; q++) [y, z] = [z, -y]
    for (let q = 0; q < ((variant.y || 0) % 360 + 360) % 360 / 90; q++) [x, z] = [-z, x]
    rotated[normals.findIndex(normal => normal[0] === x && normal[1] === y && normal[2] === z)] = faces[face]
  })
  return rotated
}
export function parseRepository(value) {
  const url = new URL(value)
  const match = /^\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url.pathname)
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || !match || url.username || url.password || url.search || url.hash) throw new Error('Bitte die GitHub-Adresse des Repositories angeben, z. B. https://github.com/Autor/Mod. Den Zweig separat eintragen.')
  return `${match[1]}/${match[2]}`
}
const rawUrl = (repo, commit, path) => `https://raw.githubusercontent.com/${repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`
async function request(url, json = true) {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(25000) })
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) throw new Error('GitHub-Limit erreicht. Bitte später erneut versuchen; bereits gespeicherte Ressourcen bleiben verfügbar.')
    throw new Error(`Ressource nicht erreichbar (${response.status}): ${url}`)
  }
  const text = await response.text()
  if (text.length > 12_000_000) throw new Error('Die Ressource ist zu groß.')
  return json ? JSON.parse(text) : text
}
export function parseManifest(path, text) {
  if (path.endsWith('fabric.mod.json')) {
    const data = JSON.parse(text)
    return { ids: [data.id].filter(Boolean), dependencies: Object.keys(data.depends || {}).map(id => ({ id, required: true, version: String(data.depends[id]) })) }
  }
  // Mod metadata is read as data; Gradle scripts, loaders and Java code are never executed.
  const ids = [...text.matchAll(/^\s*modId\s*=\s*["']([^"']+)["']/gm)].map(match => match[1])
  const sections = text.split(/\[\[dependencies\.[^\]]+\]\]/).slice(1)
  const dependencies = sections.map(section => {
    const body = section.split(/\n\s*\[/)[0]
    const id = /modId\s*=\s*["']([^"']+)["']/.exec(body)?.[1]
    const required = !/mandatory\s*=\s*false|type\s*=\s*["']optional["']/.test(body)
    return { id, required, version: /versionRange\s*=\s*["']([^"']*)["']/.exec(body)?.[1] || '' }
  }).filter(item => item.id)
  return { ids: ids.filter(id => !dependencies.some(item => item.id === id)), dependencies }
}
export async function importRepository(url, ref = '', root = '') {
  const repo = parseRepository(url)
  const meta = await request(`https://api.github.com/repos/${repo}`)
  const branch = ref.trim() || meta.default_branch
  const commit = (await request(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`)).sha
  const tree = await request(`https://api.github.com/repos/${repo}/git/trees/${commit}?recursive=1`)
  if (tree.truncated) throw new Error('GitHub liefert diesen Ressourcenbaum unvollständig. Bitte ein kleineres Ressourcen-Repository verlinken.')
  const sourceFiles = tree.tree.filter(item => item.type === 'blob' && item.mode !== '120000')
  const files = sourceFiles.filter(item => !root || item.path.startsWith(root.replace(/\/$/, '') + '/'))
  const blocks = {}, models = {}, textures = {}
  for (const file of files) {
    const match = /(?:^|\/)assets\/([a-z0-9_.-]+)\/(blockstates|models|textures)\/(.+)\.(json|png|obj|mtl)$/.exec(file.path)
    if (!match) continue
    const meshText=['obj','mtl'].includes(match[4])
    if (meshText ? match[2]!=='models' : (match[2]==='textures')!==(match[4]==='png')) continue
    const id = resourceId(`${match[1]}:${match[3]}${meshText?'.'+match[4]:''}`)
    const target = match[2] === 'blockstates' ? blocks : match[2] === 'models' ? models : textures
    target[id] ??= rawUrl(repo, commit, file.path)
  }
  const manifests = files.filter(file => /(?:^|\/)(fabric\.mod\.json|(?:neo)?forge\.mods\.toml|mods\.toml)$/.test(file.path)).slice(0, 16)
  const metadata = await Promise.all(manifests.map(async file => parseManifest(file.path, await request(rawUrl(repo, commit, file.path), false))))
  const specifiedId = metadata.flatMap(data=>data.ids).find(id=>/^[a-z0-9_][a-z0-9_.-]*$/.test(id))
  const properties = sourceFiles.find(file=>file.path === 'gradle.properties')
  const propertyId = !specifiedId && properties && (await request(rawUrl(repo,commit,properties.path),false).catch(()=>''))?.match(/^mod_id\s*=\s*([a-z0-9_.-]+)\s*$/m)?.[1]
  const mod = specifiedId || propertyId || repo.split('/').at(-1).toLowerCase().replace(/[^a-z0-9_.-]/g,'_')
  let callables = [], ccError = null
  try { callables = await readCcCatalog(sourceFiles, path=>request(rawUrl(repo,commit,path),false),mod,commit) }
  catch (error) { ccError = error.message }
  if (![blocks,models,textures].some(values=>Object.keys(values).length) && !callables.length && !metadata.length) {
    throw new Error(ccError || 'Keine Mod-Ressourcen, Metadaten oder CC-Schnittstellen gefunden.')
  }
  return { callables, ccError, repo, ref: branch, commit, root, url: `https://github.com/${repo}`, license: meta.license?.name || 'Im Repository prüfen',
    ids: [...new Set(metadata.flatMap(data => data.ids))], dependencies: metadata.flatMap(data => data.dependencies), blocks, models, textures }
}

export function createMaterials(mods = [], cache = { get: async () => null, put: async () => {} }, packs = [], original = null, defaults = []) {
  const blocks = { ...vanilla.blocks }, models = { ...vanilla.models }, textures = { ...vanilla.textures }
  const owners = {}, stillImages = new Set()
  for (const mod of [...defaults,original,...mods,...packs].filter(Boolean)) {
    Object.assign(blocks, mod.blocks); Object.assign(models, mod.models); Object.assign(textures, mod.textures)
    if(mod===original)Object.assign(textures,vanilla.textures)
    else if(mod.animated)for(const [id,image] of Object.entries(mod.textures)){
      if(!mod.animated.has(id))stillImages.add(image)
    }
    for (const id of Object.keys(mod.blocks)) owners[id] = mod.owners?.[id]||mod.repo
  }
  const blobs=new Map(),alternates=new Map(),stillUrls=new Set()
  function urlOf(value){
    if(!value||typeof value==='string')return value||null
    if(!blobs.has(value)){
      const url=URL.createObjectURL(value)
      blobs.set(value,url)
      if(stillImages.has(value))stillUrls.add(url)
    }
    return blobs.get(value)
  }
  function texture(id){
    const value=textures[id]
    const local=original?.textures[id]
    if(local&&value!==local&&typeof value==='string')alternates.set(value,local)
    return urlOf(value)
  }
  function dispose(){
    for(const url of blobs.values())URL.revokeObjectURL(url)
    blobs.clear()
    alternates.clear()
    stillUrls.clear()
  }
  const memory = new Map()
  const load = async (value,json=true) => {
    if (typeof value !== 'string') return value
    if (!memory.has(value)) memory.set(value, (async () => {
      // A local URL is stable across JAR upgrades. Keep its JSON in memory
      // for this page only. GitHub URLs include a content revision.
      if(original?.prefix && value.startsWith(original.prefix))return request(value,json)
      const saved = await cache.get(value).catch(() => null)
      if (saved) return saved
      const result = await request(value,json)
      await cache.put(value, result).catch(() => {})
      return result
    })().catch(error => { memory.delete(value); throw error }))
    return memory.get(value)
  }
  const loadResource=async (value,local,json=true)=>{
    try{return await load(value,json)}
    catch(error){
      if(!local||value===local)throw error
      return load(local,json)
    }
  }
  const model = async (id, seen = new Set()) => {
    id = resourceId(id)
    if (seen.has(id) || seen.size > 32) throw new Error(`Zyklische Modell-Abhängigkeit: ${id}`)
    if (!models[id]) throw new Error(`Modell fehlt: ${id}. Das zugehörige Mod-Repository verlinken.`)
    const data = await loadResource(models[id],original?.models[id])
    const next = new Set(seen).add(id)
    // Tracks+ ships self-contained link meshes referring to an older
    // Create parent. Resolve their own elements when that parent is absent.
    const inherits = data.parent && !data.parent.startsWith('builtin/') && !data.parent.includes(':builtin/')
    const parent = inherits && (models[resourceId(data.parent)] || !data.elements?.length)
      ? await model(data.parent, next) : {}
    return { ...parent, ...data, textures: { ...parent.textures, ...data.textures } }
  }
  const state = async id => {
    if (!blocks[id]) throw new Error(`Block fehlt in der Bibliothek: ${id}`)
    return loadResource(blocks[id],original?.blocks[id])
  }
  // NeoForge's OBJ loader refers to a material library next to the mesh.
  // Read only entries in the resource index. Never follow external MTL URLs.
  async function meshText(id) {
    const value = await loadResource(models[id], original?.models[id], false)
    return typeof value === 'string' ? value : value?.text
  }
  async function meshData(data) {
    const id = resourceId(data.model).replace(':models/', ':')
    if (!id.endsWith('.obj')) return null
    const text = await meshText(id)
    const file = text?.match(/^mtllib[ \t]+([a-z0-9_.-]+\.mtl)\s*$/m)?.[1]
    if (!file || file.includes('..')) return null
    const library = await meshText(id.slice(0, id.lastIndexOf('/') + 1) + file)
    if (!library) return null
    const materials = new Map()
    let name
    for (const line of library.split('\n')) {
      const [op, value] = line.trim().split(/\s+/)
      if (op === 'newmtl') name = value
      if (op === 'map_Kd' && name && /^#?[a-z0-9_:./-]+$/.test(value) && !value.includes('..')) materials.set(name, value)
    }
    return {text, materials, flip: data.flip_v === true}
  }
  const resolve = async (value,vehicle) => {
    const {block,properties:requested}=vehicle||parseMaterial(value)
    const data = vehicle?.variant ? {} : await state(block)
    const properties = { ...defaultProperties(data), ...requested }
    const options = stateOptions(data)
    if(!vehicle)for (const [key, value] of Object.entries(properties)) if (!options[key]?.includes(value)) throw new Error(`Unbekannter Blockzustand: ${key}=${value}`)
    const variants = vehicle?.variant ? [vehicle.variant] : stateModels(data, properties)
    if (!variants.length) throw new Error('Dieser Blockzustand besitzt kein passendes Modell.')
    const resolved = await Promise.all(variants.map(variant => model(variant.model)))
    const missing = new Set()
    const faceTexture = (data, key) => {
      const seen = new Set()
      while (key?.startsWith('#')) {
        if (seen.has(key)) throw new Error('Zyklischer Texturverweis.')
        seen.add(key); key = data.textures?.[key.slice(1)]
      }
      if (!key) return null
      const id = resourceId(key)
      const url=texture(id)
      if (!url) missing.add(id)
      return url
    }
    const variantsFaces = resolved.map((data, index) => rotateFaces(['east', 'west', 'up', 'down', 'south', 'north'].map(face => {
        const key = data.elements?.flatMap(element => element.faces?.[face] ? [element.faces[face].texture] : [])[0]
          || (data.textures?.[face] && `#${face}`) || (data.textures?.all && '#all') || (data.textures?.side && '#side') || '#particle'
        return faceTexture(data, key)
    }), variants[index]))
    const faces = Array.from({ length: 6 }, (_, face) => variantsFaces.map(faces => faces[face]).find(Boolean) || null)
    const layers = vehicle ? [] : undefined
    let budget = 256
    async function append(data, variant, depth = 0) {
      if (--budget < 0 || depth > 16) throw new Error('Das zusammengesetzte Modell ist zu groß.')
      if (['neoforge:composite', 'forge:composite'].includes(data.loader)) {
        for (const item of Object.values(data.children || {})) {
          const child = typeof item === 'string' ? {parent: item} : item
          const parent = child.parent ? await model(child.parent) : {}
          await append({...parent, ...child, textures: {...data.textures, ...parent.textures, ...child.textures}}, variant, depth + 1)
        }
        return
      }
      const obj = ['neoforge:obj', 'forge:obj'].includes(data.loader) ? await meshData(data) : null
      layers.push({variant, obj, elements: data.loader ? [] : data.elements || [], url: key => faceTexture(data, key)})
    }
    if (vehicle) for (const [i, part] of resolved.entries()) await append(part, variants[i])
    return { block, properties, faces, layers, missing: [...missing], models: variants, multipart: variants.length > 1,
      warning: resolved.some(data => data.loader) ? 'Eigenen Modell-Loader kann der Browser nicht ausführen.' : !faces.some(Boolean) ? 'Dieser Zustand besitzt keine darstellbare Blocktextur (z. B. Entity- oder Spezialmodell).' : '' }
  }
  const animated=url=>!stillUrls.has(url)&&(!original?.prefix||!url.startsWith(original.prefix)||original.animated?.has(url))
  return { original,texture,animated,backup:url=>urlOf(alternates.get(url)),dispose,has:id=>Object.hasOwn(blocks,id),
    withDefaults:sources=>createMaterials(mods,cache,packs,original,sources),
    resolveBlock:(block,properties)=>resolve(null,{block,properties}),
    resolvePart:(block,rotation)=>resolve(null,{block,variant:{model:block,...rotation}}),
    ids: Object.keys(blocks).sort(), owner: id => owners[id] || 'Minecraft 1.21.1 · Faithful 64×', state, resolve }
}
