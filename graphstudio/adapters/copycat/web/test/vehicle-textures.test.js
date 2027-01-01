import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {createMaterials} from '../src/materials.js'
import {readPack,indexMods,readPreviewRanges} from '../src/resource-packs.js'
import {previewPack,previewSources} from '../src/preview-sources.js'
import {imageLoader} from '../src/preview-textures.js'
import {bakeLayers,shaftGeometry} from '../src/sublevel/model-geometry.js'
import {vehicleMaterial} from '../src/sublevel/vehicle-materials.js'
import {textureVehicle} from '../src/sublevel/textured-vehicle.js'

// Only the PNG signature and dimensions are needed to exercise the index.
function header(tag){
  const bytes=new Uint8Array(25)
  bytes.set([137,80,78,71,13,10,26,10])
  bytes[19]=bytes[23]=1
  bytes[24]=tag
  return new Blob([bytes],{type:'image/png'})
}
const base={repo:'Demo.jar',blocks:{},models:{},textures:{'create:block/axis':header(1),'create:block/axis_top':header(2)}}
const shaft={block:'create:shaft',state:{axis:'x',waterlogged:'false'}}
const url='create:block/axis'
const repo={repo:'Demo',blocks:{'create:shaft':{variants:{'axis=x':{model:'create:block/shaft',y:90}}}},
  models:{'create:block/shaft':{parent:'create:block/root',textures:{face:'#side'}},
    'create:block/root':{textures:{side:url},elements:[{from:[0,0,0],to:[16,16,16],faces:{north:{texture:'#face'}}}]}},
  textures:{[url]:'demo.png'}}

test('shaft UVs exclude transparent sprite margins on the sides and both ends',()=>{
  const geometry=shaftGeometry()
  const {normal,uv}=geometry.attributes
  for(let i=0;i<uv.count;i++){
    assert.ok([.375,.625].includes(uv.getX(i)))
    assert.ok((normal.getY(i)?[.375,.625]:[0,1]).includes(uv.getY(i)))
  }
  geometry.dispose()
})

test('no built-in texture or substitute block is used when the mod is missing',async()=>{
  const lib=createMaterials()
  assert.equal(lib.texture(url),null)
  for(const block of ['create:shaft','create_connected:brass_gearbox','offroad:rockcutting_wheel']){
    const plan=await vehicleMaterial({block,state:{}},lib)
    assert.ok(plan.missing)
    assert.deepEqual(plan.faces,Array(6).fill(null))
    assert.deepEqual(plan.layers,[])
  }
  lib.dispose()
})

test('the 3D preview requests only missing sources for known blocks and their dependencies',()=>{
  const lib=createMaterials()
  assert.deepEqual(previewSources(['minecraft:stone','unlisted:test','create:unknown'],lib),[])
  assert.deepEqual(previewSources(['create:shaft[axis=x]','create:gearbox'],lib),['create'])
  assert.deepEqual(previewSources(['tracks:track_mount'],lib),['create','offroad','tracks'])
  assert.deepEqual(previewSources(['cc_aeroworks:computer_control_desk'],lib),['aeroworks','cc_aeroworks','create'])
  const installed=createMaterials([repo])
  assert.deepEqual(previewSources(['create:shaft'],installed),[])
  assert.deepEqual(previewSources(['tracks:track_mount'],installed),['offroad','tracks'])
})

