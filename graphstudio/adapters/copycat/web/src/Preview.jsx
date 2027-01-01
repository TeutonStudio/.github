import {addVehicle,pickVehicle} from './sublevel/Model.jsx'
import { MaterialDialog } from './MaterialDialog.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { useWorkspace } from './Workspace.jsx'
import { axisColors, compassDirections, sides } from './orientation.js'
import { exactGeometry } from './preview-geometry.js'
import { referenceFrame, updateReferenceFrame } from './preview-reference-frame.js'
import { createPreviewRunner } from './preview-runner.js'
import { previewPack, previewSources } from './preview-sources.js'
import { blockTexture, imageLoader } from './preview-textures.js'
import { resourceCache } from './storage.js'

const colors = {
  body: '#8ba4a2', cap: '#d29763', 'minecraft:stone_bricks': '#979999',
  'minecraft:deepslate_tiles': '#434e59', 'minecraft:oak_planks': '#bd9163',
  'minecraft:glass': '#a6dceb', 'minecraft:stone': '#a1a6ad',
  'minecraft:spruce_planks': '#846247', 'minecraft:bricks': '#aa6557'
}
function color(value) {
  const id = value.split('[')[0]
  if (colors[id]) return colors[id]
  let hash = 0
  for (const char of id) hash = Math.imul(hash, 31) + char.charCodeAt(0) | 0
  return new THREE.Color().setHSL((hash >>> 0) % 360 / 360, 0.32, 0.59)
}

function dispose(group) {
  const geometries = new Set()
  const materials = new Set()
  group.traverse(item => {
    if (item.geometry) geometries.add(item.geometry)
    for (const material of Array.isArray(item.material) ? item.material : item.material ? [item.material] : []) materials.add(material)
    if (item.isInstancedMesh) item.dispose()
  })
  for (const geometry of geometries) geometry.dispose()
  for (const map of new Set([...materials].map(material=>material.map))) map?.dispose()
  for (const material of materials) material.dispose()
}

function groundCompass(group, bounds, compact=false) {
  if (bounds.isEmpty()) return
  const center = bounds.getCenter(new THREE.Vector3())
  const size = bounds.getSize(new THREE.Vector3())
  const diameter = Math.max(size.x, size.z, 1) * (compact?1.32:2.5)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const context = canvas.getContext('2d')
  context.translate(512, 512)
  context.strokeStyle = '#8fbbb4'; context.lineWidth = 5
  context.beginPath(); context.arc(0, 0, 380, 0, Math.PI * 2); context.stroke()
  for (const {x,z,axis} of compassDirections) {
    const perpendicular={x:-z,z:x}
    context.strokeStyle=axisColors[axis];context.fillStyle=axisColors[axis];context.lineWidth=12
    context.beginPath();context.moveTo(x*300,z*300);context.lineTo(x*426,z*426);context.stroke()
    // The entire head starts beyond the ring, not at the arrow's inside anchor.
    context.beginPath();context.moveTo(x*478,z*478);context.lineTo(x*414+perpendicular.x*27,z*414+perpendicular.z*27);context.lineTo(x*414-perpendicular.x*27,z*414-perpendicular.z*27);context.closePath();context.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))
  plane.rotation.x = -Math.PI / 2
  plane.position.set(center.x, bounds.min.y - Math.max(size.length() * 0.03, 0.08), center.z)
  group.add(plane)
  const labels = []
  for (const {label,x,z,axis} of compassDirections) {
    const text = document.createElement('canvas')
    text.width = 384; text.height = 160
    const ink = text.getContext('2d')
    ink.fillStyle = axisColors[axis]; ink.font = 'bold 76px system-ui'
    ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillText(label, 192, 80)
    const map = new THREE.CanvasTexture(text)
    map.colorSpace = THREE.SRGBColorSpace
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(diameter * 384 / 1024, diameter * 160 / 1024), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(center.x + (x*320-z*75) * diameter / 1024, plane.position.y + 0.002, center.z + (z*320+x*75) * diameter / 1024)
    group.add(mesh); labels.push(mesh)
  }
  group.userData.labels = labels
  group.userData.bounds = new THREE.Box3(
    new THREE.Vector3(center.x - diameter * 0.55, plane.position.y, center.z - diameter * 0.55),
    new THREE.Vector3(center.x + diameter * 0.55, plane.position.y, center.z + diameter * 0.55))
}

