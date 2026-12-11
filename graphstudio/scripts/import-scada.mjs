import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildLuaProject} from './lua-project.mjs'

const revision='46b42c04c5d894384aa07c209b53c0932e0a8dcd'
const repository='https://github.com/MikaylaFischler/cc-mek-scada'
const root=fileURLToPath(new URL('../',import.meta.url))
const [checkout,output]=process.argv.slice(2)
if(!checkout || process.argv.length>4)throw new Error('npm run lua:scada -- <cc-mek-scada-Checkout> [Ausgabedatei]')
const git=(...args)=>execFileSync('git',args,{cwd:resolve(checkout),encoding:'utf8',maxBuffer:24_000_000})
const paths=git('ls-tree','-r','--name-only','-z',revision).split('\0').filter(path=>path.endsWith('.lua'))
if(!paths.length)throw new Error('Der festgelegte Stand enthält keine Lua-Dateien.')
const files=Object.fromEntries(paths.map(path=>[path,git('show',revision+':'+path)]))
const project=buildLuaProject(files,{name:'cc-mek-scada',revision,repository,license:git('show',revision+':LICENSE')})
const target=output ? resolve(output) : resolve(root,'.cache/lua-projects/cc-mek-scada.json')
mkdirSync(dirname(target),{recursive:true})
writeFileSync(target,JSON.stringify(project)+'\n')
const documents=Object.values(project.documents)
const nodes=documents.flatMap(document=>document.graph.nodes)
console.log(JSON.stringify({
  target,revision,modules:paths.length,functions:documents.filter(graph=>graph.kind==='function').length,
  folders:documents.filter(graph=>graph.kind==='folder').length,references:nodes.length,
  calls:nodes.filter(node=>node.relation==='call').length,requires:nodes.filter(node=>node.relation==='require').length
},null,2))
