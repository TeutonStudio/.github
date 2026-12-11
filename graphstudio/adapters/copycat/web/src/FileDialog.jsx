import { IconSelect } from './IconSelect.jsx'
import {libraryReferenceEntries} from './reference-groups.js'
import baseLibrary from '../../examples/library.json'
import {JsonEditor} from './JsonEditor.jsx'
import {referenceDisabled} from './studio-actions.js'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Modal} from './Modal.jsx'
import {Viewer} from './Preview.jsx'
import {useWorkspace} from './Workspace.jsx'
import {readGraph} from './model.js'
import {validateNodeGroup} from './node-groups.js'
import {appendVersion,identityOf,validateReferences} from './documents.js'
import {groupVersions,deletionState,deleteVersions,draftEntries,wholeEntryDeletion} from './version-groups.js'
import {cardResult,cardTypeLabel} from './card-types.js'
import {createPreviewRunner} from './preview-runner.js'

export function FileDialog({mode,onChoose,onReference,currentIdentity,readOnly,actions,onClose,referenceOnly=false,referenceTargetId=null,library=baseLibrary}) {
 const {data,update,catalog}=useWorkspace()
 const [query,setQuery]=useState(''),[kind,setKind]=useState('all'),[selected,setSelected]=useState(null),[deleting,setDeleting]=useState(false),[editing,setEditing]=useState(false)
 const entries=useMemo(()=>[...(!referenceOnly?draftEntries(data):[]),...data.graphs.map(entry=>({...entry,collection:'graphs',type:entry.document?.graph ? (entry.document.graph.nodes.some(n=>n.kind==='GROUP_INPUT')?'Gruppe · ':'')+cardTypeLabel(cardResult(entry.document)?.resultType || (entry.mode==='form'?'COPYCAT':'BUILDING')):'Graph'})),...data.nodeGroups.map(entry=>({...entry,collection:'nodeGroups',type:entry.document?.graph?(entry.document.graph.nodes.some(n=>n.kind==='GROUP_INPUT')?'Gruppe · ':'')+cardTypeLabel(cardResult(entry.document)?.resultType || 'COPYCAT'):'Knotengruppe'})),...(referenceOnly?libraryReferenceEntries(library):[])],[data,referenceOnly,library])
 const groups=useMemo(()=>groupVersions(entries),[entries])
 const chosenGroup=groups.find(group=>group.draft?.id===selected || group.versions.some(version=>version.id===selected))
 const chosen=entries.find(entry=>entry.id===selected)
 const filtered=groups.filter(group=>{
  const matchesType=kind==='all' || (kind==='drafts' ? group.draft : group.collection===kind)
  return matchesType && group.name.toLocaleLowerCase('de').includes(query.toLocaleLowerCase('de'))
 }).sort((a,b)=>a.name.localeCompare(b.name,'de'))
 const openGroup=group=>{
  const entry=group.id===chosenGroup?.id ? chosen : group.defaultEntry
  if(!referenceOnly || !referenceDisabled(entry,currentIdentity,readOnly,mode))
    (referenceOnly ? onReference : onChoose)(entry)
 }
 const legacyGroup=chosen?.collection==='nodeGroups'&&Array.isArray(chosen.nodes)
 const payload=chosen && (legacyGroup?Object.fromEntries(['name','mode','schema','nodes','wires','groups','materials','library','palette','graphInterface'].filter(key=>chosen[key]!==undefined).map(key=>[key,chosen[key]])):chosen.document)
 const saveDraft=payload=>{const {collection,type,...entry}=chosen;const changed=legacyGroup?{...entry,...payload,preview:undefined,document:undefined}:{...entry,document:payload};const accepted=update(current=>({...current,[collection]:appendVersion(current[collection],changed,identityOf(chosen))}));setEditing(false);setSelected(accepted[collection].at(-1).id)}
 const disabledReference=referenceDisabled(chosen,currentIdentity,readOnly,mode),replacing=referenceTargetId!==null
 return <Modal title={referenceOnly?'Referenz auswählen':'Bibliothek'} className="file-dialog" onClose={onClose}>
  <div className="file-dialog-actions">{actions}</div>
  <div className="file-filters"><label>Suchen<input autoFocus data-autofocus type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Typ<IconSelect domain="fileType" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">Alle</option><option value="graphs">Graphkarten</option>{!referenceOnly&&<option value="drafts">Mit Arbeitsstand</option>}<option value="nodeGroups">Knotengruppen</option>{referenceOnly && <><option value="libraryForms">Bibliotheksformen</option><option value="libraryModules">Bibliothekssegmente</option><option value="libraryGraphs">Graphdefinitionen</option></>}</IconSelect></label></div>
  <div className="file-grid">
   <div className="file-list">
    {filtered.map(group=><button key={group.id} aria-pressed={chosenGroup?.id===group.id}
      onClick={()=>{if(group.id!==chosenGroup?.id)setSelected(group.defaultEntry.id)}}
      onDoubleClick={()=>openGroup(group)}>
      <strong>{group.name}</strong>
      <small>{[
        group.versions.length ? group.type : null,
        group.draft ? 'Unversioniert' : null,
        group.versions.length ? `${group.versions.length} ${group.versions.length===1 ? 'Version' : 'Versionen'}` : null
      ].filter(Boolean).join(' · ')}</small>
      <small>{group.documentId}</small>
    </button>)}
    {!filtered.length && <p>Keine passenden Einträge.</p>}
   </div>
   <div className="file-preview">
    {chosenGroup && <label className="file-version">Stand<IconSelect domain="version" aria-label="Bibliotheksversion" value={selected} onChange={e=>setSelected(e.target.value)}>
      {chosenGroup.draft && <option value={chosenGroup.draft.id}>Unversioniert</option>}
      {chosenGroup.versions.map(entry=><option key={entry.id} value={entry.id} iconMeta={{version:entry.version || 1}}>v{entry.version || 1}{entry.savedAt? ` · ${new Date(entry.savedAt).toLocaleString('de-DE')}` : ''}</option>)}
    </IconSelect></label>}
    <FilePreview entry={chosen} library={library} catalog={catalog}/>
   </div>
  </div>
  <p className="file-status hint" role="status">{disabledReference || (replacing?'Version wählen und für diesen Knoten übernehmen.':'Version wählen, als eigene Karte öffnen oder als Referenzknoten einfügen.')}</p>
  {editing && chosen && <JsonDialog mode={chosen.mode} document={payload} library={chosen.library || baseLibrary} parse={legacyGroup?validateNodeGroup:undefined} saveLabel="Neue Version speichern" onApply={saveDraft} onClose={()=>setEditing(false)}/>}
  {deleting && chosenGroup && <DeleteDialog group={chosenGroup} initial={chosen.id} onClose={()=>setDeleting(false)} onDeleted={()=>{setDeleting(false);setSelected(null)}}/>}
  <footer><button onClick={onClose}>Schließen</button><button disabled={!chosen || !['graphs','nodeGroups'].includes(chosen.collection)} onClick={()=>setEditing(true)}>JSON bearbeiten …</button><button className="danger" disabled={!chosen || !['graphs','nodeGroups','drafts'].includes(chosen.collection)} onClick={()=>setDeleting(true)}>Löschen …</button><button disabled={Boolean(disabledReference)} title={disabledReference || (replacing?'Genaue Version für diesen Knoten auswählen':'Genaue Version als typisierten Referenzknoten einfügen')} onClick={()=>onReference(chosen)}>{replacing?'Auswählen':'Als Referenz einfügen'}</button>{!referenceOnly && <button className="primary" disabled={!chosen} onClick={()=>onChoose(chosen)}>Als Karte öffnen</button>}</footer>
 </Modal>
}