function usePreviewCatalog(base,ready,plan,vehicle){
  const [sources,setSources]=useState({})
  const needed=previewSources(vehicle?vehicle.cells.map(c=>c.block):(plan?.meshes||[]).map(m=>m.material),base)
  const missing=needed.filter(ns=>!Object.hasOwn(sources,ns)).join(',')
  useEffect(()=>{
    if(!ready||!missing)return
    let active=true
    for(const ns of missing.split(',')){
      previewPack(ns,resourceCache).then(pack=>{
        if(active)setSources(previous=>({...previous,[ns]:pack}))
      })
    }
    return ()=>{active=false}
  },[ready,missing])
  const catalog=useMemo(()=>{
    const packs=Object.values(sources).filter(Boolean)
    return packs.length?base.withDefaults(packs):base
  },[sources,base])
  useEffect(()=>()=>{if(catalog!==base)catalog.dispose()},[catalog,base])
  return {catalog,loading:!!missing}
}

export function Viewer({ plan, blockFrame, catalog:base, details, fitKey, vehicle, onPick }) {
  const workspace=useWorkspace()
  const {catalog,loading}=usePreviewCatalog(base,workspace.resourcesReady,plan,vehicle)
  const pointer=useRef(null)
  const container = useRef(null)
  const viewer = useRef(null)
  const [activeSide, setActiveSide] = useState('')
  const [error, setError] = useState('')
  const [textureWarning, setTextureWarning] = useState('')
  useEffect(() => {
    const element = container.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      setError('WebGL 2 steht in diesem Browser nicht zur Verfügung.')
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    element.append(renderer.domElement)
    renderer.domElement.setAttribute('aria-label', 'Drehbare 3D-Vorschau')
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#131c23')
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 4096)
    camera.position.set(4, 3, 5)
    const controls = new OrbitControls(camera, renderer.domElement)
    const render = () => {
      updateReferenceFrame(guides, camera, element.clientHeight)
      // Rotate only the lettering around world Y; compass anchors stay fixed.
      const groundCenter = ground.userData.bounds?.getCenter(new THREE.Vector3())
      if (groundCenter) {
        const offset = camera.position.clone().sub(groundCenter)
        if (Math.hypot(offset.x, offset.z) > 0.001) {
          for (const label of ground.userData.labels ?? []) {
            const direction = camera.position.clone().sub(label.position)
            const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(direction.x, direction.z))
            label.rotation.set(-Math.PI / 2, 0, 0)
            label.quaternion.premultiply(yaw)
          }
        }
      }
      renderer.render(scene, camera)
    }
    controls.addEventListener('change', render)
    controls.addEventListener('start', () => setActiveSide(''))
    scene.add(new THREE.HemisphereLight('#e8f5ff', '#525764', 2.35))
    const sun = new THREE.DirectionalLight('#fff2d8', 2.1)
    sun.position.set(4, 7, 3)
    scene.add(sun)
    const model = new THREE.Group()
    scene.add(model)
    const guides = new THREE.Group()
    scene.add(guides)
    const ground = new THREE.Group()
    scene.add(ground)
    let measured = false
    const resize = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element
      if (!width || !height) return
      const previousAspect = camera.aspect
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      if (!measured) {
        measured = true
        fit()
      } else {
        // Preserve the viewing direction and zoom when a narrow panel changes
        // the limiting field of view, including a phone rotated sideways.
        camera.position.sub(controls.target).multiplyScalar(Math.min(1, previousAspect) / Math.min(1, camera.aspect)).add(controls.target)
        controls.update()
      }
      render()
    })
    resize.observe(element)
    viewer.current = { model, guides, ground, camera, controls, render, bounds: null }
    return () => {
      resize.disconnect()
      controls.dispose()
      dispose(model)
      dispose(guides)
      dispose(ground)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      viewer.current = null
    }
  }, [])

  const fit = (side = null) => {
    const view = viewer.current
    if (!view?.bounds || view.bounds.isEmpty()) return
    const fitBounds = view.bounds.clone()
    if (!side && !view.pickers && view.ground.userData.bounds) fitBounds.union(view.ground.userData.bounds)
    const center = fitBounds.getCenter(new THREE.Vector3())
    const radius = Math.max(fitBounds.getSize(new THREE.Vector3()).length() / 2, 0.75)
    const angle = Math.min(Math.tan(view.camera.fov * Math.PI / 360), Math.tan(view.camera.fov * Math.PI / 360) * view.camera.aspect)
    view.controls.target.copy(center)
    view.camera.up.set(...(side?.up ?? [0, 1, 0]))
    view.camera.position.copy(center).addScaledVector(new THREE.Vector3(...(side?.direction ?? [1, 0.72, 1.1])).normalize(), radius / angle * (view.pickers?1.24:1.08))
    view.fitted = true
    setActiveSide(side?.id ?? '')
    view.controls.update()
    view.render()
  }

  useEffect(() => {
    const view = viewer.current
    if (!view) return
    let live = true
    setTextureWarning('')
    dispose(view.model)
    view.model.clear()
    const batches = new Map()
    for (const mesh of plan?.meshes ?? []) {
      const list = batches.get(mesh.material) ?? []
      list.push(mesh)
      batches.set(mesh.material, list)
    }
    const matrix = new THREE.Matrix4()
    const scale = new THREE.Vector3()
    const translation = new THREE.Vector3()
    const bounds = new THREE.Box3()
    const loadImage=imageLoader(catalog,()=>live)
    view.pickers=vehicle?addVehicle(view.model,bounds,vehicle,{
      library:catalog,live:()=>live,render:view.render,warn:setTextureWarning,dispose
    }):null
    const corner = new THREE.Vector3()
    for (const [material, meshes] of batches) {
      const count = meshes.reduce((sum, mesh) => sum + mesh.boxes.length * mesh.positions.length, 0)
      if (!count && !meshes.some(mesh => mesh.faces?.length && mesh.positions.length)) continue
      const surfaceMaterials = Array.from({ length: 6 }, () => {
        const surface = new THREE.MeshLambertMaterial({ color: color(material), alphaTest: 0.1 })
        surface.onBeforeCompile = shader => {
          shader.vertexShader = 'attribute vec3 blockCenter;\nattribute vec3 blockSize;\n' + shader.vertexShader
          shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
            #ifdef USE_MAP
              vec3 pointInBlock = position * blockSize + blockCenter;
              vec3 magnitude = abs(normal);
              vec2 blockUv = magnitude.x >= magnitude.y && magnitude.x >= magnitude.z
                ? (normal.x > 0.0 ? vec2(1.0-pointInBlock.z, pointInBlock.y) : vec2(pointInBlock.z, pointInBlock.y))
                : magnitude.y >= magnitude.z
                  ? (normal.y > 0.0 ? vec2(pointInBlock.x, 1.0-pointInBlock.z) : vec2(pointInBlock.x, pointInBlock.z))
                  : (normal.z > 0.0 ? vec2(pointInBlock.x, pointInBlock.y) : vec2(1.0-pointInBlock.x, pointInBlock.y));
              vMapUv = (mapTransform * vec3(blockUv, 1.0)).xy;
            #endif`)
        }
        surface.customProgramCacheKey = () => 'copycat-block-uv-v2'
        return surface
      })
      if (count) {
        const geometry = new THREE.BoxGeometry()
        const blockCenters = new Float32Array(count * 3), blockSizes = new Float32Array(count * 3)
        geometry.setAttribute('blockCenter', new THREE.InstancedBufferAttribute(blockCenters, 3))
        geometry.setAttribute('blockSize', new THREE.InstancedBufferAttribute(blockSizes, 3))
        const draw = new THREE.InstancedMesh(geometry, surfaceMaterials, count)
        let index = 0
        for (const mesh of meshes) for (const [px, py, pz] of mesh.positions) {
          for (const [x, y, z, maxX, maxY, maxZ] of mesh.boxes) {
            scale.set((maxX - x) / 16, (maxY - y) / 16, (maxZ - z) / 16)
            translation.set(px + (x + maxX) / 32, py + (y + maxY) / 32, pz + (z + maxZ) / 32)
            matrix.makeScale(scale.x, scale.y, scale.z).setPosition(translation)
            blockCenters.set([(x + maxX) / 32, (y + maxY) / 32, (z + maxZ) / 32], index * 3)
            blockSizes.set([scale.x, scale.y, scale.z], index * 3)
            draw.setMatrixAt(index++, matrix)
            bounds.expandByPoint(corner.set(px + x / 16, py + y / 16, pz + z / 16))
            bounds.expandByPoint(corner.set(px + maxX / 16, py + maxY / 16, pz + maxZ / 16))
          }
        }
        draw.instanceMatrix.needsUpdate = true
        draw.computeBoundingSphere()
        view.model.add(draw)
      }
      for (const mesh of meshes) {
        if (!mesh.faces?.length || !mesh.positions.length) continue
        const geometry = exactGeometry(mesh.faces)
        const draw = new THREE.InstancedMesh(geometry, surfaceMaterials, mesh.positions.length)
        mesh.positions.forEach(([x, y, z], index) => {
          draw.setMatrixAt(index, matrix.makeTranslation(x, y, z))
          bounds.union(geometry.boundingBox.clone().translate(corner.set(x, y, z)))
        })
        draw.instanceMatrix.needsUpdate = true
        draw.computeBoundingSphere()
        view.model.add(draw)
      }
      if (catalog.has(material.split('[')[0])) catalog.resolve(material).then(async resolved => {
        if (!live) return
        if (resolved.missing.length || resolved.warning) setTextureWarning(resolved.warning || `Fehlende Texturen: ${resolved.missing.join(', ')}`)
        const images=await Promise.all(resolved.faces.map(loadImage))
        if(!live)return
        const textureByUrl = new Map()
        resolved.faces.forEach((url, face) => {
          if (!url) return
          if(!images[face]){
            setTextureWarning('Eine Textur konnte nicht geladen werden. Ihre Materialfarbe bleibt sichtbar.')
            return
          }
          const surface = surfaceMaterials[face]
          let texture = textureByUrl.get(url)
          if (!texture) {
            texture = blockTexture(images[face],catalog.animated(url))
            textureByUrl.set(url, texture)
          }
          surface.map = texture; surface.color.set('#ffffff'); surface.needsUpdate = true
        })
        view.render()
      }).catch(error => { if (live) setTextureWarning(error.message) })
    }
    dispose(view.guides)
    view.guides.clear()
    const size = bounds.getSize(new THREE.Vector3())
    const singleBlock = bounds.isEmpty() || (bounds.min.x >= 0 && bounds.min.y >= 0 && bounds.min.z >= 0 && bounds.max.x <= 1 && bounds.max.y <= 1 && bounds.max.z <= 1 && Math.max(size.x, size.y, size.z) <= 1)
    view.guides.userData.reference = null
    view.bounds = blockFrame && singleBlock ? referenceFrame(view.guides) : bounds
    dispose(view.ground); view.ground.clear(); view.ground.userData.bounds = null
    groundCompass(view.ground, view.bounds, !!vehicle)
    if (!view.fitted || view.fitKey!==fitKey || (vehicle&&size.length()>view.fittedSize*1.35)) {
      fit();view.fitKey=fitKey;view.fittedSize=size.length()
    }
    view.render()
    return () => { live = false }
  }, [plan, blockFrame, catalog,fitKey,vehicle])

  const hasDetails = !!details
  return <div className={`viewer-with-sides${hasDetails ? ' has-details' : ''}`}>
    <aside className="preview-hud preview-hud-left" aria-label="3D-Ansichten">
      <div className="preview-sides" role="group" aria-label="Seitenansicht wählen">
        {sides.map(side => <button key={side.id} type="button" aria-pressed={activeSide === side.id}
          aria-label={`Ansicht ${side.label}`} onClick={() => fit(side)}>{side.label}</button>)}
      </div>
      <button type="button" className="fit3d" aria-label="3D einpassen" onClick={() => fit()}>Einpassen</button>
    </aside>
    <div className="viewer" ref={container}
      onPointerDown={e=>{pointer.current=[e.clientX,e.clientY]}}
      onClick={e=>{
        const start=pointer.current
        if(onPick&&start&&viewer.current&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<5)
          pickVehicle(e,viewer.current,onPick)
      }}>
      {!hasDetails && error && <p className="preview-error" role="status">{error}</p>}
      {!hasDetails && !loading && textureWarning && <p className="texture-warning" role="status">{textureWarning}</p>}
    </div>
    {hasDetails && <aside className="preview-hud preview-hud-right" aria-label="3D-Informationen">
      {details}
      {error && <p className="preview-error" role="status">{error}</p>}
      {loading?<p className="preview-meta" role="status">Blockgrafiken werden geladen …</p>:textureWarning && (vehicle?<button className="vehicle-textures" type="button" title={textureWarning}
        onClick={()=>workspace.openPanel('materials')}>Fehlende Ressourcen · Materialien öffnen</button>
        :<p className="texture-warning" role="status">{textureWarning}</p>)}
    </aside>}
  </div>
}

