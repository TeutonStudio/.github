import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {root} from './common.mjs'
import {aeroworksDemoProjects} from './aeroworks-demos.mjs'

const [directory,web=join(root,'.cache/copycat-build/web')]=process.argv.slice(2)
if(!directory)throw new Error('Zielverzeichnis für die Pult-Exporte angeben.')
mkdirSync(directory,{recursive:true})
const moduleAt=(name)=>import(pathToFileURL(resolve(web,'src',name)))
const [{graphPack,zipGraphPack},{importScript,importLuaProjectCard,compileStudio},{createLuaEditorProject},examples]=await Promise.all([
  moduleAt('graph-pack.js'),moduleAt('studio-graph.js'),moduleAt('lua-project-editor.js'),moduleAt('aeroworks-examples.js'),
])
const library={forms:{},modules:{}}
async function save(id,document,project){
  const entries=graphPack({document,mode:'building',library,workspace:{drafts:{}},project})
  const lua=compileStudio(document,library,'',(reference)=>project?importLuaProjectCard(project.fromReference(reference)):null)
  writeFileSync(join(directory,id+'.lua'),lua)
  const zip=await zipGraphPack(entries)
  writeFileSync(join(directory,id+'.graphpack'),new Uint8Array(await zip.arrayBuffer()))
}
for(const {metadata,project} of aeroworksDemoProjects()){
  const editor=createLuaEditorProject(project)
  await save(metadata.id,importLuaProjectCard(editor.card('module:'+metadata.entrypoint)),editor)
}
for(const {id} of examples.aeroworksTypedExamples){
  const document=examples.aeroworksTypedDocument(importScript(examples.aeroworksTypedGraph(id)),id)
  await save('typed-'+id,document)
}
console.log('13 Demo-Projekte und 6 typisierte Beispiele als Lua und Graphpack exportiert.')