test('web preview uses verified ranges, shares requests and caches only filtered resources',async t=>{
  const image=new Uint8Array(await header(2).arrayBuffer())
  const data=zipSync({
    'assets/tracks/blockstates/track_mount.json':strToU8('{"variants":{}}'),
    'assets/tracks/textures/block/frame.png':image,
    'assets/tracks/textures/block/scroll.png':image,
    'assets/tracks/textures/block/scroll.png.mcmeta':strToU8('{}'),
    'assets/tracks/textures/gui/unrelated.png':image,
    'assets/offroad/blockstates/wheel_mount.json':strToU8('{}'),
    'unrelated.class':image
  })
  const saved=new Map(),requests=[]
  const cache={get:async k=>saved.get(k),put:async(k,v)=>saved.set(k,v)}
  const old=globalThis.fetch
  t.after(()=>{globalThis.fetch=old})
  globalThis.fetch=async (url,options)=>{
    requests.push({url,options})
    return new Response(data,{status:206})
  }
  const [pack,second]=await Promise.all([previewPack('tracks',cache),previewPack('tracks',cache)])
  assert.equal(pack,second)
  assert.equal(requests.length,1)
  const [{url,options}]=requests
  assert.match(url,/^https:\/\/cdn\.modrinth\.com\/data\//)
  assert.match(options.headers.Range,/^bytes=\d+-\d+$/)
  assert.match(options.integrity,/^sha256-[a-zA-Z0-9+/]{43}=$/)
  assert.equal(options.credentials,'omit')
  assert.deepEqual([...saved.values()],[pack])
  assert.deepEqual(Object.keys(pack.blocks),['tracks:track_mount'])
  assert.deepEqual(Object.keys(pack.textures).sort(),['tracks:block/frame','tracks:block/scroll'])
  const lib=createMaterials().withDefaults([pack])
  t.after(()=>lib.dispose())
  assert.equal(lib.animated(lib.texture('tracks:block/frame')),false)
  assert.equal(lib.animated(lib.texture('tracks:block/scroll')),true)
  const nested=zipSync({'META-INF/jarjar/tracks.jar':data})
  assert.deepEqual(readPreviewRanges([nested],'tracks','nested.jar').blocks,pack.blocks)
})

test('failed web sources are isolated, retryable and unnecessary for a saved pack',async t=>{
  const old=globalThis.fetch
  t.after(()=>{globalThis.fetch=old})
  let calls=0
  globalThis.fetch=async()=>{calls++;return new Response('no range support',{status:200})}
  assert.equal(await previewPack('offroad',{get:async()=>null}),null)
  const cached={repo:'offroad',blocks:{},models:{},textures:{}}
  assert.equal(await previewPack('offroad',{get:async()=>cached}),cached)
  assert.equal(await previewPack('unknown',{}),null)
  assert.equal(calls,1)
})

test('web resources remain below local, linked and imported materials',async t=>{
  const web={...repo,textures:{[url]:'web.png'}}
  for(const [lib,expected] of [
    [createMaterials().withDefaults([web]),'web.png'],
    [createMaterials([],undefined,[],repo).withDefaults([web]),'demo.png'],
    [createMaterials([repo]).withDefaults([web]),'demo.png'],
    [createMaterials([],undefined,[repo]).withDefaults([web]),'demo.png']
  ]){
    t.after(()=>lib.dispose())
    assert.equal((await vehicleMaterial(shaft,lib)).faces[0],expected)
  }
})

test('Copycat and Sublevel use the local equivalent when a Faithful image fails',async()=>{
  const local=indexMods({'client.jar':['assets/minecraft/textures/block/stone.png']},'/mod-resources/')
  const lib=createMaterials([],undefined,[],local)
  const urls=[],load=imageLoader(lib,()=>true,async url=>{
    urls.push(url)
    if(url.startsWith('https:'))throw Error('offline')
    return {url}
  })
  const images=await Promise.all((await lib.resolve('minecraft:stone')).faces.map(load))
  assert.equal(urls.length,2)
  assert.ok(images.every(img=>img.url==='/mod-resources/assets/minecraft/textures/block/stone.png'))
})

test('an installed texture-only source rotates the two shaft ends',async t=>{
  const lib=createMaterials([],undefined,[],base)
  t.after(()=>lib.dispose())
  for(const [i,axis] of ['x','y','z'].entries()){
    const m=await vehicleMaterial({...shaft,state:{axis}},lib)
    assert.deepEqual(m.faces,Array.from({length:6},(_,j)=>(j>>1)===i?m.end:m.shaft))
  }
})

test('only block resources enter the archive catalog, including nested add-ons, with last-pack priority',async t=>{
  const image=new Uint8Array(await base.textures[url].arrayBuffer())
  const files={'assets/create/textures/block/axis.png':image,'assets/create/textures/block/invalid.png':strToU8('broken'),
    'assets/create/textures/item/unrelated.png':image,'danger.class':image,
    'META-INF/jarjar/addon.jar':zipSync({'assets/addon/blockstates/test.json':strToU8('{"variants":{}}')})}
  const a=readPack(zipSync(files),'A.zip')
  files['assets/create/textures/block/axis.png']=new Uint8Array(await base.textures['create:block/axis_top'].arrayBuffer())
  const b=readPack(zipSync(files),'B.zip')
  assert.deepEqual(Object.keys(a.textures),[url])
  assert.ok(a.blocks['addon:test'])
  assert.throws(()=>readPack(zipSync({'danger.class':image}),'empty.jar'),/Keine Blockressourcen/)
  const lib=createMaterials([repo],undefined,[a,b])
  t.after(()=>lib.dispose())
  const result=await vehicleMaterial(shaft,lib)
  assert.equal(result.faces[0],lib.texture(url))
  assert.ok(result.faces[0].startsWith('blob:'))
  const data=await (await fetch(result.faces[0])).arrayBuffer()
  assert.deepEqual(new Uint8Array(data),files['assets/create/textures/block/axis.png'])
  lib.dispose()
  await assert.rejects(fetch(result.faces[0]))
})

test('linked blockstates follow model parents and texture references, including block rotation and UVs',async t=>{
  const lib=createMaterials([repo])
  t.after(()=>lib.dispose())
  const plan=await vehicleMaterial(shaft,lib)
  assert.equal(plan.faces[0],'demo.png')
  assert.equal(plan.layers.length,1)
  const [{url,geometry}]=bakeLayers(plan.layers)
  assert.equal(url,'demo.png')
  assert.equal(geometry.attributes.position.count,6)
  assert.equal(geometry.attributes.normal.getX(0),1)
  assert.deepEqual([...geometry.attributes.uv.array],[0,1,0,0,1,0,0,1,1,0,1,1])
  geometry.dispose()
  assert.deepEqual(bakeLayers([{variant:{},url:()=>null,elements:repo.models['create:block/root'].elements}]),[])
})

function entry(){
  const part=new T.Group(),picker=new T.Mesh(),mesh=new T.Mesh(new T.BoxGeometry())
  part.add(mesh,picker)
  return {cell:shaft,part,picker,mesh}
}
const options=library=>({library,live:()=>true,dispose:mesh=>mesh.geometry.dispose(),warn:()=>{},render:()=>{}})
test('repeated cells share geometry and images, keep picking and use the first sprite frame',async t=>{
  const lib=createMaterials([repo])
  t.after(()=>lib.dispose())
  const a=entry(),b=entry(),requests=[]
  b.selected=true
  await textureVehicle([a,b],{...options(lib),loadImage:async url=>{requests.push(url);return {width:64,height:256}}})
  assert.deepEqual(requests,['demo.png'])
  const [picker,mesh]=a.part.children
  assert.equal(picker,a.picker)
  assert.equal(mesh.geometry,b.part.children[1].geometry)
  assert.equal(mesh.material.map,b.part.children[1].material.map)
  assert.notEqual(mesh.material,b.part.children[1].material)
  assert.equal(mesh.material.map.colorSpace,T.SRGBColorSpace)
  assert.equal(mesh.material.map.repeat.y,.25)
  assert.equal(mesh.material.map.offset.y,.75)
})

test('texture-only packs paint all six original surfaces and failed loads retain visible shapes',async t=>{
  const lib=createMaterials([],undefined,[],base)
  t.after(()=>lib.dispose())
  const a=entry(),b=entry(),warnings=[]
  await textureVehicle([a],{...options(lib),loadImage:async url=>({url,width:64,height:64})})
  assert.equal(a.mesh.material.length,6)
  assert.equal(a.mesh.material[0].map.image.url,lib.texture('create:block/axis_top'))
  assert.equal(a.mesh.material[2].map.image.url,lib.texture(url))
  await textureVehicle([b],{...options(lib),loadImage:async()=>{throw Error('offline')},warn:m=>warnings.push(m)})
  assert.match(warnings[0],/create:shaft/)
  assert.ok(b.mesh.material.visible)
})

test('an unreachable repository image falls back to the same asset in the installed mod',async t=>{
  const lib=createMaterials([repo],undefined,[],base)
  t.after(()=>lib.dispose())
  const a=entry()
  await textureVehicle([a],{...options(lib),loadImage:async url=>{
    if(url==='demo.png')throw Error('offline')
    return {url,width:64,height:64}
  }})
  assert.equal(a.part.children[1].material.map.image.url,lib.backup('demo.png'))
  assert.match(lib.backup('demo.png'),/^blob:/)
})

test('a late image never overwrites a different selection or causes a redraw',async t=>{
  const lib=createMaterials([repo])
  t.after(()=>lib.dispose())
  const a=entry()
  let current=true,draws=0
  await textureVehicle([a],{...options(lib),live:()=>current,render:()=>draws++,
    loadImage:async()=>{current=false;return {width:64,height:64}}})
  assert.equal(a.part.children[0],a.mesh)
  assert.equal(draws,0)
})

test('one broken texture keeps the other textured model faces and the picker',async t=>{
  const partial=structuredClone(repo)
  partial.models['create:block/root'].elements[0].faces.up={texture:'create:block/lost'}
  partial.textures['create:block/lost']='lost.png'
  const lib=createMaterials([partial]),a=entry(),warnings=[]
  t.after(()=>lib.dispose())
  await textureVehicle([a],{...options(lib),loadImage:async url=>url==='lost.png'?null:{width:16,height:16},
    warn:message=>warnings.push(message)})
  assert.deepEqual(a.part.children.map(m=>m===a.picker),[true,false])
  assert.equal(a.part.children[1].geometry.attributes.position.count,6)
  assert.equal(a.part.children[1].material.map.image.width,16)
  assert.match(warnings[0],/create:shaft/)
})

test('local Create provides native geometry and texture data behind explicit user overrides',async t=>{
  const original={...repo,repo:'Create · lokale Mod-JAR',textures:{[url]:new Blob(['original'])}}
  const linked={repo:'Example/pack',textures:{[url]:'linked.png'},blocks:{},models:{}}
  const manual={...linked,textures:{[url]:new Blob(['custom'])}}
  const lib=createMaterials([],undefined,[],original)
  const withRepo=createMaterials([linked],undefined,[],original)
  const withPack=createMaterials([linked],undefined,[manual],original)
  t.after(()=>[lib,withRepo,withPack].forEach(c=>c.dispose()))
  const native=await vehicleMaterial(shaft,lib)
  assert.equal(await (await fetch(native.faces[0])).text(),'original')
  const [mesh]=bakeLayers(native.layers)
  assert.equal(mesh.url,native.faces[0])
  mesh.geometry.dispose()
  const remote=await vehicleMaterial(shaft,withRepo)
  assert.equal(remote.faces[0],'linked.png')
  assert.equal(await (await fetch(withRepo.backup(remote.faces[0]))).text(),'original')
  const local=await vehicleMaterial(shaft,withPack)
  assert.equal(await (await fetch(local.faces[0])).text(),'custom')
})

test('the launcher index preserves the supplying archive and only exposes supported model paths',()=>{
  const prefix='/mod-resources/'
  const source='create.jar → addon.jar'
  const local=indexMods({[source]:['assets/addon/blockstates/frame.json','assets/addon/models/block/frame.obj',
    'assets/addon/models/block/frame.mtl','assets/addon/textures/block/frame.png','assets/addon/textures/../frame.png',
    'assets/addon/textures/block/a.json','assets/addon/blockstates/a.obj','unrelated.class']},prefix)
  const lib=createMaterials([],undefined,[],local)
  assert.equal(lib.owner('addon:frame'),source)
  assert.equal(local.models['addon:block/frame.obj'],prefix+'assets/addon/models/block/frame.obj')
  assert.deepEqual(local.sources,[{repo:source,blockstates:1,models:2,textures:1}])
  lib.dispose()
})

test('NeoForge composite models resolve relative OBJ materials, block rotations and inline children',async t=>{
  const model={loader:'neoforge:composite',textures:{face:'addon:block/face'},children:{
    plate:{elements:repo.models['create:block/root'].elements},rotor:{parent:'addon:block/rotor'}}}
  const rotor={loader:'neoforge:obj',model:'addon:models/block/rotor.obj',textures:{disk:'#face'},flip_v:true}
  const files={
    'assets/addon/blockstates/frame.json':strToU8(JSON.stringify({variants:{'':{model:'addon:block/frame',y:90}}})),
    'assets/addon/models/block/frame.json':strToU8(JSON.stringify(model)),
    'assets/addon/models/block/rotor.json':strToU8(JSON.stringify(rotor)),
    'assets/addon/models/block/rotor.obj':strToU8('mtllib rotor.mtl\r\nv 1 0 0\nv 1 0 1\nv 1 1 1\nvt 0 1\nvt 1 1\nvt 1 0\nusemtl metal\nf 1/1 2/2 3/3'),
    'assets/addon/models/block/rotor.mtl':strToU8('newmtl metal\nmap_Kd #disk'),
    'assets/addon/textures/block/face.png':new Uint8Array(await header(5).arrayBuffer())
  }
  const lib=createMaterials([],undefined,[readPack(zipSync(files),'test.jar')])
  t.after(()=>lib.dispose())
  const plan=await vehicleMaterial({block:'addon:frame'},lib)
  const batches=bakeLayers(plan.layers)
  assert.equal(batches.length,1)
  const {geometry,url}=batches[0]
  assert.equal(url,lib.texture('addon:block/face'))
  assert.equal(geometry.attributes.position.count,9)
  assert.deepEqual([...geometry.attributes.position.array.slice(-9)],[.5,-.5,.5,-.5,-.5,.5,-.5,.5,.5])
  assert.deepEqual([...geometry.attributes.uv.array.slice(-6)],[0,1,1,1,1,0])
  geometry.dispose()
  const layer=plan.layers[1]
  assert.deepEqual(bakeLayers([{...layer,obj:{...layer.obj,text:layer.obj.text.replace('3/3','99/3')}}]),[])
})

test('unskinned Copycats load the owning mod base model only for the air state',async t=>{
  const lib=createMaterials([{repo:'Connected',blocks:{'create_connected:copycat_beam':{variants:{'':{model:'minecraft:block/air'}}}},
    models:{'create_connected:block/copycat_base/beam':{...repo.models['create:block/root'],textures:{face:'create:block/copycat_base'}}},
    textures:{'create:block/copycat_base':'base.png'}}])
  t.after(()=>lib.dispose())
  const plan=await vehicleMaterial({block:'create_connected:copycat_beam',state:{axis:'x'}},lib)
  const [mesh]=bakeLayers(plan.layers)
  assert.equal(mesh.url,'base.png')
  assert.equal(plan.layers[1].variant.roll,90)
  mesh.geometry.dispose()
})

test('only marked sheets from an installed archive are cropped to one frame',()=>{
  const prefix='/mod-resources/',files=['a.png','b.png','b.png.mcmeta'].map(name=>'assets/addon/textures/block/'+name)
  const lib=createMaterials([],undefined,[],indexMods({'addon.jar':files},prefix))
  assert.equal(lib.animated(lib.texture('addon:block/a')),false)
  assert.equal(lib.animated(lib.texture('addon:block/b')),true)
  lib.dispose()
})

test('Tracks+ uses the wheel from the block entity and keeps both ends of a chain distinct',async t=>{
  const {trackNeighbors}=await import('../src/sublevel/track-models.js')
  const ids=['small_track_drive_wheel','small_suspension_track','small_track_drive_wheel']
  const entries=ids.map((item,z)=>({cell:{block:'tracks:track_mount',at:[0,0,z],state:{facing:'east'},
    data:{HeldTrackItem:{id:'tracks:'+item}}}}))
  const neighbor=trackNeighbors(entries)
  assert.deepEqual(entries.map(({cell})=>neighbor(cell)),['','beforeEnd','end'])
  const models=Object.fromEntries(['cogs','wheels','suspension_mount','track_link','track_link_down','wrapped_link']
    .map(id=>['tracks:block/'+id,{...repo.models['create:block/root'],textures:{face:'tracks:block/tire_0'}}]))
  models['tracks:block/track_link'].parent='create:block/belt'
  const lib=createMaterials([{repo:'Tracks',blocks:{'tracks:track_mount':{variants:{'':{model:'tracks:block/suspension_mount'}}}},
    models,textures:{'tracks:block/tire_0':'tire.png'}}])
  t.after(()=>lib.dispose())
  for(const [i,{cell}] of entries.entries()){
    const plan=await vehicleMaterial(cell,lib,neighbor(cell))
    assert.equal(plan.layers[1].variant.model,i===1?'tracks:block/wheels':'tracks:block/cogs')
    const [mesh]=bakeLayers(plan.layers)
    assert.equal(mesh.geometry.attributes.position.count,i===1?24:30)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    mesh.geometry.dispose()
  }
})
