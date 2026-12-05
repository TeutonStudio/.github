// Additive migration of PR #11 workspace fields. No database or native dependencies.
const canonical = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(canonical) : Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]))
  : value
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
const identity=e=>e.documentId||e.id

export function migrateLegacyScripts(value, importScript) {
  const next={...value,drafts:{...value.drafts},graphs:[...value.graphs]}
  const versions=value.scriptVersions??[]
  if(!Array.isArray(versions)||versions.length>500)throw new Error('Ungültige Skriptversionen (maximal 500)')
  for(const entry of versions) {
    if(!entry||!Number.isSafeInteger(entry.version)||entry.version<1)throw new Error('Ungültige Skriptversion')
    const document=importScript(entry.graph), key=document.id+'@'+entry.version, id='script:'+key
    const candidates=[...next.graphs,...next.nodeGroups].filter(e=>e.legacyScriptKey===key||e.id===id||identity(e)===document.id&&(e.version||1)===entry.version)
    if(candidates.length) {
      // Do not alias a different frozen graph or a different collection.
      if(candidates.length!==1||!next.graphs.includes(candidates[0])||identity(candidates[0])!==document.id||(candidates[0].version||1)!==entry.version||!equal(candidates[0].document,document))
        throw new Error('Unveränderliche Skriptversion kollidiert: '+key)
      continue
    }
    next.graphs.push({id,documentId:document.id,version:entry.version,name:document.name,mode:'building',document,materials:{},references:[],legacyScriptKey:key})
  }
  if(next.graphs.length>500)throw new Error('Die migrierte Bibliothek überschreitet 500 Speicherstände.')
  if(value.scriptDraft!=null) {
    const document=importScript(value.scriptDraft),existing=Object.values(next.drafts)
    if(!existing.some(e=>e.fileIdentity===document.id&&equal(e.document,document))) {
      const occupied=id=>Object.hasOwn(next.drafts,'building:'+id)||existing.some(e=>e.fileIdentity===id)
      let fileIdentity=document.id
      // Never replace an active draft, even if it shares an identity.
      if(occupied(fileIdentity)) {
        const stem='legacy-script-draft:'+document.id
        fileIdentity=stem
        for(let i=2;occupied(fileIdentity)||[...next.graphs,...next.nodeGroups].some(e=>identity(e)===fileIdentity);i++)fileIdentity=stem+':'+i
      }
      const entry={mode:'building',document,materials:{},references:[],fileIdentity}
      next.drafts['building:'+fileIdentity]=entry
      if(!next.drafts.graph&&!next.drafts.building&&!next.drafts.form)next.drafts.graph=entry
    }
  }
  delete next.scriptVersions;delete next.scriptDraft
  return next
}