function FilePreview({entry,library,catalog}) {
 const request=useMemo(()=>entry ? {entry,library} : null,[entry,library])
 const [result,setResult]=useState(null)
 const runner=useRef(null),active=useRef(null),sequence=useRef(0)
 useEffect(()=>{
  const instance=createPreviewRunner(() => new Worker(new URL('./library-preview.worker.js',import.meta.url),{type:'module'}), response => {
   if (active.current?.id === response.id) setResult({...response,request:active.current.request})
  })
  runner.current=instance
  return ()=>instance.dispose()
 },[])
 useEffect(()=>{
  if (!request) return
  const instance=runner.current, id=++sequence.current
  active.current={id,request}
  instance.submit({id,...request})
  return ()=>{
   active.current=null
   instance.cancel()
  }
 },[request])

 if (!request) return <p className="file-preview-message hint">Eintrag für die Vorschau auswählen.</p>
 if (result?.request !== request) return <p className="file-preview-message" role="status"><span className="file-preview-spinner" aria-hidden="true"/>Vorschau wird geladen …</p>
 if (result.error) return <p className="file-preview-message error" role="alert">Vorschau: {result.error}</p>
 const {plan}=result
 if (!plan) return <p className="file-preview-message hint">Für diesen Eintrag ist keine Vorschau verfügbar.</p>
 const blockFrame=entry.mode==='form' || entry.document && cardResult(entry.document)?.resultType==='COPYCAT'
 return <>
  {plan.value && <p className="reference-value" role="status">{plan.value}</p>}
  {(!plan.value || plan.meshes?.length > 0) && <Viewer plan={plan} catalog={catalog} blockFrame={blockFrame}/>}
 </>
}

