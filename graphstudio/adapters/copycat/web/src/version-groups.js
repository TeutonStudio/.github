import {identityOf,dependencies,documentName} from './documents.js'
export const draftFingerprint = entry => entry.fileIdentity || JSON.stringify([entry.document,entry.library,entry.materials])

export function draftEntries(workspace) {
 const seen=new Set(),entries=[]
 const ordered = Object.entries(workspace.drafts).sort(([a, first], [b, second]) =>
   Number(b === `${second.mode}:${second.fileIdentity || '_new'}`) -
   Number(a === `${first.mode}:${first.fileIdentity || '_new'}`))
 for(const [key,entry]of ordered) {
  const fingerprint=draftFingerprint(entry)
  if(seen.has(fingerprint))continue
  seen.add(fingerprint)
  entries.push({...entry,id:'draft:'+key,documentId:entry.fileIdentity||entry.document.id||key,name:documentName(workspace,entry.fileIdentity,entry.document.name||'Entwurf'),collection:'drafts',type:'Unversionierter Arbeitsstand'})
 }
 return entries
}
export function groupVersions(entries) {
 const groups=new Map(), browserGroups=new Map()
 for(const entry of entries) {
  if(entry.collection==='drafts')continue
  const key=`${entry.collection}:${identityOf(entry)}`
  if(!groups.has(key)){
   const group={id:key,documentId:identityOf(entry),collection:entry.collection,versions:[]}
   groups.set(key,group)
   if(['graphs','nodeGroups'].includes(entry.collection))browserGroups.set(group.documentId,group)
  }
  groups.get(key).versions.push(entry)
 }
 for(const draft of entries.filter(entry=>entry.collection==='drafts')){
  const group=draft.fileIdentity && browserGroups.get(draft.fileIdentity)
  if(group) group.draft=draft
  else groups.set(draft.id,{id:draft.id,documentId:identityOf(draft),collection:'drafts',versions:[],draft})
 }
 return [...groups.values()].map(group=>{
  const versions=group.versions.sort((a,b)=>(b.version || 1)-(a.version || 1))
  const latest=versions[0]
  const defaultEntry=group.draft || latest
  return {...group,name:defaultEntry.name,type:(latest || defaultEntry).type,versions,latest,defaultEntry}
 })
}
export function deletionState(workspace,entries) {
 return entries.map(entry=>({entry,references:dependencies(workspace,entry)}))
}

export function wholeEntryDeletion(workspace, group) {
 const draftOnly = group.collection === 'drafts'
 const versions = draftOnly ? [] : workspace[group.collection].filter(entry => identityOf(entry) === group.documentId)
 const identity = draftOnly ? group.draft.fileIdentity : group.documentId
 const draftKey = !identity && draftFingerprint(group.draft)
 const ownsDraft = group.collection !== 'graphs' || !workspace.nodeGroups.some(entry => identityOf(entry) === identity)
 const draftKeys = ownsDraft ? Object.keys(workspace.drafts).filter(key => {
  const entry = workspace.drafts[key]
  return identity ? entry.fileIdentity === identity : draftFingerprint(entry) === draftKey
 }) : []
 const drafts = {...workspace.drafts}
 const draftFingerprints = new Set(draftKeys.map(key => draftFingerprint(drafts[key])))
 for (const key of draftKeys) delete drafts[key]

 const remaining = {...workspace,drafts}
 const versionIds = new Set(versions.map(entry => entry.id))
 if (!draftOnly) remaining[group.collection] = workspace[group.collection].filter(entry => identityOf(entry) !== identity)
 const removedIdentity = identity && ![...remaining.graphs,...remaining.nodeGroups].some(entry => identityOf(entry) === identity) ? identity : null
 if (removedIdentity && Object.hasOwn(workspace.documentNames || {},removedIdentity)) {
  remaining.documentNames = {...workspace.documentNames}
  delete remaining.documentNames[removedIdentity]
 }
 return {remaining,identity:removedIdentity,draftFingerprints,versionIds,states:deletionState(remaining,versions)}
}

export function deleteWholeEntry(workspace, group, displayedVersionIds, displayedDraft) {
 const deletion = wholeEntryDeletion(workspace,group)
 const {draftFingerprints,versionIds,states} = deletion
 if (versionIds.size !== displayedVersionIds.size || [...versionIds].some(id => !displayedVersionIds.has(id))
   || Boolean(draftFingerprints.size) !== displayedDraft || (!versionIds.size && !draftFingerprints.size)) {
  throw new Error('Die Auswahl ist nicht mehr aktuell. Bibliothek erneut öffnen.')
 }
 const locked = states.find(item => item.references.length)
 if (locked) throw new Error(`v${locked.entry.version || 1} wird noch verwendet: ${locked.references.join(', ')}`)
 return deletion
}

export function deleteVersions(workspace,collection,ids) {
 if(!ids.length)throw new Error('Eine Version auswählen.')
 const selected=workspace[collection].filter(entry=>ids.includes(entry.id))
 if(selected.length!==new Set(ids).size)throw new Error('Die Auswahl ist nicht mehr aktuell. Bibliothek erneut öffnen.')
 // Validate the complete transaction against current storage, including other tabs/drafts.
 const locked=deletionState(workspace,selected).find(item=>item.references.length)
 if(locked)throw new Error(`v${locked.entry.version || 1} wird noch verwendet: ${locked.references.join(', ')}`)
 return {...workspace,[collection]:workspace[collection].filter(entry=>!ids.includes(entry.id))}
}
