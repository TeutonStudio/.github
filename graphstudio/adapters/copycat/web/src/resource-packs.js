import {unzipSync} from 'three/addons/libs/fflate.module.js'

// Resource packs and mod archives are data. Only PNGs and declarative block
// models enter the resource store, never classes, scripts or arbitrary paths.
const asset=/(?:^|\/)assets\/([a-z0-9_.-]+)\/(textures|blockstates|models)\/([a-z0-9_.\/-]+)\.(png|json|obj|mtl)$/
const supported=(type,ext)=>type==='textures'?ext==='png':ext==='json'||type==='models'&&['obj','mtl'].includes(ext)
const decoder=new TextDecoder()
export const packKey='graphstudio.local-packs.v1'
export const maxPackSize=128*1024*1024
export function readPack(bytes,repo){
  const blocks={},models={},textures={},pack={repo,blocks,models,textures}
  let total=0,count=0
  function read(data,nested=false){
    if(data.length<22||data.length>maxPackSize)throw Error('Ungültiges oder zu großes Ressourcenpaket')
    const files=unzipSync(data,{filter:({name,size,originalSize,compression})=>{
      const match=asset.exec(name)
      const jar=!nested&&/^META-INF\/jarjar\/[\w.+-]+\.jar$/.test(name)
      if(!jar&&(!match||name.includes('..')||
        !supported(match[2],match[4])||
        match[2]==='models'&&match[3].startsWith('item/')||
        match[2]==='textures'&&/^(gui|item|font|particle)\//.test(match[3])))return false
      total+=originalSize
      if(++count>30000||total>maxPackSize||originalSize>(jar?64:16)*1024*1024||
        !Number.isSafeInteger(originalSize)||originalSize<0||compression===0&&size!==originalSize)
        throw Error('Ressourcenpaket zu groß oder ungültig')
      return true
    }})
    for(const [name,file] of Object.entries(files)){
      if(name.endsWith('.jar')){read(file,true);continue}
      const [,ns,type,path,ext]=asset.exec(name)
      const id=ns+':'+path
      if(type==='textures'){
        if(file.length<24)continue
        const view=new DataView(file.buffer,file.byteOffset,file.byteLength)
        if(view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||
           view.getUint32(16)*view.getUint32(20)>16777216)continue
        textures[id]=new Blob([file],{type:'image/png'})
      }else if(ext==='obj'||ext==='mtl'){
        models[id+'.'+ext]={text:decoder.decode(file)}
      }else{
        const model=JSON.parse(decoder.decode(file))
        if(!model||typeof model!=='object'||Array.isArray(model))continue
        if(type==='blockstates')blocks[id]=model
        else models[id]=model
      }
    }
  }
  read(bytes)
  if(![blocks,models,textures].some(items=>Object.keys(items).length))throw Error('Keine Blockressourcen in '+repo+' gefunden.')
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
