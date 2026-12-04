import {identityOf,dependencies,documentName} from './documents.js'
export function draftEntries(workspace) {
 const seen=new Set(),entries=[]
 const ordered = Object.entries(workspace.drafts).sort(([a, first], [b, second]) =>
   Number(b === `${second.mode}:${second.fileIdentity || '_new'}`) -
   Number(a === `${first.mode}:${first.fileIdentity || '_new'}`))
 for(const [key,entry]of ordered) {
  const fingerprint=entry.fileIdentity || JSON.stringify([entry.document,entry.library,entry.materials])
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
export function deleteVersions(workspace,collection,ids) {
 if(!ids.length)throw new Error('Eine Version auswählen.')
 const selected=workspace[collection].filter(entry=>ids.includes(entry.id))
 if(selected.length!==new Set(ids).size)throw new Error('Die Auswahl ist nicht mehr aktuell. Bibliothek erneut öffnen.')
 // Validate the complete transaction against current storage, including other tabs/drafts.
 const locked=deletionState(workspace,selected).find(item=>item.references.length)
 if(locked)throw new Error(`v${locked.entry.version || 1} wird noch verwendet: ${locked.references.join(', ')}`)
 return {...workspace,[collection]:workspace[collection].filter(entry=>!ids.includes(entry.id))}
}
