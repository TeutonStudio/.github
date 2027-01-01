import sources from './data/preview-sources.json' with {type:'json'}
import registry from './sublevel/registry.json' with {type:'json'}
import {readPreviewRanges} from './resource-packs.js'

// These blocks have a matching state and block model in the source tree.
// The desk models inherit their geometry and textures from Aeroworks.
const repositories={
  cc_aeroworks:'TeutonStudio/CC-Aeroworks/dae88933ab0df14ef9f49ea79a29e447692c53d3',
  teutonlib:'TeutonStudio/TeutonLib/1d9ab66f1c5c86822911af4064454f5af1c2edeb',
  cavwb:'mumu17-git/CreateAeronauticsVariableWeightBlock/3ad778ddd6b1b62c5880dada08d8c9c8fd82a1eb'
}
function repositoryPack(ns){
  const repo=repositories[ns],prefix='https://raw.githubusercontent.com/'+repo+'/src/main/resources/assets/'+ns+'/'
  const blocks={},models={},textures={}
  for(const block of Object.keys(registry)){
    if(!block.startsWith(ns+':'))continue
    const name=block.split(':')[1],model=ns+':block/'+name
    blocks[block]=prefix+'blockstates/'+name+'.json'
    models[model]=prefix+'models/block/'+name+'.json'
    if(ns==='cavwb')textures[model]=prefix+'textures/block/'+name+'.png'
  }
  return {repo:repo.slice(0,repo.lastIndexOf('/')),blocks,models,textures}
}

// Only known preview blocks can trigger a request. Missing add-on models may
// also inherit parts or reference sprites in a different namespace.
export function previewSources(blocks,library){
  const needed=new Set()
  for(const id of blocks){
    const block=id.split('[')[0]
    if(!Object.hasOwn(registry,block))continue
    const ns=block.split(':')[0]
    if(!library.has(block))needed.add(ns)
    if(ns==='tracks'&&!library.has('offroad:rockcutting_wheel'))needed.add('offroad')
    if(ns==='cc_aeroworks'&&!library.has('aeroworks:control_desk'))needed.add('aeroworks')
    if(!['create','create_new_age','cavwb'].includes(ns)&&!library.has('create:shaft'))needed.add('create')
  }
  return [...needed].sort()
}

async function archivePack(ns,cache){
  const {url,ranges}=sources[ns]
  const key='graphstudio.preview.v1/'+ns+'/'+ranges.map(r=>r[2]).join(',')
  const saved=await cache.get(key).catch(()=>null)
  if(saved)return saved
  const parts=await Promise.all(ranges.map(async ([start,end,integrity])=>{
    // Allow extra transfer time for the larger embedded Aeronautics JAR.
    const timeout=25000+Math.ceil((end-start+1)/300)
    const response=await fetch(url,{
      headers:{Range:`bytes=${start}-${end}`},integrity,credentials:'omit',
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)
    })
    if(response.status!==206)throw Error('Mod-Ressourcen nicht erreichbar: '+ns)
    return new Uint8Array(await response.arrayBuffer())
  }))
  const pack=readPreviewRanges(parts,ns,decodeURIComponent(url.split('/').pop()))
  // Persist filtered resources only. A full JAR never goes into IndexedDB.
  cache.put(key,pack).catch(()=>{})
  return pack
}

const pending=new Map()
export function previewPack(ns,cache){
  if(Object.hasOwn(repositories,ns))return Promise.resolve(repositoryPack(ns))
  if(!Object.hasOwn(sources,ns))return Promise.resolve(null)
  if(!pending.has(ns)){
    pending.set(ns,archivePack(ns,cache).catch(()=>{
      pending.delete(ns)
      return null
    }))
  }
  return pending.get(ns)
}
