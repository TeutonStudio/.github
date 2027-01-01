import {Unzip,UnzipInflate,unzipSync} from 'three/addons/libs/fflate.module.js'

// Resource packs and mod archives are data. Only PNGs and declarative block
// models enter the resource store, never classes, scripts or arbitrary paths.
const asset=/(?:^|\/)assets\/([a-z0-9_.-]+)\/(textures|blockstates|models)\/([a-z0-9_.\/-]+)\.(png|json|obj|mtl)$/
const supported=(type,ext)=>type==='textures'?ext==='png':ext==='json'||type==='models'&&['obj','mtl'].includes(ext)
const decoder=new TextDecoder()
export const packKey='graphstudio.local-packs.v1'
export const maxPackSize=128*1024*1024
function resource(name,namespace){
  if(name.includes('..')||namespace&&!name.startsWith('assets/'+namespace+'/'))return false
  const match=asset.exec(name)
  return match&&supported(match[2],match[4])&&
    !(match[2]==='models'&&match[3].startsWith('item/'))&&
    !(match[2]==='textures'&&/^(gui|item|font|particle)\//.test(match[3]))
}
function addResource({blocks,models,textures},name,file){
  const [,ns,type,path,ext]=asset.exec(name)
  const id=ns+':'+path
  if(type==='textures'){
    if(file.length<24)return
    const view=new DataView(file.buffer,file.byteOffset,file.byteLength)
    if(view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||
       view.getUint32(16)*view.getUint32(20)>16777216)return
    textures[id]=new Blob([file],{type:'image/png'})
  }else if(ext==='obj'||ext==='mtl'){
    models[id+'.'+ext]={text:decoder.decode(file)}
  }else{
    const model=JSON.parse(decoder.decode(file))
    if(!model||typeof model!=='object'||Array.isArray(model))return
    if(type==='blockstates')blocks[id]=model
    else models[id]=model
  }
}
export function readPack(bytes,repo,namespace){
  const blocks={},models={},textures={},pack={repo,blocks,models,textures,animated:new Set()}
  let total=0,count=0
  function read(data,nested=false){
    if(data.length<22||data.length>maxPackSize)throw Error('Ungültiges oder zu großes Ressourcenpaket')
    const files=unzipSync(data,{filter:({name,size,originalSize,compression})=>{
      const jar=!namespace&&!nested&&/^META-INF\/jarjar\/[\w.+-]+\.jar$/.test(name)
      markAnimation(pack,name,namespace)
      if(!jar&&!resource(name,namespace))return false
      total+=originalSize
      if(++count>30000||total>maxPackSize||originalSize>(jar?64:16)*1024*1024||
        !Number.isSafeInteger(originalSize)||originalSize<0||compression===0&&size!==originalSize)
        throw Error('Ressourcenpaket zu groß oder ungültig')
      return true
    }})
    for(const [name,file] of Object.entries(files)){
      if(name.endsWith('.jar')){read(file,true);continue}
      addResource(pack,name,file)
    }
  }
  read(bytes)
  if(![blocks,models,textures].some(items=>Object.keys(items).length))throw Error('Keine Blockressourcen in '+repo+' gefunden.')
  return pack
}

function markAnimation(pack,name,namespace){
  if(!name.endsWith('.png.mcmeta'))return
  const png=name.slice(0,-7)
  if(!resource(png,namespace))return
  const [,ns,,path]=asset.exec(png)
  pack.animated.add(ns+':'+path)
}

// Only for integrity-checked byte ranges from the fixed release index. Each
// starts and ends on a ZIP entry boundary, without the central directory.
export function readPreviewRanges(ranges,namespace,repo){
  let pack={repo,blocks:{},models:{},textures:{},animated:new Set()}
  for(const bytes of ranges){
    const stream=new Unzip(file=>{
      const {name}=file
      const nested=name.startsWith('META-INF/jarjar/')&&name.endsWith('.jar')
      markAnimation(pack,name,namespace)
      if(!nested&&!resource(name,namespace))return
      const chunks=[]
      let size=0
      file.ondata=(error,chunk,final)=>{
        if(error)throw error
        size+=chunk.length
        if(size>(nested?64:16)*1024*1024)throw Error('Mod-Ressource zu groß')
        chunks.push(chunk)
        if(!final)return
        const data=new Uint8Array(size)
        let offset=0
        for(const part of chunks){data.set(part,offset);offset+=part.length}
        if(nested)pack=readPack(data,repo,namespace)
        else addResource(pack,name,data)
      }
      file.start()
    })
    stream.register(UnzipInflate)
    // Bound the number of entries processed recursively in one push.
    for(let i=0;i<bytes.length;i+=65536)stream.push(bytes.subarray(i,i+65536),i+65536>=bytes.length)
  }
  if(!Object.keys(pack.blocks).length)throw Error('Keine Blockzustände für '+namespace)
  return pack
}

// The local launcher lists paths, not file contents. Block states, parent
// models and images are fetched on demand from the owning archive.
export function indexMods(groups,prefix){
  const blocks={},models={},textures={},owners={},sources=[],animated=new Set()
  const tables={blockstates:blocks,models,textures}
  for(const [repo,paths] of Object.entries(groups)){
    const source={repo,blockstates:0,models:0,textures:0}
    for(const path of paths){
      if(path.endsWith('.png.mcmeta')){
        animated.add(prefix+path.slice(0,-7))
        continue
      }
      const match=asset.exec(path)
      if(!match||match.index!==0||!path.startsWith('assets/')||path.includes('..'))continue
      const [,ns,type,name,ext]=match
      if(!supported(type,ext))continue
      const id=ns+':'+name+(['obj','mtl'].includes(ext)?'.'+ext:'')
      tables[type][id]=prefix+path
      source[type]++
      if(type==='blockstates')owners[id]=repo
    }
    sources.push(source)
  }
  return sources.length?{repo:'Lokale Mod-JARs',prefix,blocks,models,textures,owners,sources,animated}:null
}

let installed
export function installedMods(){
  const prefix=new URL('mod-resources/',document.baseURI).href
  return installed??=fetch(prefix+'index.json',{cache:'no-store'})
    .then(async response=>response.ok?indexMods(await response.json(),prefix):null)
    .catch(()=>null)
}
