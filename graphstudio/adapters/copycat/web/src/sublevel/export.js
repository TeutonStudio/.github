import lua from 'luaparse'
import {moduleItems,sub} from './catalog.js'

// The binary tag type matters even when JavaScript represents both values as numbers.
const tag=Symbol('nbt')
const typed=(type,v)=>({[tag]:type,v})
const decimal=v=>typed(6,v)
const intArray=v=>typed(11,v)
const kind=v=>v?.[tag]??(Array.isArray(v)?9:typeof v==='string'?8:typeof v==='number'?3:typeof v==='boolean'?1:10)
export function encodeNbt(root){
  const bytes=[]
  const int=x=>bytes.push(x>>>24,x>>>16&255,x>>>8&255,x&255)
  // Java's DataOutput.writeUTF encodes UTF-16 code units, including surrogate pairs.
  function utf(s){
    const offset=bytes.length
    bytes.push(0,0)
    for(let i=0;i<s.length;i++){
      const n=s.charCodeAt(i)
      if(n&&n<128)bytes.push(n)
      else if(n<2048)bytes.push(192|n>>6,128|n&63)
      else bytes.push(224|n>>12,128|n>>6&63,128|n&63)
    }
    const size=bytes.length-offset-2
    if(size>65535)throw Error('NBT-Text zu lang')
    bytes[offset]=size>>8;bytes[offset+1]=size&255
  }
  function payload(value){
    const t=kind(value),v=value?.[tag]?value.v:value
    if(t===10){
      for(const [key,child] of Object.entries(v))if(child!=null){
        bytes.push(kind(child));utf(key);payload(child)
      }
      bytes.push(0)
    }else if(t===9){
      const type=v.length?kind(v[0]):0
      bytes.push(type);int(v.length)
      for(const child of v){if(kind(child)!==type)throw Error('Uneinheitliche Liste');payload(child)}
    }else if(t===8)utf(v)
    else if(t===3)int(v)
    else if(t===1)bytes.push(+v)
    else if(t===11){int(v.length);v.forEach(int)}
    else if(t===6){
      const buf=new ArrayBuffer(8)
      new DataView(buf).setFloat64(0,v);bytes.push(...new Uint8Array(buf))
    }
  }
  bytes.push(10,0,0);payload(root)
  return Uint8Array.from(bytes)
}
const xyz=([x,y,z])=>({x,y,z})
function check(r){
  if(r.errors.length)throw Error(r.errors[0])
  if(!r.cells.length)throw Error('Die Konstruktion ist leer.')
}
function paletteEntry(cell){
  return {Name:cell.block,...(Object.keys(cell.state).length?{Properties:cell.state}:{})}
}
function blockTag(cell,min,survival){
  if(!cell.data.id)return
  const tag={...cell.data}
  // Pay for removable parts at the desk, independent of the cannon’s NBT handling.
  if(survival){
    delete tag.HeldTrackItem
    if(tag.Modules)tag.Modules=[]
  }
  if(tag.Controller)tag.Controller=intArray(sub(tag.Controller,min))
  for(const key of Object.keys(tag)){
    if(/(Multiplier|Offset)$/.test(key))tag[key]=decimal(tag[key])
    if(['IsController','Covered','VisualSuspensionHidden'].includes(key))tag[key]=!!tag[key]
  }
  return tag
}
export function blueprint(project,r,format,survival=false){
  check(r)
  const min=[0,1,2].map(i=>Math.min(...r.cells.map(c=>c.at[i])))
  const size=min.map((x,i)=>Math.max(...r.cells.map(c=>c.at[i]))+1-x)
  const palette=[],ids=new Map(),blockEntities=[]
  const blocks=r.cells.map(cell=>{
    const pos=sub(cell.at,min),state=paletteEntry(cell),key=JSON.stringify(state)
    if(!ids.has(key))ids.set(key,palette.push(state)-1)
    const index=ids.get(key),nbt=blockTag(cell,min,survival)
    if(format==='create')return {pos,state:index,...(nbt?{nbt}:{})}
    return {local_pos:xyz(pos),palette_id:index,...(nbt?{block_entity_data_id:blockEntities.push(nbt)-1}:{})}
  })
  if(format==='create')return {DataVersion:3955,size,palette,blocks,entities:[]}
  if(format!=='sable')throw Error('Unbekannter Bauplan')
  const [x,y,z]=size
  const center=xyz(size.map(a=>decimal(a/2)))
  const origin=xyz([0,0,0].map(decimal))
  const bounds={minX:decimal(-x/2),maxX:decimal(x/2),minY:decimal(-y/2),maxY:decimal(y/2),minZ:decimal(-z/2),maxZ:decimal(z/2)}
  const uuid=crypto.getRandomValues(new Int32Array(4))
  return {version:1,origin,canonical_bound:bounds,root_bounds:bounds,global_extra_data:{},sub_levels:[{
    id:0,name:project.name,source_uuid:intArray(uuid),
    relative_pose:{position:origin,rotation_point:center,orientation:{...origin,w:decimal(1)}},
    local_bounds:{min_x:0,min_y:0,min_z:0,max_x:x-1,max_y:y-1,max_z:z-1},
    blocks_origin:xyz([0,0,0]),block_palette:palette,blocks,block_entities:blockEntities,entities:[],extra_data:{}
  }]}
}
export async function compressedBlueprint(project,r,format,survival=false){
  const stream=new Blob([encodeNbt(blueprint(project,r,format,survival))]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).blob()
}
export function controlFile(project,r,compile){
  check(r)
  if(r.controls.length)throw Error(r.controls.join(' · '))
  const blocks=r.cells.map(c=>({id:c.path,at:c.at,block:c.block,state:c.state,
    modules:(c.data.Modules||[]).map(m=>({item:moduleItems[m.Type],socket:m.Socket,type:m.Type})),
    track:c.data.HeldTrackItem?.id,computer:c.computer||undefined}))
  const desks=blocks.filter(b=>b.block==='aeroworks:control_desk')
  if(!desks.length)throw Error('Zur Inbetriebnahme wird ein Steuerungspult benötigt.')
  const mounted=new Set()
  for(const mount of r.mounts)for(const id of mount.parts){
    if(mounted.has(id))throw Error('Zwei Lager beanspruchen dasselbe Bauteil: '+id)
    mounted.add(id)
  }
  const programs={}
  for(const c of r.cells.filter(c=>c.computer&&c.program)){
    const source=compile(c.program)
    if(!source?.trim())throw Error(c.path+' · Leeres Programm')
    lua.parse(source,{luaVersion:'5.2'})
    programs[c.path]=source
  }
  if(blocks.length>512)throw Error('Steuerungsdatei unterstützt bis zu 512 Blöcke')
  const names=new Set(),targets=new Set()
  for(const link of r.links){
    const key=link.from+'/'+link.name
    if(!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(link.name)||names.has(key))throw Error('Gerätename fehlt oder ist doppelt')
    if(!blocks.some(b=>b.id===link.from&&b.computer))throw Error('Gerätekopplung braucht einen Pultcomputer')
    if(!blocks.some(b=>b.id===link.to&&b.block==='teutonlib:peripheral_link')||targets.has(link.to))throw Error('Jede Gerätekopplung braucht einen eigenen Peripheral Link')
    targets.add(link.to)
    names.add(key)
  }
  const anchor=desks.find(d=>d.computer)||desks[0]
  const file={format:'graphstudio.vehicle',schema:1,name:project.name,anchor:anchor.id,blocks,mounts:r.mounts,links:r.links,programs}
  if(new TextEncoder().encode(JSON.stringify(file)).length>24576)throw Error('Steuerungsdatei größer als 24 KiB')
  return file
}
