import {catalog} from './catalog.js'
import {trackLayers} from './track-models.js'

const horizontal={north:0,east:90,south:180,west:270}
const directions=['north','east','south','west','up','down']

// Until a Copycat is skinned in game the mod uses its own copycat_base
// resource. Its ordinary blockstate deliberately refers to air.
function copycatRotations(type,s){
  const y=horizontal[s.facing]||0
  const side=face=>face==='up'?{x:180}:face==='down'?{}:{x:-90,y:horizontal[face]}
  if(type==='panel')return [side(s.facing)]
  if(type==='board'){
    const active=directions.filter(d=>s[d]==='true')
    return active.length?active.map(side):[{}]
  }
  if(type==='slab'||type==='beam'){
    const rotation=s.axis==='x'?{roll:90}:s.axis==='z'?{x:90}:{}
    if(s.type==='double')return [rotation,{...rotation,roll:(rotation.roll||0)+180}]
    return [s.type==='top'?{...rotation,roll:(rotation.roll||0)+180}:rotation]
  }
  return [{y:y+(type==='stairs'?90:0),roll:s.half==='top'?180:0}]
}

// These parts are normally positioned by the mod's block entity renderer.
// Use the original separate models at rest, relative to their static base.
async function renderParts(cell,state,base,library,neighbor){
  const {block}=cell
  const copycat=/^(create|create_connected):copycat_(.+)$/.exec(block)
  if(copycat&&base?.model==='minecraft:block/air'){
    const [,ns,type]=copycat
    const models=await Promise.all(copycatRotations(type,state).map(rotation=>
      library.resolvePart(ns+':block/copycat_base/'+type,rotation)))
    return models.flatMap(model=>model.layers)
  }
  if(block==='create:fluid_pipe'&&(!base||base.model.startsWith('create:block/fluid_pipe/'))){
    const paths=directions.filter(d=>state[d]==='true').map(d=>'connection/'+d)
    if(!base)paths.push('casing')
    const models=await Promise.all(paths.map(path=>library.resolvePart('create:block/fluid_pipe/'+path)))
    return models.flatMap(model=>model.layers)
  }
  if(!base)return []
  if(block==='tracks:track_mount')return trackLayers(cell,state,library,neighbor)
  if(block==='create:factory_gauge'&&base.model==='create:block/factory_gauge/block'){
    const panel=await library.resolvePart('create:block/factory_gauge/panel_with_bulb',{x:base.x,y:base.y})
    return panel.layers
  }
  if(block==='offroad:rockcutting_wheel'&&base.model.startsWith('offroad:block/rockcutting_wheel/block_')){
    const wheel=await library.resolvePart('offroad:block/rockcutting_wheel/wheel',{x:base.x,y:base.y})
    const vertical=base.model.endsWith('_vertical')
    return wheel.layers.map(layer=>({...layer,transform(p){
      p.y+=.5
      if(vertical)p.set(-p.y,p.x,p.z)
      p.z+=.625
    }}))
  }
  if(block==='create:belt'&&/^create:block\/belt(_casing)?\//.test(base.model)){
    const {slope,facing}=state
    const vertical=slope==='vertical',sideways=slope==='sideways'
    const diagonal=slope==='upward'||slope==='downward'
    const swap=slope==='downward'||vertical&&['south','east'].includes(facing)
    const yaw={south:0,east:90,north:180,west:270}[facing]
    const rotation={x:vertical||sideways?-90:0,y:-yaw-(slope==='upward'?180:sideways?270:0),roll:sideways?90:0}
    const part=state.part==='start'||state.part==='end'?state.part:'middle'
    const key=swap?{start:'end',end:'start',middle:'middle'}[part]:part
    const pieces=diagonal?['diagonal_'+key]:[key,key+'_bottom']
    const models=await Promise.all(pieces.map(id=>library.resolvePart('create:block/belt/'+id,rotation)))
    return models.flatMap(model=>model.layers)
  }
  return []
}

// The block's model owns the face assignments, including references into
// another mod. A PNG-only source may still supply a matching block sprite.
export async function vehicleMaterial(cell,library,neighbor){
  const {block}=cell
  const defaults=Object.fromEntries(Object.entries(catalog[block]?.fields||{}).map(([k,v])=>[k,v[0]]))
  const properties={...defaults,...cell.state}
  let resolved
  if(library.has(block)){
    try{resolved=await library.resolveBlock(block,properties)}
    catch{/* A partial repository can still provide the block's own image. */}
  }
  const layers=resolved?.layers||[]
  let incomplete=false
  if(resolved||block==='create:fluid_pipe'&&library.has(block)){
    try{
      const parts=await renderParts(cell,resolved?.properties||properties,resolved?.models[0],library,neighbor)
      if(parts.some(p=>!p.obj&&!p.elements.length))incomplete=true
      layers.push(...parts)
    }catch{incomplete=true}
  }
  const direct=library.texture(block.replace(':',':block/'))
  const faces=Array.from({length:6},(_,i)=>resolved?.faces[i]||direct)
  const shaft=block==='create:shaft'?library.texture('create:block/axis'):null
  const end=shaft&&library.texture('create:block/axis_top')
  if(!resolved&&shaft&&end){
    const axis='xyz'.indexOf(properties.axis)
    for(let i=0;i<6;i++)faces[i]=(i>>1)===axis?end:shaft
  }
  return {faces,layers,incomplete,missing:!layers.some(layer=>layer.obj||layer.elements.length)&&faces.some(url=>!url),shaft,end}
}