export default function Preview({ mode, document, library, selected, previewMode, onMode, collapsed, onToggle, materials, onDiagnostics, vehicle }) {
  const { catalog } = useWorkspace()
  const [showMaterials,setShowMaterials] = useState(false)
  const runner = useRef(null)
  const sequence = useRef(0)
  const diagnosticsCallback = useRef(onDiagnostics)
  diagnosticsCallback.current = onDiagnostics
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState({})
  const target = previewMode === 'selected' ? selected : ''
  const missingSelection = previewMode === 'selected' && !selected
  const blockFrame = mode === 'form' || document.graph.nodes.some(node=>node.resultType==='COPYCAT') && previewMode==='graph' || (previewMode === 'selected' && document.graph.nodes.find(node => node.id === selected)?.kind?.startsWith('COPYCAT'))
  const latest = useRef(document)
  latest.current = document
  useEffect(() => { setResult({}) }, [mode, target, previewMode])
  const content = useMemo(() => JSON.stringify({
    ...document, graph: { ...document.graph, nodes: document.graph.nodes.map(({ x, y, ...node }) => node) }
  }), [document])
  useEffect(() => {
    if(vehicle)return
    const instance = createPreviewRunner(() => new Worker(new URL('./preview.worker.js', import.meta.url), { type: 'module' }), data => {
      if (data.id !== sequence.current) return
      diagnosticsCallback.current?.(data.diagnostics || [])
      setResult(previous => data.error ? { ...previous, error: data.error, pending: false } : data)
    })
    runner.current = instance
    return () => { instance.dispose(); if (runner.current === instance) runner.current = null }
  }, [!!vehicle])

  useEffect(() => {
    if(vehicle)return
    const id = ++sequence.current
    runner.current?.cancel()
    if (missingSelection) {
      setResult({ error: 'Wähle einen Knoten im Graphen aus.', pending: false })
      return
    }
    const timer = setTimeout(() => {
      setResult(previous => ({ ...previous, pending: true, error: '' }))
      runner.current?.submit({ id, mode, document: latest.current, library, selected: target, materials,viewKey:`${mode}:${document.id || document.graph.nodes.find(node=>node.resultType)?.id || document.name || "graph"}:${target}` })
    }, 130)
    return () => clearTimeout(timer)
  }, [mode, content, library, target, missingSelection, materials, retry, !!vehicle])


  const noun = mode === 'building' ? 'Platzierungen' : 'Rasterzellen'
  const texturedPlan = useMemo(() => result.plan && mode === 'form' ? { ...result.plan, meshes: result.plan.meshes.map(mesh => ({ ...mesh, material: materials[mesh.material] || mesh.material })) } : result.plan, [result.plan, mode, materials])
  return <section className="preview-panel" aria-label="Gebäude- und Formvorschau">
    <div className="panel-heading"><span>3D-Vorschau</span><div className="button-row">
      <div className="preview-target-switch" role="group" aria-label="Vorschauziel">
        {[['graph', 'Graph'], ['selected', 'Selektiert']].map(([value, label]) =>
          <button key={value} type="button" aria-pressed={previewMode === value}
            onClick={() => onMode(value)}>{label}</button>)}
      </div>
      <button type="button" aria-expanded={!collapsed} aria-controls={`${mode}-preview`} aria-label={collapsed ? '3D-Vorschau ausklappen' : '3D-Vorschau einklappen'} onClick={onToggle}>{collapsed ? '▸' : '▾'}</button>
    </div></div>
    <div id={`${mode}-preview`} className="preview-body" hidden={collapsed}>
    <Viewer plan={vehicle?null:texturedPlan} vehicle={vehicle?.scene} onPick={vehicle?.pick}
      fitKey={vehicle?.fitKey??result.viewKey} blockFrame={!vehicle&&blockFrame} catalog={catalog} details={<>
    {vehicle?vehicle.details:<>
    <div className="preview-meta" role="status">
      {result.error ? <><strong>{result.plan ? 'Letzter gültiger Stand' : 'Vorschau wartet auf einen gültigen Graphen'}</strong><br />{result.error}</>
        : result.pending ? 'Vorschau wird berechnet …'
          : result.plan ? <>{result.plan.count.toLocaleString('de-DE')} {noun} · {result.plan.raw.toLocaleString('de-DE')} Zinkeinheiten</>
            : 'Vorschau wird geladen …'}
    </div>
    {result.error && <button type="button" onClick={() => setRetry(value => value + 1)}>Vorschau neu laden</button>}
    {result.plan?.value && <p className="preview-meta">{result.plan.value}</p>}
    {result.plan?.warnings?.map((warning, index) => <p className="preview-meta" key={index}>{warning}</p>)}
    </>}
    <div className="axis-legend" aria-label="Koordinatenachsen"><span style={{color:axisColors.x}}>West (−X) · Ost (+X)</span><span style={{color:axisColors.y}}>Unten (−Y) · Oben (+Y)</span><span style={{color:axisColors.z}}>Nord (−Z) · Süd (+Z)</span>
      {!vehicle&&blockFrame && <span>Rahmen: 16 hB · lange Marke: 8 hB · kurze Marken: 4 / 12 hB</span>}</div>
    <p className="preview-meta">Ziel: <strong>{previewMode === 'selected' ? 'Selektiert' : 'Graph'}</strong></p>
    {vehicle?<button type="button" onClick={vehicle.exportFile}>Materialbedarf …</button>
      :<button type="button" disabled={!result.plan || result.pending || Boolean(result.error)} onClick={() => setShowMaterials(true)}>Materialbedarf …</button>}
    </>} />
    </div>
    {showMaterials && result.plan && !result.pending && !result.error && <MaterialDialog plan={result.plan} target={previewMode === 'selected' ? 'Selektiert' : 'Graph'} onClose={() => setShowMaterials(false)} />}
  </section>
}
