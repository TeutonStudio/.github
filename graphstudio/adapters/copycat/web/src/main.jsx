import {isLuaProjectName} from './lua-project-model.js'
import {AeroworksLibrary,AeroworksExample} from './AeroworksLibrary.jsx'
import {graphPack,zipGraphPack} from './graph-pack.js'
import {genericCall} from './cc-catalog.js'
import { setGeometryConditionMode } from './geometry-condition.js'
import { GraphNameForm } from './GraphNameForm.jsx'
import { Modal } from './Modal.jsx'
import {sameSource} from './reference-sources.js'
import {availableVersions,referenceAt,resolveReference,workingEntry} from './reference-navigation.js'
import sharedCountExample from './examples/shared-count.json'
import {isScript,checkDiagnostics,isProgram,isSublevel,selectSublevel,hasScriptPort,isStudio,exportGeometry,compileStudio} from './studio-graph.js'
import {freezeLuaSources,isLuaSyntax,luaDraftResolver} from './lua-syntax.js'
import {LuaNodeSearch} from './LuaNodeSearch.jsx'
import {LuaPreview,downloadLua} from './LuaPreview.jsx'
import {retainsRoofEdgeSource} from './roof-edge-settings.js'
import {DormerProvider,DormerPlacementPanel} from './Dormers.jsx'
import {dormerHost} from './dormer-placement.js'
import {referenceVersions} from './reference-versions.js'
import { nodeChoiceMeta } from './choice-icons.js'
import { IconSelect } from './IconSelect.jsx'
import {changeOperator} from './operators.js'
import {OperatorFields} from './OperatorChoice.jsx'
import {acceptsValue} from './value-compatibility.js'
import {configureDocument} from './node-controls.js'
import { selectNodes,clickNodes } from './selection.js'
import { groupViews,viewWires,moveViewNodes,resolveViewConnection,insertSavedReference,splitVector } from './reference-groups.js'
import { CopycatTransforms } from './CopycatTransforms.jsx'
import { FileDialog, JsonDialog } from './FileDialog.jsx'
import { appendVersion, identityOf, documentName, renameDocument, availableDocumentName } from './documents.js'
import { duplicateNodes, insertFormReference, savedReferences, viewLayout, versionResources } from './studio-actions.js'
import { portStyle, portStyles } from './port-styles.js'
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Background, Controls, MiniMap, useUpdateNodeInternals } from '@xyflow/react'
import { GraphCanvas } from './GraphCanvas.jsx'
import {useVehicleGraph} from './sublevel/Designer.jsx'
import {BlockNode} from './sublevel/BlockNode.jsx'
import {vehicleEntries,isPart,resultHandle,removeCardSources} from './sublevel/workbench.js'
import {connectCount} from './sublevel/card-wiring.js'
import {trackRowCard} from './sublevel/examples.js'
import '@xyflow/react/dist/style.css'
import { graphParameters,orderGraphParameters,editNativeGroup, previewGraph, adaptRectangles, newNode, starterBuilding } from './studio-engine.mjs'
import { promoteNumbers, applyWires, connections, formGroups, inspect, editNode, model, position, protectedNode, readGraph, replaceNodes, validateLibrary, writeGraph } from './model.js'
import { NativeDocumentFields } from './NativeFields.jsx'
import { DocumentFields, Field, names, NodeFields, portName } from './Inspector.jsx'
import './style.css'
import { SplitHandle } from './SplitHandle.jsx'
import { SidePanels } from './SidePanels.jsx'
import { ArrangementPanel } from './ArrangementGrid.jsx'
import { authoringBuildingNode } from './studio-engine.mjs'
import { Workspace, useWorkspace } from './Workspace.jsx'
import { draftFingerprint } from './version-groups.js'
import { loadBuildingCopycat, loadFormCopycatWithMaterials } from './copycat-library.js'
import { applyCopycatOption } from './copycat-selection.js'
import { insertNodeGroup, mergeLibraries, saveNodeGroup } from './node-groups.js'
import baseLibrary from '../../examples/library.json'
import formExample from '../../examples/nodegraph-form.json'
import formRotation from '../../examples/nodegraph-rotation-xor.json'
import formMaterials from '../../examples/nodegraph-material-groups.json'
import buildingExample from '../../examples/building-graph.json'
import buildingAssembly from '../../examples/building-graph-assembly.json'
import buildingBasements from '../../examples/building-graph-basements.json'
import buildingRotationSegment from '../../examples/building-rotation-segment.json'
import buildingRoofPeak from '../../examples/building-roof-peak.json'
import buildingRoofEave from '../../examples/building-roof-eave.json'

import { cardResult,cardTypeLabel } from './card-types.js'
import { newCard, openCard, selectionCard, graphCardEntry, copycatCardEntry } from './cards.js'
import { AreaPreview } from './AreaPreview.jsx'

// Keep the picker in the main bundle: switching dialogs must not depend on a stale deployment chunk.
import CopycatPicker from './CopycatPicker.jsx'
import { SelectionBoundary } from './SelectionBoundary.jsx'
import { NodeDialog } from './NodeDialog.jsx'
import { NodeAppearance } from './NodeAppearance.jsx'
import {operatorFamily,switchOperator} from './operator-families.js'
import { miniMapNodeColor } from './node-catalog.js'
const Preview = lazy(() => import('./Preview.jsx'))
const LuaProject = lazy(() => import('./LuaProject.jsx').then(module=>({default:module.LuaProject})))
const LuaProjectEntry = lazy(() => import('./LuaProjectEntry.jsx').then(module=>({default:module.LuaProjectEntry})))
const wiki = 'https://github.com/TeutonStudio/copycat-architect/wiki'
const examples = {
  form: [
    ['Aussparung', formExample], ['Rotation und Differenz', formRotation], ['Materialgruppen', formMaterials]
  ],
  building: [
    ['Aussparung',formExample], ['Rotation und Differenz',formRotation], ['Materialgruppen',formMaterials], ['Gebäude aus Copycats', buildingAssembly], ['Rotationssegment · Säule', buildingRotationSegment], ['Dachspitze bei ungerader Breite', buildingRoofPeak], ['Dachendkante parallel zum First', buildingRoofEave], ['L-förmiges Gebäude', buildingExample], ['Gebäude mit Kellern', buildingBasements], ['Gemeinsame Anzahl · Segment und Lua',sharedCountExample],
    ['Kettenradreihe · Sublevel',trackRowCard()]
  ]
}
const query = new URLSearchParams(window.location.search)
// Legacy editor URLs intentionally use the same graph workspace.

function DiagramNode({id,data,selected}) {
  const updateInternals = useUpdateNodeInternals()
  const signature = data.ports.map(port => `${port.id}:${port.source || ''}`).join('|')+';'+(data.outputs || []).map(output=>output.id).join('|')
  useEffect(() => updateInternals(id), [id, signature, updateInternals])
  return <NodeAppearance data={data} selected={selected} />
}

const nodeTypes = { architect: memo(DiagramNode), part: BlockNode }
const noKinds=[]
const edgeStyle = { stroke: '#8daeb1', strokeWidth: 1.7 }

function useHistory(initial) {
  const [state, setState] = useState(() => ({ current: typeof initial === 'function' ? initial() : initial, past: [], future: [] }))
  const push = next => setState(({ current, past }) => ({
    current: next, past: [...past.slice(-49), current], future: []
  }))
  const undo = () => setState(state => state.past.length ? {
    current: state.past.at(-1), past: state.past.slice(0, -1), future: [state.current, ...state.future]
  } : state)
  const redo = () => setState(state => state.future.length ? {
    current: state.future[0], past: [...state.past, state.current], future: state.future.slice(1)
  } : state)
  const reset = next => {
    const current=structuredClone(next)
    setState({current,past:[],future:[]})
    return current
  }
  return { ...state, push, undo, redo, restore:setState, reset }
}

