import * as T from 'three'

// Only the central four texels of the 16-wide shaft sprite contain metal.
// The end grain occupies the same central square on both axes.
export function shaftGeometry(height=1){
  const geometry=new T.BoxGeometry(.25,height,.25)
  const {uv,normal}=geometry.attributes
  const center=value=>.375+.25*value
  for(let i=0;i<uv.count;i++){
    uv.setX(i,center(uv.getX(i)))
    if(normal.getY(i))uv.setY(i,center(uv.getY(i)))
  }
  return geometry
}

// Corners are ordered clockwise from the top left as seen from outside.
// U and V are the two Minecraft model axes, measured in sixteenths.
const directions={
  east:  {n:[1,0,0],u:[0,0,-1],v:[0,-1,0]},
  west:  {n:[-1,0,0],u:[0,0,1],v:[0,-1,0]},
  up:    {n:[0,1,0],u:[1,0,0],v:[0,0,1]},
  down:  {n:[0,-1,0],u:[1,0,0],v:[0,0,-1]},
  south: {n:[0,0,1],u:[1,0,0],v:[0,-1,0]},
  north: {n:[0,0,-1],u:[-1,0,0],v:[0,-1,0]}
}
const vec=a=>new T.Vector3(...a)
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<=4096)
const radians=T.MathUtils.degToRad

// The block OBJ files contain textured polygons in block units. Ignore
// object names, smoothing and normals. As for JSON, normals are baked below.
function bakeObj({text,materials,flip},url,spin,transform,batchFor){
  const vertices=[],uvs=[]
  const index=(array,i)=>array[i<0?array.length+i:i-1]
  let src=null,count=0
  if(text.length>8_000_000)return false
  for(const line of text.split('\n')){
    const [op,...args]=line.trim().split(/\s+/)
    if(op==='usemtl')src=url(materials.get(args[0]))
    if(op==='v'||op==='vt'){
      const size=op==='v'?3:2
      const values=args.slice(0,size).map(Number)
      if(!valid(values,size)||vertices.length+uvs.length>200000)return false
      if(op==='vt')uvs.push([values[0],flip?values[1]:1-values[1]])
      else{
        const p=vec(values).addScalar(-.5)
        transform?.(p)
        vertices.push(p.applyQuaternion(spin).toArray())
      }
    }
    if(op!=='f'||!src)continue
    count+=args.length-2
    if(args.length<3||args.length>128||count>100000)return false
    const points=args.map(arg=>{
      const [v,t]=arg.split('/').map(Number)
      return [index(vertices,v),index(uvs,t)]
    })
    if(points.some(([v,t])=>!v||!t))return false
    const batch=batchFor(src)
    for(let i=2;i<points.length;i++)for(const [v,t] of [points[0],points[i-1],points[i]]){
      batch.positions.push(...v)
      batch.uv.push(...t)
    }
  }
  return true
}

// Merge all quads with the same texture. Repeated cells share one baked
// geometry per block state, independent of the current selection.
export function bakeLayers(layers,onMissing=()=>{}){
  const batches=new Map()
  let budget=2048
  function batchFor(src){
    if(!batches.has(src))batches.set(src,{positions:[],uv:[]})
    return batches.get(src)
  }
  for(const {elements,variant,url,obj,transform} of layers){
    if(!Array.isArray(elements))return []
    budget-=elements.length+1
    if(budget<0)return []
    if(![variant.x??0,variant.y??0,variant.roll??0].every(a=>Number.isFinite(a)&&a%90===0))return []
    const spin=new T.Quaternion().setFromEuler(new T.Euler(-radians(variant.x||0),-radians(variant.y||0),radians(variant.roll||0),'YXZ'))
    if(obj&&!bakeObj(obj,url,spin,transform,batchFor))return []
    for(const element of elements){
      if(!valid(element?.from,3)||!valid(element.to,3))return []
      const min=vec(element.from),max=vec(element.to)
      const center=min.clone().add(max).multiplyScalar(.5)
      const extent=max.clone().sub(min).multiplyScalar(.5)
      const r=element.rotation
      if(r&&(!['x','y','z'].includes(r.axis)||!valid(r.origin,3)||!Number.isFinite(r.angle)||Math.abs(r.angle)>45))return []
      const pivot=r?vec(r.origin):null
      const axis=r?new T.Vector3().setComponent('xyz'.indexOf(r.axis),1):null
      const angle=r?radians(r.angle):0
      const scale=r?.rescale?new T.Vector3().setScalar(1/Math.cos(angle)).setComponent('xyz'.indexOf(r.axis),1):null
      for(const [side,{n,u,v}] of Object.entries(directions)){
        const face=element.faces?.[side]
        if(!face?.texture)continue
        const src=url(face.texture)
        if(!src){onMissing();continue}
        const normal=vec(n),right=vec(u),down=vec(v)
        const points=corners.map(([a,b])=>normal.clone().addScaledVector(right,a).addScaledVector(down,b).multiply(extent).add(center))
        const implicit=point=>[point.dot(right)+(u.includes(-1)?16:0),point.dot(down)+(v.includes(-1)?16:0)]
        const uv=face.uv||[...implicit(points[0]),...implicit(points[2])]
        if(!valid(uv,4)||![0,90,180,270].includes(face.rotation??0))return []
        const [l,t,h,b]=uv,coords=[[l,t],[h,t],[h,b],[l,b]]
        let offset=(face.rotation||0)/90
        if(variant.uvlock){
          const world=normal.clone().applyQuaternion(spin).round()
          const target=Object.values(directions).find(d=>vec(d.n).equals(world))
          if(target){
            const rotated=right.clone().applyQuaternion(spin)
            offset+=Math.round(Math.atan2(rotated.dot(vec(target.v)),rotated.dot(vec(target.u)))*2/Math.PI)
          }
        }
        const batch=batchFor(src)
        for(const p of points){
          if(r){
            p.sub(pivot).applyAxisAngle(axis,angle)
            if(scale)p.multiply(scale)
            p.add(pivot)
          }
          p.addScalar(-8).multiplyScalar(1/16)
          transform?.(p)
          p.applyQuaternion(spin)
        }
        for(const i of [0,3,2,0,2,1]){
          const [a,b]=coords[(i+offset+4)%4]
          batch.positions.push(...points[i].toArray())
          batch.uv.push(a/16,1-b/16)
        }
      }
    }
  }
  return [...batches].map(([url,{positions,uv}])=>{
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.computeVertexNormals()
    return {geometry,url}
  })
}
