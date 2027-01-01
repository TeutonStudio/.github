import * as T from 'three'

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

// Each render owns its GPU textures. Only decoded images are shared across
// renders, so disposing a former selection cannot invalidate the new one.
export function imageLoader(library,live,load=cachedImages(library)){
  const pending=new Map()
  function prepare(url){
    if(!url)return null
    if(!pending.has(url))pending.set(url,Promise.resolve().then(()=>load(url)).catch(()=>null)
      .then(image=>{
        if(image||!live())return image
        const offline=library.backup?.(url)
        return offline&&offline!==url?prepare(offline):null
      }))
    return pending.get(url)
  }
  return prepare
}

export function blockTexture(image,animated){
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