function downloadJson(document, mode) {
  const name = (document.name ?? 'copycat').normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'copycat'
  const url = URL.createObjectURL(new Blob([JSON.stringify(document) + '\n'], { type: 'application/json' }))
  const link = window.document.createElement('a')
  link.href = url
  link.download = `${name}-${mode}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}


function Studio({ mode, active, project, importedEntry }) {
  const { data: savedData, update: updateWorkspace, removedEntry } = useWorkspace()
  const requestedScript=new URLSearchParams(location.search).get('scriptId')
  const requested=savedData.graphs.find(e=>e.legacyScriptKey===requestedScript)
  const draft = importedEntry
    ? savedData.drafts[mode+':'+importedEntry.documentId] || {...importedEntry,fileIdentity:importedEntry.documentId}
    : requested || savedData.drafts.graph || savedData.drafts[mode] || savedData.drafts.form
  const history = useHistory(() => {
    if(draft)return openCard(draft,baseLibrary).document
    const card=newCard()
    return mode==='building'&&new URLSearchParams(location.search).get('result')==='sublevel'?selectSublevel(card):card
  })
  const skippedAutosaves=useRef(null)
  const handledRemoval=useRef(removedEntry)
  const [fileIdentity,setFileIdentity] = useState(draft?.fileIdentity || null)
  const [draftIdentity,setDraftIdentity] = useState(draft?.fileIdentity || null)
  const [externalVersion,setExternalVersion] = useState(null)
  const knownSources=useRef(new Map(importedEntry?[[importedEntry.id,importedEntry]]:[])), sessions=useRef(new Map())
  const importedProject=useRef(project)
  const requestedReference=useRef(null)
  const [ancestors,setAncestors]=useState([]), [viewport,setViewport]=useState(null)
  const [viewVersion,setViewVersion] = useState(null), [versionLayouts,setVersionLayouts] = useState({})
  const [draftLibrary,setLibrary] = useState(() => draft ? openCard(draft,baseLibrary).library : baseLibrary)
  const [draftMaterials,setMaterials] = useState(draft?.materials ?? {})
  if (!skippedAutosaves.current) {
    skippedAutosaves.current=new WeakMap()
    if (!draft) skippedAutosaves.current.set(history.current,{draftLibrary,draftMaterials,draftIdentity})
  }
  const rawViewedEntry = externalVersion?.id===viewVersion ? externalVersion : [...savedData.graphs.map(e=>({...e,collection:"graphs"})),...savedData.nodeGroups.map(e=>({...e,collection:"nodeGroups"}))].find(entry => entry.id === viewVersion)
  const viewedEntry = useMemo(()=>rawViewedEntry?graphCardEntry(rawViewedEntry,baseLibrary):null,[JSON.stringify(rawViewedEntry)])
  const readOnly = Boolean(viewedEntry)
  const document = useMemo(() => viewedEntry ? {...viewLayout(readGraph(viewedEntry.document,mode),versionLayouts[viewedEntry.id]),name:documentName(savedData,fileIdentity,viewedEntry.name)} : {...history.current,name:documentName(savedData,draftIdentity,history.current.name)},[viewedEntry,versionLayouts,history.current,mode,savedData.documentNames,savedData.graphs,savedData.nodeGroups,fileIdentity,draftIdentity])
  const luaSource=document.studio?.luaSource
  const resolveLuaDraft=useMemo(()=>readOnly ? undefined : luaDraftResolver(Object.values(savedData.drafts)),
    [readOnly,savedData.drafts])
  const {library,materials} = versionResources(viewedEntry,draftLibrary,draftMaterials,baseLibrary)
  const knownVersions=[...(viewedEntry?[viewedEntry]:[]),...availableVersions(document,library,savedData),...knownSources.current.values()]
  const versions=[...new Map(knownVersions.filter(entry=>identityOf(entry)===fileIdentity).reverse().map(entry=>[entry.version || 1,entry])).values()].sort((a,b)=>(a.version || 1)-(b.version || 1))
  useEffect(()=>{if(viewVersion && !viewedEntry) {setViewVersion(null);setFileIdentity(draftIdentity)}},[viewVersion,viewedEntry,draftIdentity])
  const [renaming,setRenaming] = useState(false), [groupName,setGroupName] = useState('Neue Gruppe')
  // A source change also changes material mappings and library snapshots.
  const historyContext = useRef(new WeakMap())
  const [selectedIds, setSelectedIds] = useState([])
  const [saveCopy, setSaveCopy] = useState(false)
  const pickerOrigin=useRef(null)
  const [referenceDialog,setReferenceDialog]=useState(false),[referenceTarget,setReferenceTarget]=useState(null),[groupPreview,setGroupPreview]=useState({})
  const [fileDialog,setFileDialog] = useState(false), [jsonDialog,setJsonDialog] = useState(false)
  const [contextMenu,setContextMenu] = useState(null)
  const [previewDiagnostics,setDiagnostics] = useState([])
  const argumentErrors=useMemo(()=>checkDiagnostics(document,library),[document,library])
  const diagnostics=useMemo(()=>[...argumentErrors,...previewDiagnostics],[argumentErrors,previewDiagnostics])
  const argumentError=argumentErrors.find(d=>d.blocking)?.message
  const [selected, setSelected] = useState(null)
  const [selectedWire, setSelectedWire] = useState(null)
  const [message, setMessage] = useState(null)
  const [flow, setFlow] = useState(null)
  const [nodeDialog, setNodeDialog] = useState(false)
  const [showCallables,setShowCallables] = useState(false)
  const [callableQuery,setCallableQuery] = useState('')
  const [packing,setPacking] = useState(false)
  const [workspace, setWorkspace] = useState(0)
  const [graphShare, setGraphShare] = useState(68)
  const [arrangementCollapsed,setArrangementCollapsed] = useState(false)
  const [arrangementDraft,setArrangementDraft] = useState(null)
  const [previewCollapsed, setPreviewCollapsed] = useState(false)
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false)
  const [previewMode, setPreviewMode] = useState('graph')
  const [copycatPicker, setCopycatPicker] = useState(null)
  const graphInput = useRef(null)
  const libraryInput = useRef(null)
  const copycatInput = useRef(null)
  const canvas = useRef(null)
  const sessionKey=(identity,version)=>`${identity || '_new'}@${version || 'work'}`
  const snapshot=()=>({history:{current:history.current,past:history.past,future:history.future},fileIdentity,draftIdentity,viewVersion,viewedEntry,draftLibrary,draftMaterials,versionLayouts,selected,selectedIds,selectedWire,groupPreview,previewMode,graphShare,arrangementCollapsed,previewCollapsed,inspectorCollapsed,viewport:flow?.getViewport() || viewport,name:document.name})
  const remember=()=>{
    const state=snapshot()
    sessions.current.set(sessionKey(fileIdentity,viewedEntry?.version),state)
    for(const entry of knownVersions) if(identityOf(entry)&&entry.document) knownSources.current.set(`${identityOf(entry)}@${entry.version || 1}`,entry)
    return state
  }
  const clearNavigationDialogs=()=>{requestedReference.current=null;setContextMenu(null);setNodeDialog(false);setReferenceDialog(false);setCopycatPicker(null);setFileDialog(false);setSaveCopy(false);setRenaming(false);setMessage(null);setDiagnostics([]);setArrangementDraft(null)}
  const restoreSession=state=>{
    history.restore(state.history);setFileIdentity(state.fileIdentity);setDraftIdentity(state.draftIdentity)
    setViewVersion(state.viewVersion);setExternalVersion(state.viewedEntry);setLibrary(state.draftLibrary);setMaterials(state.draftMaterials);setVersionLayouts(state.versionLayouts)
    setSelected(state.selected);setSelectedIds(state.selectedIds);setSelectedWire(state.selectedWire);setGroupPreview(state.groupPreview);setPreviewMode(state.previewMode)
    setGraphShare(state.graphShare);setArrangementCollapsed(state.arrangementCollapsed);setPreviewCollapsed(state.previewCollapsed);setInspectorCollapsed(state.inspectorCollapsed)
    setViewport(state.viewport);setFlow(null);setWorkspace(key=>key+1);clearNavigationDialogs()
  }
  const loadVersion=entry=>{
    const cached=sessions.current.get(sessionKey(identityOf(entry),entry.version || 1))
    if(cached) {if(!sameSource({document:cached.viewedEntry.document},{document:graphCardEntry(entry,baseLibrary).document}))throw new Error('Widersprüchliche Quellen für dieselbe Graphversion.');restoreSession(cached);return}
    const opened=graphCardEntry(entry,baseLibrary)
    history.reset(opened.document);setLibrary(opened.library);setMaterials(opened.materials)
    setFileIdentity(identityOf(entry));setDraftIdentity(identityOf(entry));setExternalVersion(opened);setViewVersion(opened.id)
    setSelected(null);setSelectedIds([]);setSelectedWire(null);setGroupPreview({});setPreviewMode('graph');setViewport(null);setFlow(null);setWorkspace(key=>key+1);clearNavigationDialogs()
  }
  const returnTo=index=>{remember();restoreSession(ancestors[index]);setAncestors(ancestors.slice(0,index))}
  const loadLuaDraft=entry=>{
    const identity=identityOf(entry)
    const cached=sessions.current.get(sessionKey(identity))
    if(cached) {restoreSession(cached);return}
    const opened=workingEntry(savedData,identity,[...knownVersions,entry],baseLibrary)
    history.reset(opened.document);setLibrary(opened.library);setMaterials(opened.materials)
    setFileIdentity(identity);setDraftIdentity(identity);setViewVersion(null);setExternalVersion(null)
    setSelected(null);setSelectedIds([]);setSelectedWire(null);setGroupPreview({});setPreviewMode('graph')
    setViewport(null);setFlow(null);setWorkspace(key=>key+1);clearNavigationDialogs()
  }
  const followReference=(target,edit=false)=>{
    if(edit) {
      const identity=identityOf(target)
      if(fileIdentity===identity && !readOnly)return
      const previous=ancestors.findIndex(state=>state.fileIdentity===identity && !state.viewedEntry)
      if(previous>=0){returnTo(previous);return}
      const parent=remember()
      knownSources.current.set(target.id,target)
      setAncestors([...ancestors,parent]);loadLuaDraft(target)
      return
    }
    if(fileIdentity===identityOf(target) && viewedEntry?.version===target.version) return
    const existing=ancestors.findIndex(state=>state.fileIdentity===identityOf(target) && state.viewedEntry?.version===target.version)
    if(existing>=0) {returnTo(existing);return}
    const parent=remember()
    knownSources.current.set(`${identityOf(target)}@${target.version}`,target)
    for(const entry of availableVersions(target.document,target.library,savedData)) if(entry.document) knownSources.current.set(`${identityOf(entry)}@${entry.version || 1}`,entry)
    setAncestors([...ancestors,parent]);loadVersion(target)
  }
  const openReference=id=>{
    const reference=referenceAt(document,id,library)
    if(reference?.collection!=='luaProject') {
      transact(()=>followReference(resolveReference(document,id,library,savedData)))
      return
    }
    const token=Symbol()
    requestedReference.current=token
    Promise.all([import('./LuaProjectEntry.jsx'),import('./lua-project-editor.js'),import('./lua-project-model.js')])
      .then(async ([{luaProjectEntry},{createLuaEditorProject},{loadLuaProject}])=>{
        if(importedProject.current?.project.revision!==reference.revision) {
          importedProject.current=createLuaEditorProject(await loadLuaProject(reference.projectSlug || luaSource?.projectSlug || query.get('luaProject') || undefined))
        }
        if(requestedReference.current!==token)return
        transact(()=>{
          const source=importedProject.current.fromReference(reference)
          if(!source)throw new Error('Die genaue importierte Lua-Definition fehlt.')
          followReference(luaProjectEntry(source),!readOnly)
        })
      })
      .catch(error=>{if(requestedReference.current===token)setMessage({error:true,text:error.message})})
  }
  const entries = useMemo(() => inspect(mode, document), [mode, document])
  const wires = useMemo(() => connections(entries), [entries])
  const foldedGroups=useMemo(()=>groupViews(document,entries),[document,entries])
  const selectedGroup=foldedGroups.find(group=>group.id===selected)
  const geometryCondition=selectedGroup?.presentation==='geometryCondition' ? selectedGroup : null
  const hiddenConditionBranches=new Set(foldedGroups.filter(group=>group.presentation==='geometryCondition').flatMap(group=>group.nodes.slice(1)))
  const current = entries.find(({ node }) => node.id === (selectedGroup ? groupPreview[selectedGroup.id] || selectedGroup.previewId : selected))
  const resultNode = entries.find(({node})=>node.id===cardResult(document).id)
  const visibleNode = current ?? resultNode
  const editableCondition=mode==='building' && visibleNode.node.kind==='CONDITIONAL'
    && (!selectedGroup || geometryCondition)
  const extraConditionConnected=geometryCondition && [2,3,4].some(index=>geometryCondition.ports[index].source)
  const kinds = useMemo(()=>luaSource ? model.building.filter(kind=>isLuaSyntax({kind})) : mode === 'form' ? model.form.map(type => type.kind).filter(kind => kind !== 'OUTPUT' && !['POSITION_Y','POSITION_Z'].includes(kind)) : model.building.filter(kind => !isLuaSyntax({kind}) && !['RESULT','POSITION_Y','POSITION_Z'].includes(kind) && !(model.building.includes('SERVICE_SHAFT_SEGMENT') && ['SERVICE_SHAFT','ELEVATOR_SHAFT'].includes(kind)) && !(model.directAreas && ['SEGMENT_LAYOUT','ROOM_GEOMETRY','ROOF_LEVEL','ROOF_LAYOUT'].includes(kind))),[luaSource,mode])
  const edgeId = ({ target, port }) => `${target}/${port}`
  // A Lua-only program still serializes the building schema's default wall.
  const hideEmptyWall = luaSource || (isSublevel(cardResult(document))&&!wires.some(w=>w.source==='empty_wall')) || (isProgram(cardResult(document)) &&
    document.graph.nodes.every(n=>n.id==='empty_wall'||isScript(n)||hasScriptPort(n)))
  const nodePresentation = useMemo(() => {
    const parameters=mode==='building'?graphParameters(document):[]
    const hidden=new Set(foldedGroups.flatMap(group=>group.nodes))
    if(hideEmptyWall)hidden.add('empty_wall')
    const ordinary=entries.filter(data=>!hidden.has(data.node.id)).map(data=>({
      id:data.node.id,type:'architect',data:{...data,node:data.node.kind==='COPYCAT'&&referenceAt(document,data.node.id,library)?{...data.node,kind:'GRAPH_REFERENCE'}:data.node,mode,parameters:data.node.id===resultNode.node.id?parameters:[],onParameterOrder:readOnly?undefined:order=>transact(()=>commit({...document,graph:orderGraphParameters(document,order)})),onInputOrder:readOnly?undefined:order=>transact(()=>commit(configureDocument(mode,document,data.node.id,'$inputOrder',order))),onControl:readOnly?undefined:(path,value)=>transact(()=>{
        commit(configureDocument(mode,document,data.node.id,path,value))
      }),onOperation:readOnly?undefined:kind=>model.operators?.[data.node.kind]?transact(()=>commit(changeOperator(mode,document,data.node.id,kind))):changeOperation(data.node.id,kind),reference:referenceAt(document,data.node.id,library),diagnostic:diagnostics.find(item=>item.nodeId===data.node.id)?.message,hasOutput:data.hasOutput!==false && data.node.id!==resultNode.node.id && data.outputType!=='LUA_LINK',groupName:document.graph.nodeGroups?.find(group=>group.nodes.includes(data.node.id))?.name},position:{x:data.node.x,y:data.node.y}
    }))
    const grouped=foldedGroups.map(group=>({id:group.id,type:'architect',position:group.position,data:{node:{id:group.id,kind:group.presentation==='geometryCondition'?'CONDITIONAL':group.presentation==='vectorSplit'?'VECTOR_SPLIT':'REFERENCE',name:group.name},conditionExpanded:group.presentation==='geometryCondition',mode,onOperation:group.presentation==='vectorSplit'&&!readOnly?kind=>changeOperation(group.id,kind):undefined,ports:group.ports.map(port=>({...port,name:port.name || portName({...port,id:port.targetPort},entries.find(e=>e.node.id===port.targetNode).node)})),outputs:group.outputs,outputType:group.outputs[0]?.type,hasOutput:group.outputs.length>0,reference:group.libraryReference,diagnostic:diagnostics.find(item=>group.nodes.includes(item.nodeId))?.message}}))
    return [...ordinary,...grouped]
  },[entries,document,foldedGroups,diagnostics,readOnly,mode,library,hideEmptyWall])
  const nodes = useMemo(() => {
    const selected = new Set(selectedIds)
    return nodePresentation.map(node => ({...node,selected:selected.has(node.id)}))
  }, [nodePresentation,selectedIds])
  const onNodesChange = useCallback(changes => {
    setSelectedIds(previous => selectNodes(previous,changes))
  }, [])
  const edges = useMemo(() => viewWires(wires,foldedGroups).map(wire => ({
    id: edgeId(wire), source: wire.viewSource, sourceHandle: wire.sourceHandle, target: wire.viewTarget, targetHandle: wire.targetHandle,
    style: wire.source === 'empty_wall' ? { ...edgeStyle, opacity: 0.38 } : edgeStyle,
    selected: edgeId(wire) === selectedWire
  })), [wires, foldedGroups, selectedWire])

  const transact = callback => {
    try {
      setMessage(null)
      callback()
    } catch (error) {
      setMessage({ error: true, text: error.message || String(error) })
    }
  }
  const commit = (next, { reportRemovedWires=true }={}) => {
    if (readOnly) throw new Error('Gespeicherte Version: nur Betrachten. Zum Bearbeiten Unversioniert wählen.')
    const nextEntries=inspect(mode,next),nextWires=connections(nextEntries)
    if(next.studio?.sublevel){
      const deleted=new Set(entries.filter(e=>!nextEntries.some(v=>v.node.id===e.node.id)).map(e=>e.node.id))
      if(deleted.size){
        const project=structuredClone(next.studio.sublevel)
        removeCardSources(project,deleted)
        next=withVehicle(next,project)
      }
    }
    const removed=wires.filter(wire=>!retainsRoofEdgeSource(next,wire)&&!nextWires.some(w=>w.source===wire.source&&w.target===wire.target&&w.port===wire.port)&&nextEntries.some(e=>e.node.id===wire.source))
    if(reportRemovedWires && removed.length)setMessage({text:`${removed.length} inkompatible Verbindung${removed.length===1?' wurde':'en wurden'} wegen des Typwechsels getrennt. Rückgängig stellt sie wieder her.`})
    if (next.name !== document.name) next = {...next, name: persistGraphName(next.name)}
    if (JSON.stringify(next) !== JSON.stringify(document)) {
      historyContext.current.set(history.current, { library, materials })
      // Reopening the same example must create a distinct history entry.
      history.push(structuredClone(next))
    }
  }
  const withVehicle=(doc,project)=>({...doc,studio:{schema:1,...doc.studio,sublevel:project}})
  const selectPart=value=>{
    const ids=Array.isArray(value)?value:value?[value]:[]
    setSelectedIds(ids);setSelected(ids.at(-1)||null);setSelectedWire(null);setContextMenu(null)
  }
  const vehicle=useVehicleGraph({data:savedData,document,library,resolve:resolveLuaDraft,readOnly,
    selectedIds,select:selectPart,flow,canvas,previewMode,workspace,entries,foldedGroups,argumentErrors,
    change:project=>{
      setMessage(null)
      commit(withVehicle(document.studio?.sublevel?document:selectSublevel(document),project))
    }})
  const activeError=message?.error?message.text:argumentError||(vehicle.visible&&vehicle.invalid?vehicle.status:null)
  const wireSources=vehicle.counts.length?[...entries,...vehicle.counts]:entries
  const vehicleEdge=vehicle.edges.find(e=>e.id===selectedWire)
  const showParts=vehicle.visible||vehicle.nodes.length>0
  const projectedNodes=vehicle.scopeName?vehicle.nodes:!showParts?nodes:[
    ...nodes.map(node=>vehicle.enabled&&node.id===resultNode.node.id?{...node,data:{...node.data,
      ports:[{id:resultHandle,name:'Blöcke',types:['VEHICLE_BLOCK'],source:vehicle.outputs[0]},...node.data.ports]}}:node),
    ...vehicle.nodes]
  const projectedEdges=showParts?[...(vehicle.scopeName?[]:edges),...vehicle.edges.map(e=>({...e,selected:e===vehicleEdge}))]:edges
  const travelHistory = direction => {
    if (readOnly) return
    const next = direction === 'undo' ? history.past.at(-1) : history.future[0]
    if (!next) return
    historyContext.current.set(history.current, { library, materials })
    const context = historyContext.current.get(next)
    if (context) { setLibrary(context.library); setMaterials(context.materials) }
    history[direction]()
    const exists=id=>isPart(id)?vehicle.hasNode(next,id):next.graph.nodes.some(node=>node.id===id)
    setSelectedIds(ids=>ids.filter(exists));setSelected(id=>exists(id)?id:null);setSelectedWire(null)
  }
  const patchNode = patch => transact(() => {
    const { node } = visibleNode
    let updated = { ...document.graph.nodes.find(item => item.id === node.id), ...patch }
    if(visibleNode.node.kind==='RESULT')updated.kind='RESULT'
    commit(editNode(mode, document, updated))
  })
  function changeOperation(id,kind) {transact(()=>commit(switchOperator(mode,document,id,kind)))}
  const setWire = (target, port, source) => transact(() => {
    const rest = wires.filter(wire => wire.target !== target || wire.port !== port)
    commit(applyWires(mode, document, entries, source ? [...rest, { source, target, port }] : rest))
    setSelectedWire(null)
  })
  const memberIds=(selectedIds.length?selectedIds:selected?[selected]:[]).flatMap(id=>foldedGroups.find(group=>group.id===id)?.nodes || [id])
  const editableIds=[...new Set(memberIds)].filter(id=>id!==resultNode.node.id && id!=='empty_wall' && document.graph.nodes.some(node=>node.id===id))
  const removeSelection = () => {
    if(readOnly) return
    if(vehicleEdge){vehicle.disconnect(vehicleEdge);selectPart(null);return}
    if(vehicle.selection.length){
      transact(()=>{
        const removed=new Set(editableIds)
        const next=removed.size?applyWires(mode,document,entries,wires.filter(w=>!removed.has(w.source)&&!removed.has(w.target)),editableIds):document
        commit(withVehicle(next,vehicle.remove()))
        selectPart(null)
      })
      return
    }
    const wire = selectedIds.length < 2 && wires.find(wire => edgeId(wire) === selectedWire)
    if(wire) {const port=foldedGroups.flatMap(group=>group.ports).find(port=>port.targets?.some(target=>target.target===wire.target && target.port===wire.port));if(port) transact(()=>commit(applyWires(mode,document,entries,wires.filter(wire=>!port.targets.some(target=>target.target===wire.target && target.port===wire.port)))));else setWire(wire.target,wire.port,'')}
    else if(editableIds.length) transact(() => {
      const removed=new Set(editableIds)
      commit(applyWires(mode,document,entries,wires.filter(wire=>!removed.has(wire.source) && !removed.has(wire.target)),editableIds))
      setSelected(null);setSelectedIds([]);setSelectedWire(null)
    })
  }
  const resetCard = (raw, pristine=false) => {
    const opened=openCard({document:raw},baseLibrary)
    const current=history.reset(opened.document)
    if (pristine) skippedAutosaves.current.set(current,{draftLibrary:opened.library,draftMaterials:opened.materials,draftIdentity:null})
    setLibrary(opened.library);setMaterials(opened.materials)
    setExternalVersion(null);setViewVersion(null);setViewport(null);setFlow(null);setPreviewMode('graph')
    setFileIdentity(null);setDraftIdentity(null)
    setSelected(null);setSelectedWire(null);setSelectedIds([])
    setWorkspace(key => key + 1)
  }
  const open = raw => {
    remember();setAncestors([]);setFileDialog(false)
    resetCard(raw)
  }

  useEffect(() => {
    if (!removedEntry || handledRemoval.current === removedEntry) return
    handledRemoval.current=removedEntry
    const {identity,draftFingerprints,versionIds}=removedEntry
    const wasRemoved=state=>versionIds.has(state.viewVersion)
      || (identity && (state.fileIdentity===identity || state.draftIdentity===identity))
      || (!state.viewVersion && draftFingerprints.size && draftFingerprints.has(draftFingerprint({
        fileIdentity:state.draftIdentity,document:state.history.current,library:state.draftLibrary,materials:state.draftMaterials
      })))
    for (const [key,state] of sessions.current) if (wasRemoved(state)) sessions.current.delete(key)
    for (const [key,entry] of knownSources.current) {
      if (versionIds.has(entry.id) || (identity && identityOf(entry)===identity)) knownSources.current.delete(key)
    }
    if (versionIds.size) setVersionLayouts(layouts=>Object.fromEntries(Object.entries(layouts).filter(([id])=>!versionIds.has(id))))
    if (wasRemoved({fileIdentity,draftIdentity,viewVersion,history,draftLibrary,draftMaterials})) {
      // The deleted working copy may still be in the current render's autosave effect.
      skippedAutosaves.current.set(history.current,{draftLibrary,draftMaterials,draftIdentity})
      setAncestors([]);setGroupPreview({});setDiagnostics([]);setArrangementDraft(null);setMessage(null)
      setReferenceDialog(false);setReferenceTarget(null);pickerOrigin.current=null
      resetCard(newCard(),true)
    } else {
      setAncestors(states=>states.filter(state=>!wasRemoved(state)))
    }
  }, [removedEntry])

  useEffect(() => {
    const skipped=skippedAutosaves.current.get(history.current)
    if (readOnly || (skipped && skipped.draftLibrary===draftLibrary && skipped.draftMaterials===draftMaterials && skipped.draftIdentity===draftIdentity)) return
    updateWorkspace(data => {
      const previous = data.drafts.graph, document = history.current
      if(previous?.document === document && previous?.library === draftLibrary && previous?.materials === draftMaterials && previous?.fileIdentity === draftIdentity) return data
      const entry={mode,document,library:draftLibrary,materials:draftMaterials,fileIdentity:draftIdentity,references:savedReferences(document)}
      return {...data,drafts:{...data.drafts,graph:entry,[mode]:entry,[`${mode}:${draftIdentity || '_new'}`]:entry}}
    })
  }, [mode, history.current, draftLibrary, draftMaterials, draftIdentity, readOnly])
  const add = (choice,screenPoint) => transact(() => {
    const kind=typeof choice==='string'?choice:choice.kind
    if(!kind||readOnly)return
    if(choice.vehicleKind){
      setNodeDialog(false)
      vehicle.add(choice.vehicleKind,screenPoint&&flow?.screenToFlowPosition(screenPoint))
      return
    }
    if(count>=maxNodes)throw new Error('Knotenlimit der Graphkarte erreicht.')
    setNodeDialog(false)
    const { left, top, width, height } = canvas.current.getBoundingClientRect()
    const center = flow?.screenToFlowPosition(screenPoint || { x: left + width * 0.5, y: top + height * 0.4 }) ?? { x: 50, y: 50 }
    if(!screenPoint&&vehicle.nodes.length){
      const occupied=flow?.getNodes()||[]
      const free=(x,y)=>occupied.every(n=>n.position.x+(n.measured?.width||200)+22<x||x+225<n.position.x||
        n.position.y+(n.measured?.height||150)+22<y||y+260<n.position.y)
      // Prefer a free slot on the input side, preserving manually placed nodes.
      const origin={x:center.x-95,y:center.y-100}
      search: for(let ring=0;ring<=occupied.length;ring++){
        for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
          if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue
          const x=origin.x+i*231,y=origin.y+j*268
          if(free(x,y)){Object.assign(center,{x,y});break search}
        }
      }
    }
    pickerOrigin.current=null
    if(mode==='building' && kind==='COPYCAT') {pickerOrigin.current=center;chooseCopycat(null,true);return}
    if(mode==='building' && kind==='GRAPH_REFERENCE') {pickerOrigin.current=center;setReferenceTarget(null);setReferenceDialog(true);return}
    if(kind==='POSITION_X') {const result=splitVector(mode,document,null,{x:position(center.x),y:position(center.y)});commit(result.document);setSelected(result.nodeId);setSelectedIds([result.nodeId]);return}
    const id = `node_${crypto.randomUUID().slice(0, 13)}`
    const created = newNode(mode === 'building', kind, id, position(center.x), position(center.y), true)
    const node = {...(mode==='building'?authoringBuildingNode(created):created),...(typeof choice==='object'?choice:{}),id,x:position(center.x),y:position(center.y)}
    if(kind==='GROUP_INPUT'&&(!node.name||node.name==='Eingang'))node.name=`Eingang ${document.graph.nodes.filter(n=>n.kind==='GROUP_INPUT').length+1}`
    if (kind === 'INPUT') node.part.group = formGroups(document)[0].id
    const target=operatorFamily(mode,kind)?.id==='numbers'?promoteNumbers(mode,document):document
    commit(replaceNodes(target, [...target.graph.nodes, node]))
    if(!screenPoint&&vehicle.nodes.length)requestAnimationFrame(()=>requestAnimationFrame(()=>flow?.fitView({padding:.15,maxZoom:1.04})))
    setSelected(id)
    if(kind==='AREA') setPreviewMode('selected')
    setSelectedIds([id])
    setSelectedWire(null)
  })
  const onDragStop = (_, node, moved) => {
    const items=moved?.length?moved:[node]
    const parts=items.filter(n=>isPart(n.id))
    const positions=moveViewNodes(document,foldedGroups,items.filter(n=>!isPart(n.id)))
    if(parts.length&&!readOnly){
      transact(()=>{
        const next=Object.keys(positions).length?replaceNodes(document,document.graph.nodes.map(item=>positions[item.id]?{...item,...positions[item.id]}:item)):document
        commit(withVehicle(next,vehicle.move(parts)))
      })
      return
    }
    if(!document.graph.nodes.some(item=>positions[item.id] && (item.x!==positions[item.id].x || item.y!==positions[item.id].y))) return
    if(readOnly) {setVersionLayouts(current=>({...current,[viewedEntry.id]:{...current[viewedEntry.id],...positions}}));return}
    transact(() => commit(replaceNodes(document,document.graph.nodes.map(item=>positions[item.id] ? {...item,...positions[item.id]} : item))))
  }
  const shareCount = c => isPart(c.source)&&c.sourceHandle==='out'&&vehicle.counts.some(e=>e.node.id===c.source)&&
    (!isPart(c.target)||c.targetHandle?.startsWith('arg:'))
  const vehicleWire = c => (isPart(c.source)||isPart(c.target)||c.targetHandle===resultHandle)&&!shareCount(c)
  const compatible = connection => {
    if(vehicleWire(connection))return vehicle.compatible(connection)
    if(isPart(connection.target))return vehicle.nodes.some(n=>n.id===connection.target&&
      n.data.cardPorts.some(p=>p.id===connection.targetHandle))
    const resolved=resolveViewConnection(connection,foldedGroups)
    const targets=resolved.targets || [{target:resolved.target,port:resolved.port}]
    const source=wireSources.find(entry=>entry.node.id===resolved.source)
    return connection.source!==connection.target && targets.length>0 && targets.every(target=>resolved.source!==target.target && acceptsValue(entries.find(entry=>entry.node.id===target.target)?.ports.find(port=>port.id===target.port),source))
  }
  const connectView = connection => transact(()=>{
    if(vehicleWire(connection))return vehicle.connect(connection)
    const resolved=resolveViewConnection(connection,foldedGroups),targets=resolved.targets || [{target:resolved.target,port:resolved.port}]
    if(isPart(connection.source)){
      const {document:next,id}=connectCount(document,connection.source,targets)
      commit(next)
      if(selectedIds.includes(connection.source))selectPart(selectedIds.map(key=>key===connection.source?id:key))
      setSelectedWire(null)
      return
    }
    const rest=wires.filter(wire=>!targets.some(target=>target.target===wire.target && target.port===wire.port))
    const next=resolved.source ? [...rest,...targets.map(target=>({...target,source:resolved.source}))] : rest
    commit(applyWires(mode,document,entries,next));setSelectedWire(null)
  })
  const importFile = async (event, isLibrary) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > 16_000_000) throw new Error('Die JSON-Datei ist größer als 16 MB.')
      const raw = JSON.parse(await file.text())
      if (isLibrary) {
        const imported = validateLibrary(raw)
        setLibrary({ forms: { ...baseLibrary.forms, ...imported.forms }, modules: { ...baseLibrary.modules, ...imported.modules },graphs:{...baseLibrary.graphs,...imported.graphs} })
      }
      else open(raw)
      setMessage({ text: `${file.name} geöffnet` })
    } catch (error) {
      setMessage({ text: error.message, error: true })
    }
  }

  const loadCopycat = (entry, nodeId = visibleNode.node.kind === 'COPYCAT' || visibleNode.node.kind === 'SAVED' ? visibleNode.node.id : undefined) => {
    if (mode === 'building') {
      const result = insertSavedReference({mode,document,library,materials,entry:{...entry,mode:'form',collection:'graphs'},currentIdentity:fileIdentity,targetId:nodeId})
      commit(result.document); setLibrary(result.library); setSelected(result.nodeId)
    } else {
      const result = loadFormCopycatWithMaterials(document, entry, nodeId, materials)
      commit(result.document); setMaterials(result.materials); setSelected(result.nodeId)
    }
  }
  const savedForms = useMemo(() => savedData.graphs.filter(entry => entry.mode === 'form' || cardResult(entry.document)?.resultType==='COPYCAT').flatMap(entry=>{try{return [copycatCardEntry(entry,baseLibrary)]}catch{return []}}), [savedData.graphs])
  const chooseCopycat = (nodeId,basic=false) => {
    if(nodeId) pickerOrigin.current=null
    if(mode==='building') basic=true
    if (readOnly) return
    setFileDialog(false)
    const node = entries.find(entry => entry.node.id === nodeId)?.node
    const initialId = node?.inlinePart ? `base:${node.inlinePart.source}` : node?.kind === 'INPUT' ? `base:${node.part.source}` : node?.kind === 'COPYCAT' ? `library:${node.form}` : null
    setCopycatPicker({ nodeId, initialId: basic && !node?.inlinePart && node?.kind !== 'INPUT' ? null : initialId, initialCategory: basic ? 'basic' : node && node.kind !== 'INPUT' && !node.inlinePart ? 'saved' : 'basic' })
  }
  const applyCopycat = option => {
    if(mode==='building' && option?.kind!=='base') throw new Error('Der Copycat-Knoten bietet nur Grundformen. Für gespeicherte Formen eine Graphreferenz verwenden.')
    const result = applyCopycatOption({ mode, document, library, materials, nodeId: copycatPicker.nodeId, option })
    locatePickerResult(result)
    const next={...result.document,graph:{...result.document.graph,nodes:result.document.graph.nodes.map(node=>{if(node.id !== result.nodeId) return node;const {libraryReference,...copy}=node;return copy})}}
    commit(next)
    setLibrary(result.library); setMaterials(result.materials); setSelected(result.nodeId); setSelectedIds([result.nodeId])
    setSelectedWire(null); setMessage(null)
  }
  const count = entries.length
  const reserved = hideEmptyWall && entries.some(e=>e.node.id==='empty_wall') ? 1 : 0
  const maxNodes = luaSource ? 1024 : mode === 'form' ? model.formNodes : model.buildingNodes
  const arrangementNode=mode==='building' && current && !selectedGroup && (['PATTERN','STOREY'].includes(current.node.kind) || ['SEGMENT_UNION','SEGMENT_INTERSECTION','SEGMENT_DIFFERENCE','SEGMENT_SYMMETRIC_DIFFERENCE','SEGMENT_ROTATE','SEGMENT_MIRROR','SEGMENT_TRANSFORM'].includes(current.node.kind)) ? current.node : null
  useEffect(()=>{if(arrangementNode?.kind==='STOREY')setPreviewMode('selected')},[arrangementNode?.id,arrangementNode?.kind])
  const onArrangementPreview=useCallback(patch=>setArrangementDraft(patch?{id:arrangementNode?.id,patch}:null),[arrangementNode?.id])
  const previewDocument=useMemo(()=>{
    if(!arrangementDraft || arrangementDraft.id!==arrangementNode?.id) return document
    try {return editNode(mode,document,{...arrangementNode,...arrangementDraft.patch})} catch {return document}
  },[document,arrangementDraft,arrangementNode,mode])
  const removableWire=!!vehicleEdge||selectedIds.length<2 && wires.some(wire=>edgeId(wire)===selectedWire)
  const canRemove=!readOnly && (removableWire || editableIds.length>0 || vehicle.selection.length>0)
  const removeLabel=removableWire?'Verbindung trennen':selectedIds.length>1?'Auswahl löschen':selectedGroup?'Referenzknoten löschen':'Knoten löschen'
  const dormerNode=mode==='building'&&!selectedGroup?dormerHost(current?.node || cardResult(document)):null
  const previewSelected = current?.node.id ?? ''
  const areaSource=n=>n?.resultType==='AREA'?(n.kind==='RESULT'?(n.resultMode==='VALUE'?n.resultSource:n.id):n.inputs[0]):n?.kind==='AREA'?n.id:null
  const areaTarget=areaSource(previewMode==='selected'?current?.node:cardResult(document))
  const areaPreviewNode=entries.find(entry=>entry.node.id===areaTarget)?.node
  const scriptCard = isProgram(cardResult(document)) || document.graph.nodes.some(isScript)
  const exportGraphPack = async () => {
    if(packing)return
    setPacking(true)
    try {
      if(luaSource && importedProject.current?.project.revision!==luaSource.revision) {
        const [{createLuaEditorProject},{loadLuaProject}] = await Promise.all([
          import('./lua-project-editor.js'),import('./lua-project-model.js'),
        ])
        importedProject.current = createLuaEditorProject(await loadLuaProject(luaSource.projectSlug || query.get('luaProject') || undefined))
      }
      const entries = graphPack({document,mode,library,workspace:savedData,project:importedProject.current,resolveDraft:resolveLuaDraft})
      const bundle = await zipGraphPack(entries)
      const url = URL.createObjectURL(bundle)
      const link = window.document.createElement('a')
      link.href = url
      link.download = (document.name.replace(/[^\w.-]+/g,'-') || 'projekt') + '.graphpack'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
      setMessage({text:'Graphpaket für CCVisual exportiert.'})
    } catch (error) {
      setMessage({error:true,text:error.message})
    } finally {setPacking(false)}
  }
  const exportJson = () => transact(() => downloadJson(writeGraph(mode, freezeLuaSources(document,resolveLuaDraft)), mode))
  const exportFile = scriptCard ? exportGraphPack : exportJson
  const addCallable = call => {
    setShowCallables(false)
    add({kind:'LUA_ADDON_CALL',name:call.mod ? call.api+'.'+call.method : '',params:structuredClone(call)})
  }
  const callables = savedData.mods.flatMap(mod=>mod.callables || [])
    .filter(call=>[call.api,call.method,call.mod].some(text=>text?.toLowerCase().includes(callableQuery.toLowerCase())))

  const copyJson = async () => {
    try {
      const json = JSON.stringify(exportGeometry(document,library))
      await navigator.clipboard.writeText(json)
      setMessage({ text: 'Minecraft-JSON kopiert. Im passenden Editor im Spiel importieren.' })
    } catch (error) {
      setMessage({ error: true, text: `JSON konnte nicht kopiert werden: ${error.message || String(error)}. Nutze alternativ JSON exportieren.` })
    }
  }
  const duplicate = (withConnections=true) => transact(() => {
    if(vehicle.selection.length){
      if(readOnly)return
      if(editableIds.length)throw Error('Zum Duplizieren die Blockauswahl und die übrigen Knoten getrennt wählen.')
      vehicle.duplicate(withConnections);setContextMenu(null);return
    }
    if (readOnly || !editableIds.length) return
    const copies=editableIds.map(() => crypto.randomUUID())
    const next=duplicateNodes(mode,document,editableIds,copies,withConnections), views=groupViews(next,inspect(mode,next)), owners=new Map(views.flatMap(group=>group.nodes.map(id=>[id,group.id]))), selection=[...new Set(copies.map(id=>owners.get(id) || id))];commit(next);setSelectedIds(selection);setSelected(selection[0]);setContextMenu(null)
  })
  const makeGroup = () => transact(() => {
    if(readOnly || !editableIds.length) return
    commit({...document,graph:editNativeGroup(mode === 'building',document,'create','',groupName,editableIds)})
  })
  const saveGroup = () => transact(() => {
    if(readOnly || !editableIds.length) return
    const entry=selectionCard(mode,document,editableIds,groupName,materials,library)
    const existing=savedData.nodeGroups.find(item=>item.name===entry.name)
    updateWorkspace(data=>({...data,nodeGroups:appendVersion(data.nodeGroups,{...entry,references:savedReferences(entry.document)},existing?identityOf(existing):null)}))
    setMessage({text:'Knotengruppe in der Bibliothek gespeichert.'})
  })
  const save = (value = document.name || 'Graph', asNew = false) => {
    if (readOnly && !asNew) return
    const identity = asNew ? null : fileIdentity
    const documentId = identity || crypto.randomUUID()
    const collection = identity && savedData.nodeGroups.some(e=>identityOf(e)===identity) ? 'nodeGroups' : 'graphs'
    const accepted = updateWorkspace(data => {
      const ownDraft = !asNew && !identity ? data.drafts.graph : undefined
      const currentName = documentName(data, identity, document.name)
      const renamed = identity && value === currentName ? data : renameDocument(data, documentId, value, ownDraft)
      const name = documentName(renamed, documentId, currentName)
      const entry = {
        name, mode, isGroup: document.graph.nodes.some(n => n.kind === 'GROUP_INPUT'),
        document: writeGraph(mode, freezeLuaSources({...document, name},resolveLuaDraft)), library, materials,
        references: savedReferences(document)
      }
      const drafts = {...renamed.drafts}
      // The first version adopts the active draft. Its old alias no longer
      // represents a separate graph. Only remove aliases of that exact draft.
      if (ownDraft) {
        const adopted = {...ownDraft, fileIdentity: documentId}
        for (const [key, draft] of Object.entries(drafts)) {
          if (draft !== ownDraft) continue
          if (key === `${mode}:_new`) delete drafts[key]
          else drafts[key] = adopted
        }
        drafts[`${mode}:${documentId}`] = adopted
      }
      return {...renamed, drafts, [collection]: appendVersion(renamed[collection], entry, documentId, knownVersions)}
    })
    const entry = accepted[collection].at(-1)
    if (readOnly) {
      history.reset({...document, name: entry.name})
      setLibrary(library)
      setMaterials(materials)
      setViewVersion(null)
    }
    setFileIdentity(entry.documentId)
    setDraftIdentity(entry.documentId)
    setSaveCopy(false)
    setMessage({text: `${entry.name} · Version ${entry.version} gespeichert.`})
  }
  const openEntry = entry => transact(() => {
    graphCardEntry(entry,baseLibrary);remember();setAncestors([])
    if(entry.collection==='drafts') {
      const identity=entry.fileIdentity || null,cached=identity?sessions.current.get(sessionKey(identity)):null
      if(cached) {restoreSession(cached);return}
      const opened=openCard(entry,baseLibrary)
      history.reset(opened.document);setLibrary(opened.library);setMaterials(opened.materials)
      setFileIdentity(identity);setDraftIdentity(identity);setViewVersion(null);setExternalVersion(null)
      setSelected(null);setSelectedIds([]);setSelectedWire(null);setViewport(null);setFlow(null);setPreviewMode('graph');setWorkspace(key=>key+1);clearNavigationDialogs()
    } else loadVersion(entry)
  })
  const selectVersion = id => transact(()=>{
    remember()
    if(id) {const entry=versions.find(entry=>entry.id===id);if(entry)loadVersion(entry);return}
    const cached=sessions.current.get(sessionKey(fileIdentity))
    if(cached) {restoreSession(cached);return}
    const opened=workingEntry(savedData,fileIdentity,knownVersions,baseLibrary)
    history.reset(opened.document);setLibrary(opened.library);setMaterials(opened.materials);setDraftIdentity(fileIdentity)
    setViewVersion(null);setExternalVersion(null);setSelected(null);setSelectedIds([]);setSelectedWire(null);setViewport(null);setFlow(null);setPreviewMode('graph');setWorkspace(key=>key+1);clearNavigationDialogs()
  })
  const locatePickerResult = result => {
    const origin=pickerOrigin.current
    if(!origin) return
    const next=result.document
    const groups=groupViews(next,inspect(mode,next))
    const moved=moveViewNodes(next,groups,[{id:result.nodeId,position:origin}])
    result.document=replaceNodes(next,next.graph.nodes.map(node=>moved[node.id]?{...node,...moved[node.id]}:node))
    pickerOrigin.current=null
  }
  const insertReference = (entry,targetId=referenceDialog?referenceTarget:null) => transact(() => {
    if(readOnly) return
    const result=insertSavedReference({mode,document,library,materials,entry,currentIdentity:fileIdentity,targetId})
    locatePickerResult(result)
    commit(result.document);setLibrary(result.library);setMaterials(result.materials);setSelected(result.nodeId);setSelectedIds([result.nodeId]);setSelectedWire(null);setFileDialog(false);setReferenceDialog(false);setReferenceTarget(null);setWorkspace(key=>key+1)
  })
  const splitPosition=()=>transact(()=>{const result=splitVector(mode,document,visibleNode.node.id);commit(result.document);setSelected(result.nodeId);setSelectedIds([result.nodeId])})
  const unpackReference=()=>transact(()=>{commit({...document,graph:{...document.graph,nodeGroups:document.graph.nodeGroups.map(group=>group.id===selectedGroup.id?{...group,libraryReference:null,presentation:null}:group)}});setSelected(null);setSelectedIds([])})
  const persistGraphName = value => {
    let name
    updateWorkspace(data => {
      if (!fileIdentity) {
        name = availableDocumentName(data, value, null, data.drafts.graph)
        return data
      }
      const updated = renameDocument(data, fileIdentity, value)
      name = documentName(updated, fileIdentity)
      return updated
    })
    return name
  }
  const renameTo = value => {
    if (value !== document.name) {
      const name = persistGraphName(value)
      if (!fileIdentity && name !== document.name) history.push({...document, name})
    }
    setRenaming(false)
  }
  const keydown = event => {
    if (event.target.closest('input, textarea, select, [role=combobox], [role=listbox], [contenteditable=true]')) return
    if(readOnly) {if(['Delete','Backspace'].includes(event.key) || (event.ctrlKey || event.metaKey) && ['d','z','y'].includes(event.key.toLowerCase())) event.preventDefault();return}
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicate(); return }
    if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
      event.preventDefault()
      if (event.shiftKey || event.key.toLowerCase() === 'y') travelHistory('redo')
      else travelHistory('undo')
    }
    if (['Delete', 'Backspace'].includes(event.key) && (selected || selectedWire || selectedIds.length)) {
      event.preventDefault()
      removeSelection()
    }
  }
  useEffect(() => {
    if(!active) return
    const handler=event=>{if(window.document.querySelector('dialog[open],.library-overlay,[role="dialog"]')) return;keydown(event)}
    window.addEventListener('keydown',handler)
    return ()=>window.removeEventListener('keydown',handler)
  },[active,keydown])
  const showVehiclePreview=!!(vehicle.scopeName||vehicle.n||vehicle.enabled&&(!current||current===resultNode||previewMode==='graph'))
  const showVehicleInspector=!!(vehicle.scopeName||vehicle.n||vehicle.enabled&&(!current||current===resultNode))
  const allowParts=mode==='building'
  const catalogCount=vehicle.scopeName?vehicle.nodes.length:count
  const catalogLimit=vehicle.scopeName?1024:maxNodes
  return <div className="studio" hidden={!active}>
    {showCallables && <Modal title="CC-Erweiterung aufrufen" onClose={()=>setShowCallables(false)}>
      <label>Suchen<input type="search" data-autofocus value={callableQuery} onChange={event=>setCallableQuery(event.target.value)} /></label>
      <button type="button" onClick={()=>addCallable(genericCall)}>Freien Lua-Aufruf hinzufügen</button>
      {callables.slice(0,100).map((call,index)=><button type="button" key={call.commit+':'+index}
        title={call.path+' · '+call.commit} onClick={()=>addCallable(call)}>{call.api}.{call.method} · {call.mod}</button>)}
    </Modal>}
    {active&&vehicle.dialog}
    {nodeDialog && <SelectionBoundary title="Knotenauswahl konnte nicht geöffnet werden" onClose={()=>setNodeDialog(false)}>
      <NodeDialog mode={mode} extraEntries={allowParts?vehicleEntries:undefined} preferBlocks={vehicle.visible} partCount={vehicle.nodes.length} onPlace={(kind,point)=>{
      const rect=canvas.current.getBoundingClientRect()
      if(point.x<rect.left || point.x>rect.right || point.y<rect.top || point.y>rect.bottom || readOnly || (kind.vehicleKind?vehicle.nodes.length>=1024:count>=maxNodes)) return false
      add(kind,point);return true
    }} properties={model.nodeProperties[mode]} kinds={vehicle.scopeName?noKinds:kinds} count={catalogCount} maxNodes={catalogLimit} onAdd={add} onClose={()=>setNodeDialog(false)} />
    </SelectionBoundary>}
    {referenceDialog && <FileDialog mode={mode} library={library} referenceOnly referenceTargetId={referenceTarget} currentIdentity={fileIdentity} readOnly={readOnly} onChoose={insertReference} onReference={insertReference} onClose={()=>{pickerOrigin.current=null;setReferenceDialog(false)}} actions={!foldedGroups.some(group=>group.id===referenceTarget) && <button onClick={()=>transact(()=>{chooseCopycat(referenceTarget,true);setReferenceDialog(false)})}>Grundform wählen …</button>} />}
    {fileDialog && <FileDialog mode={mode} library={library} currentIdentity={fileIdentity} readOnly={readOnly} onChoose={openEntry} onReference={insertReference} onClose={() => {setFileDialog(false);setSaveCopy(false)}} actions={<>    <div className="toolbar">
      <label className="example-select"><span>BEISPIELE</span><IconSelect domain="examples" aria-label="Beispiel öffnen" value="" onChange={e => transact(() => open(examples[mode][Number(e.target.value)][1]))}>
        <option value="" disabled iconMeta={{placeholder:true}}>Beispiel öffnen</option>
        {examples[mode].map(([name], i) => <option key={name} value={i}>{name}</option>)}
      </IconSelect></label>
      <button type="button" onClick={() => transact(() => open(mode === 'building' ? newCard() :
        { schema: 3, name: 'Neue Form', parts: [{ source: 'copycats:copycat_slice' }] }))}>Neu</button>


      {(current?.node.kind==='GRAPH_REFERENCE'||current?.node.kind==='RESULT'&&current.node.producerKind==='GRAPH_REFERENCE') && <button onClick={()=>{setReferenceTarget(current.node.id);setReferenceDialog(true)}}>Referenzversion wählen …</button>}
      <button type="button" disabled={readOnly} onClick={() => chooseCopycat(['INPUT', 'SAVED', 'COPYCAT'].includes(current?.node.kind) ? current.node.id : undefined,true)}>Grundform auswählen</button>
      {mode === 'building' && <>
        <button type="button" disabled={readOnly} onClick={() => copycatInput.current.click()}>Formdatei als Graphreferenz laden</button>

        <button type="button" disabled={readOnly} onClick={() => libraryInput.current.click()}>Bibliothek öffnen</button>

      </>}
      <button type="button" onClick={() => graphInput.current.click()}>Import …</button><button type="button" className="primary" onClick={exportFile}>Export …</button><button type="button" disabled={readOnly} onClick={() => setJsonDialog(true)}>JSON bearbeiten</button>
      <button type="button" disabled={hasScriptPort(cardResult(document))} onClick={copyJson}>Geometrie-JSON für Minecraft kopieren</button>
      {isProgram(cardResult(document)) && <button type="button" onClick={()=>transact(()=>downloadLua(document,library,resolveLuaDraft))}>Lua exportieren</button>}
      <span className="toolbar-spacer" />

    </div>

    <GraphNameForm className="personal-library-bar" name={document.name || ''} label="Name für Bibliothek"
      showLabel commitOnBlur rename={renameTo} saveVersion={save}>
      <button type="submit" className="apply-graph-name">Name übernehmen</button>
      <button type="submit" value="version" disabled={readOnly}>Version speichern</button>
      <button type="button" onClick={()=>setSaveCopy(true)}>Speichern unter …</button>
    </GraphNameForm>

</>} />}
    {saveCopy && <Modal title="Graph speichern unter" className="save-graph-copy" onClose={()=>setSaveCopy(false)}>
      <GraphNameForm name="" label="Name der Kopie" showLabel rename={name=>save(name,true)} autoFocus>
        <footer><button type="button" onClick={()=>setSaveCopy(false)}>Abbrechen</button><button type="submit" className="primary">Kopie speichern</button></footer>
      </GraphNameForm>
    </Modal>}
    {jsonDialog && <JsonDialog {...{mode,document,library}} onApply={next => commit(next)} onClose={() => setJsonDialog(false)} />}
    {contextMenu && <div className="context-menu" role="menu" style={{left:contextMenu.x,top:contextMenu.y}}><button role="menuitem" disabled={readOnly || (!editableIds.length&&!vehicle.selection.length)} onClick={()=>duplicate(true)}>Mit Verbindungen duplizieren · Strg+D</button><button role="menuitem" disabled={readOnly || (!editableIds.length&&!vehicle.selection.length)} onClick={()=>duplicate(false)}>Ohne Verbindungen duplizieren</button><button role="menuitem" onClick={() => setContextMenu(null)}>Schließen</button></div>}
<input hidden ref={graphInput} type="file" accept=".json,application/json" onChange={event => importFile(event, false)} /><input hidden ref={copycatInput} type="file" accept=".json,application/json" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
          try {
            if (file.size > 4_000_000) throw new Error('Die Copycat-Datei ist größer als 4 MB.')
            const source = readGraph(JSON.parse(await file.text()), 'form')
            transact(() => loadCopycat({ id: crypto.randomUUID(), name: source.name, document: source }))
          } catch(error) { setMessage({ text: error.message, error: true }) }
        }} /><input hidden ref={libraryInput} type="file" accept=".json,application/json" onChange={event => importFile(event, true)} />
    <div className="workbench" style={{ '--graph-share': `${graphShare}fr`, '--side-share': `${100 - graphShare}fr` }}>
      <section className="canvas-panel" aria-label="Graph bearbeiten">
        <nav className="graph-breadcrumb" aria-label="Graphpfad">
          <button type="button" aria-label="Zum übergeordneten Graphen" disabled={!ancestors.length} onClick={()=>returnTo(ancestors.length-1)}>← Zurück</button>
          <ol>{ancestors.map((state,index)=><li key={index}><button type="button" onClick={()=>returnTo(index)} title={`${state.name} · ${state.viewedEntry ? 'v'+state.viewedEntry.version : 'Unversioniert'}`}><strong>{documentName(savedData,state.fileIdentity,state.name)}</strong><small>{state.viewedEntry ? 'v'+state.viewedEntry.version : 'Unversioniert'}</small></button><span aria-hidden="true">›</span></li>)}<li aria-current="page"><strong>{document.name}</strong><small>{viewedEntry ? 'v'+viewedEntry.version : 'Unversioniert'}</small></li></ol>
        </nav>
        <div className="panel-heading graph-heading">
          <div className="graph-identity">
            {renaming ? <GraphNameForm className="graph-rename" name={document.name || ''} label="Graphname"
              rename={renameTo} autoFocus commitOnBlur onCancel={()=>setRenaming(false)}>
              <button type="submit" aria-label="Name übernehmen">✓</button>
            </GraphNameForm> : <strong className="graph-name" title={document.name}>{document.name || 'Entwurf'}</strong>}
            {!renaming && <button type="button" aria-label="Graphnamen ändern" title="Graphnamen ändern" onClick={()=>setRenaming(true)}>✎</button>}
            <IconSelect domain="version" aria-label="Graphversion" value={viewedEntry?.id || ''} onChange={event=>selectVersion(event.target.value)}><option value="">Unversioniert</option>{versions.map(entry=><option key={entry.id} value={entry.id} iconMeta={{version:entry.version || 1}}>v{entry.version || 1}</option>)}</IconSelect>
            {!readOnly && <button type="button" className="save-version" onClick={()=>transact(()=>save())}>Als v{1+Math.max(0,...versions.map(entry=>entry.version || 1))} speichern</button>}
            {allowParts&&!vehicle.enabled&&<button type="button" disabled={readOnly} onClick={()=>transact(()=>{
              commit(selectSublevel(document));selectPart(null);setPreviewMode('graph')
            })}>Sublevel</button>}
            <button type="button" onClick={()=>setFileDialog(true)}>Bibliothek</button>
            <button type="button" onClick={exportJson}>Graph-JSON exportieren</button>
            {scriptCard && <button type="button" disabled={packing} onClick={exportGraphPack}>Graphpaket für CCVisual</button>}
            {isProgram(cardResult(document)) && <button type="button" onClick={()=>transact(()=>downloadLua(document,library,resolveLuaDraft))}>Lua exportieren</button>}
            <small>{document.graph.nodes.some(n=>n.kind==='GROUP_INPUT')?'Gruppe · ':''}{count - reserved} / {maxNodes - reserved}{showParts?' · '+vehicle.nodes.length+' Sublevel':''}{readOnly ? ' · Betrachten' : ''}</small>
          </div>
          <div className="button-row graph-actions" role="group" aria-label="Graphaktionen">
            <button type="button" aria-label="Rückgängig" title="Rückgängig · Strg+Z" disabled={readOnly || !history.past.length} onClick={()=>travelHistory('undo')}>↶</button>
            <button type="button" aria-label="Wiederholen" title="Wiederholen · Strg+Y" disabled={readOnly || !history.future.length} onClick={()=>travelHistory('redo')}>↷</button>
            <button type="button" className="danger" disabled={!canRemove} onClick={removeSelection} title={`${removeLabel} · Entf`}>{removeLabel}</button>
            <button type="button" disabled={readOnly || (!allowParts&&count>=maxNodes) || (vehicle.scopeName&&vehicle.nodes.length>=1024)} onClick={()=>setNodeDialog(true)}>+ Knoten</button>
            {mode==='building' && !luaSource && !vehicle.scopeName && <button type="button" disabled={readOnly || count >= maxNodes} onClick={()=>setShowCallables(true)}>CC-Aufruf</button>}
            {luaSource && <LuaNodeSearch key={workspace} nodes={nodes} onChoose={node=>{
              setSelected(node.id);setSelectedIds([node.id]);setSelectedWire(null)
              flow?.setCenter(node.position.x+100,node.position.y+50,{zoom:1,duration:180})
            }}/>}
          </div>
        </div>
        {vehicle.tools}
        <div className="canvas" ref={canvas}>
          {active && <GraphCanvas key={workspace} nodes={projectedNodes} onNodesChange={onNodesChange} edges={projectedEdges} nodeTypes={nodeTypes} onInit={setFlow} defaultViewport={viewport || undefined}
            fitView={!viewport} fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }} minZoom={luaSource?0.035:0.13} maxZoom={2} zoomOnDoubleClick={!luaSource&&!showParts}
            selectNodesOnDrag={false} onNodeDragStart={(_,node)=>{setSelected(node.id);if(!selectedIds.includes(node.id))setSelectedIds([node.id])}} onNodeDragStop={onDragStop} deleteKeyCode={null} nodesConnectable={!readOnly} edgesReconnectable={false}
            onNodeContextMenu={(event,node) => {event.preventDefault();if (!selectedIds.includes(node.id)) {setSelectedIds([node.id]);setSelected(node.id)}setContextMenu({x:Math.min(event.clientX,window.innerWidth-220),y:Math.min(event.clientY,window.innerHeight-90)})}}
            onNodeClick={(event, node) => {
              if(isPart(node.id)&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey){
                vehicle.focus(node.data.n.id);return
              }
              const ids=clickNodes(selectedIds,node.id,event.shiftKey || event.ctrlKey || event.metaKey);setSelected(ids.includes(node.id)?node.id:ids.at(-1) || null); if(entries.find(entry=>entry.node.id===node.id)?.node.kind==='AREA') setPreviewMode('selected'); setSelectedWire(null); setSelectedIds(ids); }}
            onNodeDoubleClick={(event,node)=>{
              if(event.target.closest('input,textarea,button,select,[role=combobox]'))return
              if(isPart(node.id)){if(node.data.n.call)vehicle.open(node.data.n.call);return}
              if(referenceAt(document,node.id,library)) openReference(node.id)
            }}
            onEdgeDoubleClick={(_,edge)=>{if(isPart(edge.id)){vehicle.disconnect(edge);selectPart(null)}}}
            onEdgeClick={(_, edge) => { setSelectedWire(edge.id); setSelected(edge.target); setSelectedIds([]) }}
            onPaneClick={() => { setContextMenu(null);setSelected(null); setSelectedWire(null); setSelectedIds([]) }}
            isValidConnection={compatible} onConnect={connectView}
            selectionKeyCode="Shift" multiSelectionKeyCode={["Shift","Control","Meta"]} onlyRenderVisibleElements
            colorMode="dark" aria-label="React-Flow-Graph">
            <Background gap={22} size={1} color="#46606d" />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable style={{width:120,height:78}} nodeColor={miniMapNodeColor} maskColor="#18232c88" />
          </GraphCanvas>}
        </div>
        <details className="port-legend"><summary>Anschlüsse · Legende</summary><ul>{Object.entries(portStyles).map(([key,style]) => <li key={key}><span style={{color:style.color}}>{style.symbol}</span>{style.name}</li>)}</ul><small>X / Y / Z kennzeichnen zusätzlich die Achsen. Die Typregeln bestimmen die Verbindung.</small></details>
        <div className={`canvas-footer ${activeError ? 'error' : ''}`} role="status">
          {activeError ?? message?.text ?? (vehicle.visible&&vehicle.status?vehicle.status:readOnly ? 'Gespeicherte Version · Betrachten · Knotenpositionen ändern nur die Ansicht' : 'Knoten ziehen · Anschlüsse verbinden · Entf löscht die Auswahl')}
        </div>
      </section>
      <SplitHandle axis="x" value={graphShare} onChange={setGraphShare} label="Breite von Graph und Seitenleiste" />
      <DormerProvider node={dormerNode} document={document} library={library} readOnly={readOnly} edit={patch=>transact(()=>commit(editNode(mode,document,{...document.graph.nodes.find(n=>n.id===dormerNode?.id),...patch})))}>
      <SidePanels showArrangement={Boolean(arrangementNode || dormerNode)} collapsed={{preview:previewCollapsed,arrangement:arrangementCollapsed,inspector:inspectorCollapsed}}>
        {active && !vehicle.scopeName && (isScript(current?.node)||isProgram(cardResult(document))&&!vehicle.n) ? <LuaPreview document={document} library={library} resolve={resolveLuaDraft} selected={isScript(current?.node)?current.node.id:''} collapsed={previewCollapsed} onToggle={()=>setPreviewCollapsed(v=>!v)}/> : active && !showVehiclePreview && mode==='building' && areaPreviewNode ? <AreaPreview node={areaPreviewNode} document={document} readOnly={readOnly} edit={patch=>transact(()=>commit(editNode(mode,document,{...document.graph.nodes.find(node=>node.id===areaPreviewNode.id),...patch})))} previewMode={previewMode} onMode={setPreviewMode} collapsed={previewCollapsed} onToggle={()=>setPreviewCollapsed(value=>!value)}/> : active && <Suspense fallback={<section className="preview-panel"><div className="preview-meta">3D-Vorschau wird geladen …</div></section>}>
          <Preview vehicle={showVehiclePreview?vehicle.preview:null} onDiagnostics={setDiagnostics} mode={mode} document={previewDocument} library={library} selected={previewSelected} materials={materials}
            previewMode={previewMode} onMode={setPreviewMode} collapsed={previewCollapsed} onToggle={() => setPreviewCollapsed(value => !value)} />
        </Suspense>}
        {dormerNode && <DormerPlacementPanel collapsed={arrangementCollapsed} onToggle={()=>setArrangementCollapsed(value=>!value)}/>}
        {arrangementNode && <ArrangementPanel key={arrangementNode.id} node={arrangementNode} document={document} library={library} readOnly={readOnly} edit={patch=>transact(()=>commit(editNode(mode,document,{...arrangementNode,...patch})))} onPreview={onArrangementPreview} collapsed={arrangementCollapsed} onToggle={()=>setArrangementCollapsed(value=>!value)}/>}
        <section className={`inspector${inspectorCollapsed ? ' is-collapsed' : ''}`} aria-label="Knoteninspektor">
          <div className="panel-heading"><span>Inspektor</span><div className="button-row"><small>{current||vehicle.n ? 'AUSWAHL' : 'ERGEBNIS'}</small>
            <button type="button" aria-expanded={!inspectorCollapsed} aria-controls={`${mode}-inspector`} aria-label={inspectorCollapsed ? 'Inspektor ausklappen' : 'Inspektor einklappen'} onClick={() => setInspectorCollapsed(value => !value)}>{inspectorCollapsed ? '▸' : '▾'}</button>
          </div></div>
          <div id={`${mode}-inspector`} className="inspector-body" hidden={inspectorCollapsed} key={vehicle.n?selected:visibleNode.node.id}>
            {showVehicleInspector&&vehicle.inspector}
            {!vehicle.n&&!vehicle.scopeName&&<>
            {selectedIds.length > 1 ? <section className="collection-data" aria-label="Sammlungsdaten"><h2>Sammlungsdaten</h2><p>{selectedIds.length} Knoten ausgewählt · {editableIds.length} bearbeitbar</p><fieldset disabled={readOnly || !editableIds.length} className="inspector-controls"><div className="collection-actions">

              <button onClick={()=>duplicate(false)}>Duplizieren ohne Verbindungen</button>
              <button onClick={()=>duplicate(true)}>Duplizieren mit Verbindungen</button>
              <label>Gruppenname<input value={groupName} maxLength={64} onChange={event=>setGroupName(event.target.value)}/></label>
              <button onClick={makeGroup}>Zu eigener Gruppe machen</button><button onClick={saveGroup}>Knotengruppe speichern</button>
            </div></fieldset></section> : <>
            {readOnly && <p className="hint">Gespeicherte Version · nur Betrachten. Positionen sind Ansichtsänderungen.</p>}
            {document.graph.nodes.find(node=>node.id === visibleNode.node.id)?.libraryReference && <p className="hint">Referenz: {document.graph.nodes.find(node=>node.id === visibleNode.node.id).libraryReference.name} · v{document.graph.nodes.find(node=>node.id === visibleNode.node.id).libraryReference.version}</p>}
            {argumentErrors.filter(d=>selectedGroup?selectedGroup.nodes.includes(d.nodeId):visibleNode.node.id===d.nodeId).map(d=>
              <p className="node-diagnostic" key={d.nodeId} role="alert">{d.message}</p>)}
            {referenceAt(document,selectedGroup?.id || visibleNode.node.id,library) && <button type="button" className="open-reference" onClick={()=>openReference(selectedGroup?.id || visibleNode.node.id)}>Referenzierten Graph öffnen</button>}
            <fieldset className="inspector-controls" disabled={readOnly}>
            {selectedGroup && !geometryCondition ? <><h2>{selectedGroup.name}</h2>{selectedGroup.libraryReference && <p>Referenz · v{selectedGroup.libraryReference.version}</p>}<p className="hint">{selectedGroup.nodes.length} gespeicherte Knoten · {selectedGroup.outputs.length} typisierte Ausgänge</p>{selectedGroup.outputs.length>1 && <label>Vorschauausgang<IconSelect domain="output" aria-label="Vorschauausgang" value={current?.node.id || ''} onChange={e=>setGroupPreview(value=>({...value,[selectedGroup.id]:e.target.value}))}>{selectedGroup.outputs.map(output=><option key={output.id} value={output.id}>{output.name} · {output.type}</option>)}</IconSelect></label>}{selectedGroup.ports.map(port=><Field key={port.id} label={port.name || portName({...port,id:port.targetPort},entries.find(e=>e.node.id===port.targetNode).node)} value={port.source} options={[[ '', 'Offen' ],...wireSources.filter(entry=>!selectedGroup.nodes.includes(entry.node.id) && acceptsValue(port,entry)).map(entry=>[entry.node.id,entry.node.name || names[entry.node.kind]])]} onChange={source=>{if(source) connectView({source,sourceHandle:'out',target:selectedGroup.id,targetHandle:port.id});else transact(()=>{const targets=port.targets || [{target:port.targetNode,port:port.targetPort}];commit(applyWires(mode,document,entries,wires.filter(wire=>!targets.some(target=>target.target===wire.target && target.port===wire.port))))})}}/>)}{selectedGroup.libraryReference && <button onClick={()=>{setReferenceTarget(selectedGroup.id);setReferenceDialog(true)}}>Referenz auswählen …</button>}<button onClick={unpackReference}>Als unabhängige Knoten auspacken</button></> : <>
            <a className="reference-link" href={`${wiki}/Knoten-${mode === 'form' ? 'Formgraph' : 'Gebaeudegraph'}#${visibleNode.node.kind.toLowerCase()}`}>Knotenreferenz ↗</a>
            <h2>{visibleNode.node.name || operatorFamily(mode,visibleNode.node.kind)?.label || names[visibleNode.node.kind]}</h2>

            <div className="node-id">{visibleNode.node.id} · Ausgang: {visibleNode.outputType || 'Ergebnis'}</div>
            {editableCondition && <label>Wechsler<IconSelect domain="conditionCount" aria-label="Wechsler"
              value={geometryCondition?'two':'one'}
              onChange={event=>transact(()=>commit(setGeometryConditionMode(document,visibleNode.node.id,event.target.value==='two'),{reportRemovedWires:false}))}>
              <option value="one" disabled={Boolean(extraConditionConnected)}>Eine Bedingung</option>
              <option value="two">Zwei Bedingungen</option>
            </IconSelect>{extraConditionConnected && <small>Zum Wechsel zuerst die zusätzlichen Verbindungen trennen.</small>}</label>}
            {visibleNode.ports.length > 0 && <details open><summary>Verbindungen</summary>
              {(geometryCondition?.ports || visibleNode.ports).map(port => <Field key={port.id} label={portName(port, visibleNode.node)}
                value={port.source} options={[[ '', 'Offen' ], ...wireSources.filter(entry =>
                  acceptsValue(port,entry) && entry.node.id !== visibleNode.node.id && !hiddenConditionBranches.has(entry.node.id))
                  .map(({ node }) => [node.id, node.name || `${names[node.kind]} · ${node.id}`])]}
                onChange={source => geometryCondition||isPart(source)
                  ? connectView({source,sourceHandle:'out',target:geometryCondition?.id||visibleNode.node.id,targetHandle:port.id})
                  : setWire(visibleNode.node.id,port.id,source)} />)}
            </details>}
            {model.operators?.[visibleNode.node.kind==='RESULT'?visibleNode.node.producerKind:visibleNode.node.kind] && <OperatorFields node={visibleNode.node.kind==='RESULT'?{...visibleNode.node,kind:visibleNode.node.producerKind}:visibleNode.node} edit={patchNode} roles={Object.keys(document.palette || {})}/>}
            {visibleNode.node.referenceKey && <Field label="Referenzversion" value={String(visibleNode.node.libraryReference?.version || 1)} options={referenceVersions(visibleNode.node,document,library,savedData).map(entry=>[String(entry.version || 1),`v${entry.version || 1} · ${entry.name}`])} iconDomain="version" onChange={version=>{const entry=referenceVersions(visibleNode.node,document,library,savedData).find(entry=>String(entry.version || 1)===version);if(entry)insertReference(entry,visibleNode.node.id)}}/>}
            {(visibleNode.node.libraryReference?.collection!=='luaProject' && (visibleNode.node.kind==='GRAPH_REFERENCE' || visibleNode.node.producerKind==='GRAPH_REFERENCE' || visibleNode.node.libraryReference || referenceAt(document,visibleNode.node.id,library))) && <button type="button" onClick={()=>{setReferenceTarget(visibleNode.node.id);setReferenceDialog(true)}}>Referenzversion ändern …</button>}
            <NodeFields {...{ mode, node: visibleNode.node, document, edit: patchNode, library }}
              onInspectNode={id => { setSelected(id); setSelectedIds([id]); setSelectedWire(null) }}
              onChooseCopycat={() => chooseCopycat(visibleNode.node.id)}
              onImportCopycat={() => copycatInput.current.click()} />

            {visibleNode && !visibleNode.node.resultType && (visibleNode.outputType === 'shape' || visibleNode.outputType?.startsWith('COPYCAT') || ['ROTATION','POSITION'].includes(visibleNode.node.kind)) && <CopycatTransforms node={visibleNode.node} edit={patchNode} primary />}
            {!visibleNode.node.resultType && visibleNode.outputType?.toLowerCase()==='position' && <button onClick={splitPosition}>In X/Y/Z zerlegen</button>}
            <NativeDocumentFields {...{ mode, document }} selection={memberIds} edit={next => transact(() => commit(next))} />
            <DocumentFields {...{ mode, document, library, materials, setMaterials }} edit={next => transact(() => commit(next))} />
            </>}</fieldset></>}
            </>}
          </div>
        </section>
      </SidePanels>
      </DormerProvider>
    </div>
    {copycatPicker && <SelectionBoundary onClose={()=>{pickerOrigin.current=null;setCopycatPicker(null)}}>
      <CopycatPicker {...copycatPicker} mode={mode} basicOnly={mode==='building'} savedForms={savedForms} library={library}
        onChoose={applyCopycat} onClose={()=>{pickerOrigin.current=null;setCopycatPicker(null)}} />
    </SelectionBoundary>}
  </div>
}

