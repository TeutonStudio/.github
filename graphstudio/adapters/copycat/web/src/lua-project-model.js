export const luaProjectRelations = {
  contains:'Enthält', entrypoint:'Startet', require:'Lädt Modul',
  definition:'Definiert Funktion', call:'Ruft Funktion auf', argument:'Übergibt Funktion'
}

export function projectReference(project,node) {
  const ref=node?.libraryReference
  if(!ref || ref.collection!=='luaProject' || ref.revision!==project.revision)return null
  const destination=Object.hasOwn(project.documents,ref.documentId) ? project.documents[ref.documentId] : null
  return destination?.version===ref.version ? destination : null
}

export function validateLuaProject(project) {
  if(project?.format!=='graphstudio.lua-project' || project.schema!==1 ||
      !/^[a-f0-9]{40}$/.test(project.revision) || !project.documents?.[project.root] ||
      !project.files || typeof project.name!=='string')throw new Error('Das Lua-Projekt hat ein ungültiges Format.')
  for(const [id,document] of Object.entries(project.documents)) {
    if(id!==document.id || !Array.isArray(document.graph?.nodes) || !Number.isSafeInteger(document.version)) {
      throw new Error('Ungültiger Lua-Graph: '+id)
    }
    if(document.file) {
      const file=Object.hasOwn(project.files,document.file) && project.files[document.file]
      if(typeof file!=='string' || !Number.isSafeInteger(document.start) || !Number.isSafeInteger(document.end)
          || document.start<0 || document.end<document.start || document.end>file.length) {
        throw new Error('Ungültiger Quellbereich: '+id)
      }
    }
    for(const node of document.graph.nodes) {
      if(!projectReference(project,node))throw new Error('Graphreferenz ohne passende Version: '+node.name)
    }
  }
  return project
}

export function projectSource(project,document) {
  return document.file ? project.files[document.file].slice(document.start,document.end) : ''
}

export function projectSourceUrl(project,document,line=document.line) {
  if(project.metadata || !document.file || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(project.repository))return null
  return project.repository+'/blob/'+project.revision+'/'+document.file.split('/').map(encodeURIComponent).join('/')+'#L'+line
}

const projectLoads=new Map()
export function isLuaProjectName(name) {
  return typeof name==='string' && (name==='cc-mek-scada' || /^cc-aeroworks-[a-z]+(?:-[a-z]+)*$/.test(name))
}
export function loadLuaProject(name='cc-mek-scada') {
  if(!isLuaProjectName(name))return Promise.reject(new Error('Unbekanntes Lua-Projekt.'))
  if(!projectLoads.has(name)){
    const loading=fetch('../lua-projects/'+name+'.json').then(response=>{
      if(!response.ok)throw new Error('Das Lua-Projekt wurde in dieser Vorschau noch nicht bereitgestellt.')
      return response.json()
    }).then(validateLuaProject).catch(error=>{projectLoads.delete(name);throw error})
    projectLoads.set(name,loading)
  }
  return projectLoads.get(name)
}
