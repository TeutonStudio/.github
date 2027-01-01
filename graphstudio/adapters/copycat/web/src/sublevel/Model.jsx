import * as T from 'three'
import {catalog,sides} from './catalog.js'
import {shaftGeometry} from './model-geometry.js'
import {textureVehicle} from './textured-vehicle.js'

const up=new T.Vector3(0,1,0)
const vector=a=>new T.Vector3(...a)
const colors={pult:0x50acaa,shaft:0x859eae,gear:0xb4804c,bearing:0xe49947,out:0xb26097,in:0xaac1bc,solid:0x7894a0,sensor:0x65c4bd}
function buildPart(cell,selected,conflict){
  const part=new T.Group(), {block,state:s,data}=cell
  const kind=catalog[block].kind
  const direction=vector(sides[s.facing]||sides.south)
  const axial=vector(sides[({x:'east',y:'up',z:'south'})[s.axis]]||sides[s.facing]||sides.up)
  const steel=0x7892a2,iron=0x354753,brass=0xc99050,edge=0x16232e
  const color=colors[kind]||steel
  function shape(geo,tint,pos,normal){
    const material=new T.MeshStandardMaterial({color:conflict?0xeb6559:tint,roughness:.7,emissive:selected?0x18594e:0})
    const mesh=new T.Mesh(geo,material)
    if(pos)mesh.position.set(...pos)
    if(normal)mesh.quaternion.setFromUnitVectors(up,normal)
    const outline=new T.LineSegments(new T.EdgesGeometry(geo,35),new T.LineBasicMaterial({color:selected?0xa9ffdf:edge}))
    mesh.add(outline);part.add(mesh)
    return mesh
  }
  const box=(x,y,z,tint,pos,normal)=>shape(new T.BoxGeometry(x,y,z),tint,pos,normal)
  const wheel=(r,h,tint,dir=axial,pos)=>shape(new T.CylinderGeometry(r,r,h,16),tint,pos,dir)
  const shaft=(dir=axial)=>{
    const mesh=shape(shaftGeometry(),steel,null,dir)
    mesh.userData.shaft=true
  }
  if(kind==='wheel'){
    wheel(.47,.65,iron);wheel(.34,.75,steel);wheel(.16,.88,brass)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=box(.2,.15,.68,brass)
      b.position.set(.443*Math.sin(a),.443*Math.cos(a),0)
      b.rotation.z=-a
    }
  }else if(kind==='track'){
    wheel(.45,.82,iron);wheel(.34,.88,steel);wheel(.19,.94,s.suspension_model==='true'?iron:brass)
    for(const y of [-.445,.445])box(.86,.09,.98,iron,[0,y,0],up)
  }else if(kind==='pult'){
    box(.96,.67,.85,0x276d70,[0,-.12,0])
    box(.99,.16,.96,0xa0ceca,[0,.28,0])
    if(cell.computer)box(.56,.28,.88,iron,[0,0,0])
    if(data.Modules?.length)box(.42,.14,.4,brass,[0,.43,0])
  }else if(block==='minecraft:oak_log'){
    box(1,1,1,0x815630)
  }else if(block==='create:shaft'){
    shaft()
  }else if(block.includes('cogwheel')){
    shaft();wheel(block.includes('large')?.89:.48,.34,brass)
  }else if(block==='create:purple_seat'){
    box(.93,.45,.93,0x965ba9,[0,-.25,0])
  }else if(kind==='belt'){
    box(.48,.98,.61,iron);shaft(vector(sides.east))
  }else{
    box(.94,.94,.94,block==='minecraft:barrel'?brass:color)
    if(kind==='gear')for(const [a,d] of Object.entries({x:'east',y:'up',z:'south'})){
      if(a!==s.axis)shaft(vector(sides[d]))
    }
    else if(kind!=='solid')shaft(s.axis?axial:direction)
  }
  const picker=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({visible:false}))
  picker.userData.cell=cell;part.add(picker)
  part.position.set(...cell.at)
  return {part,picker}
}

// Share the main viewer's camera, controls, scene and resource lifecycle.
export function addVehicle(group,bounds,{cells,highlighted,collisions,endpoint},options){
  const selected=new Set(highlighted)
  const pickers=[],entries=[]
  for(const cell of cells){
    const {part,picker}=buildPart(cell,selected.has(cell),collisions.has(cell.path))
    group.add(part);pickers.push(picker);bounds.expandByPoint(part.position)
    entries.push({cell,part,picker,selected:selected.has(cell),conflict:collisions.has(cell.path)})
  }
  if(options&&entries.length)textureVehicle(entries,options)
  if(!bounds.isEmpty())bounds.expandByScalar(.5)
  if(endpoint&&cells.includes(endpoint.cell)){
    const normal=vector(sides[endpoint.side])
    const face=new T.Mesh(new T.PlaneGeometry(.91,.91),new T.MeshBasicMaterial({
      color:0xffc95b,transparent:true,opacity:.46,side:T.DoubleSide,depthWrite:false,depthTest:false
    }))
    face.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
    face.position.copy(vector(endpoint.cell.at)).addScaledVector(normal,.505)
    face.renderOrder=1
    const border=new T.LineSegments(new T.EdgesGeometry(face.geometry),new T.LineBasicMaterial({
      color:0xffd66b,transparent:true,depthTest:false,depthWrite:false
    }))
    border.renderOrder=2
    face.add(border);group.add(face)
  }
  return pickers
}

export function pickVehicle(event,view,select){
  const r=event.currentTarget.getBoundingClientRect()
  const ray=new T.Raycaster()
  ray.setFromCamera({x:2*(event.clientX-r.left)/r.width-1,y:1-2*(event.clientY-r.top)/r.height},view.camera)
  const hit=ray.intersectObjects(view.pickers||[],false)[0]
  if(!hit)return select(null)
  const face=Object.keys(sides).find(s=>vector(sides[s]).dot(hit.face.normal)>.99)
  select(hit.object.userData.cell,face)
}
