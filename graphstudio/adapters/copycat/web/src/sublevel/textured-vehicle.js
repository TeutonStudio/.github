import * as T from 'three'
import {vehicleMaterial} from './vehicle-materials.js'
import {trackNeighbors} from './track-models.js'
import {bakeLayers} from './model-geometry.js'

const images=new WeakMap()
function cachedImages(library){
  if(!images.has(library))images.set(library,new Map())
  const cache=images.get(library)
  return url=>{
    if(!cache.has(url)){
      if(cache.size>=128)cache.delete(cache.keys().next().value)
      cache.set(url,new T.ImageLoader().loadAsync(url).catch(()=>{cache.delete(url);return null}))
    }
    return cache.get(url)
  }
}

function texture(image,animated){
  const map=new T.Texture(image)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.NearestFilter
  map.minFilter=T.NearestMipmapNearestFilter
  // Minecraft animated sprites are stacked vertically. Show their first frame.
  map.repeat.y=animated?Math.min(1,image.width/image.height):1
  map.offset.y=1-map.repeat.y
  map.needsUpdate=true
  return map
}

// BoxGeometry uses +X,-X,+Y,-Y,+Z,-Z, CylinderGeometry uses the wall and two caps.
function surfaces(mesh,plan){
  const {shaft}=mesh.userData
  if(shaft&&plan.shaft&&plan.end)return [plan.shaft,plan.shaft,plan.end,plan.end,plan.shaft,plan.shaft]
  const indices=mesh.geometry.type==='CylinderGeometry'?[0,2,3]:[0,1,2,3,4,5]
  return indices.map(i=>{
    const normal=new T.Vector3().setComponent(i>>1,i%2?-1:1).applyQuaternion(mesh.quaternion).toArray()
    const magnitudes=normal.map(Math.abs)
    const axis=magnitudes.indexOf(Math.max(...magnitudes))
    return plan.faces[2*axis+(normal[axis]<0?1:0)]
  })
}

export async function textureVehicle(entries,{library,live,render,warn,dispose,loadImage=cachedImages(library)}){
  const groups=new Map(),maps=new Map(),pending=new Map(),materials=new Map(),missing=new Set()
  const neighbor=trackNeighbors(entries)
  for(const entry of entries){
    const {block,state,data}=entry.cell
    const key=block+JSON.stringify(state)+(block==='tracks:track_mount'?
      JSON.stringify([data?.HeldTrackItem?.id,data?.HeightOffset,data?.LongitudinalOffset,data?.LateralOffset,neighbor(entry.cell)]):'')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(entry)
  }
  if(!live())return
  const prepare=url=>{
    if(!url)return null
    if(!pending.has(url))pending.set(url,Promise.resolve().then(()=>loadImage(url)).catch(()=>null)
      .then(image=>{
        if(image||!live())return image
        const offline=library.backup?.(url)
        return offline&&offline!==url?prepare(offline):null
      }))
    return pending.get(url)
  }
  function material(url,img,{selected,conflict}){
    if(!maps.has(url))maps.set(url,texture(img,library.animated(url)))
    const map=maps.get(url),id=[map.id,selected,conflict].join('/')
    if(!materials.has(id))materials.set(id,new T.MeshLambertMaterial({
      map,alphaTest:.1,color:conflict?0xff7777:0xffffff,
      emissive:selected?0x18594e:0,side:T.DoubleSide
    }))
    return materials.get(id)
  }
  let scheduled=false
  const redraw=()=>{
    if(scheduled)return
    scheduled=true
    queueMicrotask(()=>{scheduled=false;if(live())render()})
  }
  async function paint(group){
    const {cell}=group[0]
    const plan=await vehicleMaterial(cell,library,neighbor(cell))
    if(!live())return
    if(plan.incomplete)missing.add(cell.block)
    const baked=bakeLayers(plan.layers,()=>missing.add(cell.block))
    if(baked.length){
      const loaded=await Promise.all(baked.map(batch=>prepare(batch.url)))
      if(live()&&loaded.every(Boolean)){
        for(const entry of group){
          for(const child of [...entry.part.children]){
            if(child===entry.picker)continue
            entry.part.remove(child)
            dispose(child)
          }
          baked.forEach(({geometry,url},i)=>{
            entry.part.add(new T.Mesh(geometry,material(url,loaded[i],entry)))
          })
        }
        redraw()
        return
      }
      for(const batch of baked)batch.geometry.dispose()
      if(!live())return
      missing.add(cell.block)
    }

    // Some Create blocks are drawn by a special renderer in the game. Keep
    // their selectable proxy shapes and skin them with the resolved faces.
    if(plan.missing||plan.layers.length)missing.add(cell.block)
    const parts=group.flatMap(entry=>entry.part.children.filter(mesh=>mesh.isMesh&&mesh!==entry.picker)
      .map(mesh=>({mesh,entry,urls:surfaces(mesh,plan)})))
    const urls=new Set(parts.flatMap(p=>p.urls))
    const loaded=new Map(await Promise.all([...urls].map(async url=>[url,await prepare(url)])))
    if(!live())return
    if([...loaded.values()].some(img=>!img))missing.add(cell.block)
    for(const {mesh,entry,urls} of parts){
      if(!urls.some(url=>loaded.get(url)))continue
      const plain=mesh.material
      mesh.material=urls.map(url=>loaded.get(url)?material(url,loaded.get(url),entry):plain)
      if(!mesh.material.includes(plain))plain.dispose()
    }
    redraw()
  }
  await Promise.all([...groups.values()].map(group=>paint(group).catch(()=>missing.add(group[0].cell.block))))
  if(live()&&missing.size)warn('Fehlende Modelle oder Texturen für '+[...missing].sort().join(', '))
}