function App() {
  const { openPanel } = useWorkspace()
  const mode = 'building'
  const projectName = query.get('luaProject')
  const aeroworks = projectName === 'cc-aeroworks'
  const aeroworksExample = aeroworks && query.get('example')
  const showLuaProject = isLuaProjectName(projectName)
  const luaGraph = showLuaProject && query.get('luaGraph')
  const currentProjectLink = '?editor=graph&luaProject='+encodeURIComponent(projectName || '')
  const aeroworksLink = '?editor=graph&luaProject=cc-aeroworks'
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.delete('graph')
    url.searchParams.set('editor', 'graph')
    window.history.replaceState(null, '', url)
  }, [mode])
  return <>
    <header className="page-header">
      <div className="brand-mark" aria-hidden="true">⬡</div>
      <div className="brand"><a href="../">TEUTONSTUDIO · Graphstudio</a><span>COPYCAT ARCHITECT · {model.release}{import.meta.env.VITE_STUDIO_CHANNEL === 'internal' && ' · Entwicklung'}</span><h1>Graph</h1></div>
<nav aria-label="Graph"><span>{showLuaProject ? projectName : 'Graph'}</span></nav>
      {showLuaProject || aeroworks ? <a href={aeroworksExample?aeroworksLink:luaGraph?currentProjectLink:'?editor=graph'}>{aeroworksExample?'Pult-Demos':luaGraph?'Zur Lua-Projektübersicht':'Zum Graph-Editor'}</a>
        : <button type="button" onClick={() => openPanel('materials')}>Meine Bibliotheken</button>}
      {!aeroworks && <a href={aeroworksLink}>CC-Aeroworks · Deskcomputer und Pult-Demos</a>}
      <a href={wiki}>Zum Wiki ↗</a>
    </header>
    {aeroworks
        ? aeroworksExample ? <main><AeroworksExample id={aeroworksExample} Studio={Studio}/></main> : <AeroworksLibrary/>
        : showLuaProject ? <Suspense fallback={<p role="status">Lua-Projekt wird geladen …</p>}>{luaGraph?<main><LuaProjectEntry projectName={projectName} graphId={luaGraph} Studio={Studio}/></main>:<LuaProject projectName={projectName}/>}</Suspense>
        : <main><Studio mode="building" active /></main>}
  </>
}

createRoot(document.getElementById('root')).render(<Workspace><App /></Workspace>)
