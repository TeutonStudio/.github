import {identityOf} from './documents.js'
import {libraryReferenceEntries} from './reference-groups.js'
import {graphCardEntry} from './cards.js'
import {referenceKey,sameSource} from './reference-sources.js'

export function referenceAt(document,id,library={}) {
  const item=document.graph.nodeGroups?.find(g=>g.id===id) || document.graph.nodes.find(n=>n.id===id)
  if(!item) return null
  if(item.resultType && (item.resultType==='PROGRAM' || item.resultMode==='VALUE' || item.producerKind!=='GRAPH_REFERENCE')) return null
  if(item.libraryReference) return item.libraryReference
  if(item.referenceKey) {
    const match=item.referenceKey.match(/^(.*)@(\d+)$/)
    if(match) return {documentId:match[1],version:Number(match[2]),name:item.name}
  }
  if(item.kind==='COPYCAT' && !item.inlinePart && !item.block && library.forms?.[item.form || 'full@1']) {
    const form=library.forms[item.form || 'full@1']
    return {documentId:`libraryForm:${form.id || (item.form || 'full@1').replace(/@\d+$/,'')}`,version:Number((item.form || 'full@1').match(/@(\d+)$/)?.[1] || form.version || 1),name:form.name || item.name}
  }
  return null
}

export function availableVersions(document,library={},workspace={}) {
  return [...Object.values(document.studio?.referenceSources || {}),
    ...libraryReferenceEntries({graphs:document.graph.graphDefinitions || {}}),
    ...(workspace.graphs || []).map(e=>({...e,collection:'graphs'})),
    ...(workspace.nodeGroups || []).map(e=>({...e,collection:'nodeGroups'})),...libraryReferenceEntries(library)]
}

export function resolveReference(document,id,library={},workspace={}) {
  const reference=referenceAt(document,id,library)
  if(!reference) throw new Error('Dieser Knoten enthält keine Graphreferenz.')
  const key=referenceKey(reference), item=document.graph.nodes.find(n=>n.id===id)
  if(item?.referenceKey && item.referenceKey!==key) throw new Error('Referenzkennung und Version widersprechen sich: '+key)
  const frozen=document.studio?.referenceSources?.[key]
  const native=document.graph.graphDefinitions?.[item?.referenceKey || key]
  let source=frozen
  if(native) {
    if(frozen && !sameSource({document:frozen.document},{document:native.document})) throw new Error('Eingebettete Graphversionen widersprechen sich: '+key)
    source=frozen || {document:native.document,library:{forms:native.forms || {},modules:native.modules || {}},materials:{}}
  }
  // Legacy Copycat references carry their exact frozen form in the library.
  if(!source && item?.kind==='COPYCAT' && !item.inlinePart && !item.block && library.forms?.[item.form || 'full@1']) {
    const form=library.forms[item.form || 'full@1'], version=Number((item.form || 'full@1').match(/@(\d+)$/)?.[1] || form.version || 1)
    if(version!==(reference.version || 1)) throw new Error('Copycat-Referenz und eingebettete Formversion widersprechen sich: '+key)
    source={mode:'form',document:form,library,materials:item.surfaces || {}}
  }
  if(!source) {
    const exact=availableVersions(document,library,workspace).filter(e=>identityOf(e)===reference.documentId && (e.version || 1)===(reference.version || 1))
    if(exact.some(e=>!sameSource(exact[0],e))) throw new Error('Mehrere unterschiedliche Quellen für Graphversion '+key)
    source=exact[0]
  }
  if(!source) throw new Error(`Quelle für „${reference.name || reference.documentId}“ · v${reference.version || 1} fehlt. Diese genaue Version importieren; neuere Versionen werden nicht ersatzweise geöffnet.`)
  return graphCardEntry({...source,id:'reference:'+key,documentId:reference.documentId,version:reference.version || 1,name:reference.name || source.name || source.document?.name,collection:reference.collection || source.collection || 'graphs'},library)
}

export function latestVersion(entries,identity) {
  return entries.filter(e=>identityOf(e)===identity).sort((a,b)=>(b.version || 1)-(a.version || 1))[0]
}

export function workingEntry(workspace,identity,entries,fallbackLibrary) {
  const parked=workspace.drafts?.[`building:${identity || '_new'}`]
    || Object.values(workspace.drafts || {}).find(e=>identity && e.fileIdentity===identity)
  const baseline=parked || latestVersion(entries,identity)
  if(!baseline) throw new Error('Kein Arbeitsstand und keine feste Version dieses Graphen verfügbar.')
  return graphCardEntry(baseline,fallbackLibrary)
}