const WHOLE_ENTRY=Symbol('whole entry')
export function DeleteDialog({group,initial,onClose,onDeleted}) {
 const {data,update,removeWholeEntry}=useWorkspace()
 const [choice,setChoice]=useState(()=>group.versions.length ? initial : WHOLE_ENTRY),[error,setError]=useState('')
 const {whole,states}=useMemo(()=>{
  const whole=wholeEntryDeletion(data,group)
  const entries=whole.states.map(({entry})=>entry).sort((a,b)=>(b.version || 1)-(a.version || 1))
  return {whole,states:deletionState(data,entries)}
 },[data,group])
 const selected=states.find(({entry})=>entry.id===choice)
 const hasDraft=whole.draftFingerprints.size>0
 const blockers=[...new Set(whole.states.flatMap(({references})=>references))]
 const canDeleteWhole=(states.length>0 || hasDraft) && blockers.length===0
 const all=choice===WHOLE_ENTRY
 const summary=[states.length ? `${states.length} ${states.length===1 ? 'Version' : 'Versionen'}` : '',hasDraft ? 'Unversioniert' : ''].filter(Boolean).join(' · ')
 const confirm=()=>{
  try {
   if (all) removeWholeEntry(group,whole.versionIds,hasDraft)
   else update(current=>deleteVersions(current,group.collection,[selected.entry.id]))
   onDeleted()
  } catch (error) {setError(error.message)}
 }
 return <Modal title={`Löschen · ${group.name}`} className="delete-dialog" onClose={onClose}>
  <fieldset className="delete-versions"><legend>Auswahl zum Löschen</legend>
   {states.map(({entry,references})=><label key={entry.id} className={references.length?'version-locked':'delete-choice'}>
    <input type="radio" name="delete-version" checked={choice===entry.id} disabled={references.length>0} onChange={()=>setChoice(entry.id)}/>
    <span><strong>v{entry.version || 1} · {references.length?'Gesperrt':'Löschbar'}</strong>{references.length>0 && <small>{references.join(' · ')}</small>}</span>
   </label>)}
   <label className={blockers.length?'version-locked':'delete-choice'}>
    <input type="radio" name="delete-version" checked={all} disabled={!canDeleteWhole} onChange={()=>setChoice(WHOLE_ENTRY)}/>
    <span><strong>Gesamten Eintrag löschen</strong><small>{summary}</small>{blockers.length>0 && <small>Wird verwendet von {blockers.join(' · ')}</small>}</span>
   </label>
  </fieldset>
  {error && <p role="alert">{error}</p>}
  <footer><button onClick={onClose}>Abbrechen</button><button className="danger" disabled={all ? !canDeleteWhole : !selected || selected.references.length>0} onClick={confirm}>{all?'Gesamten Eintrag löschen':'Gewählte Version löschen'}</button></footer>
 </Modal>
}
export function JsonDialog({mode,document,library,onApply,onClose,parse,saveLabel='Übernehmen'}) {
 const [text,setText]=useState(()=>JSON.stringify(document,null,2)),[applyError,setError]=useState('')
 let error=applyError,candidate
 try{candidate=parse?parse(JSON.parse(text)):validateReferences(readGraph(JSON.parse(text),mode),library)}catch(e){candidate=null;if(!error)error=e.message}
 return <Modal title="JSON-Arbeitskopie" onClose={onClose}><p>Übernahme prüft Syntax, Schema, Typen und Referenzen. Abbrechen verwirft die Arbeitskopie.</p><JsonEditor value={text} onChange={value=>{setText(value);setError('')}}/><p className={error?'error':'hint'} role="status">{error || 'Arbeitskopie ist gültig.'}</p><footer><button onClick={onClose}>Abbrechen</button><button className="primary" disabled={!candidate} onClick={()=>{try{onApply(candidate);onClose()}catch(e){setError(e.message)}}}>{saveLabel}</button></footer></Modal>
}
