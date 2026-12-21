import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {root} from './common.mjs'
import {buildLuaProject} from './lua-project.mjs'

const snapshot=join(root,'aeroworks')
const catalogPath=join(root,'adapters/copycat/web/src/cc-aeroworks.api.json')
const name='CC-Aeroworks'
const repository='https://github.com/TeutonStudio/CC-Aeroworks'
const hash=(value,algorithm='sha256')=>createHash(algorithm).update(value).digest('hex')

const demos={
  'local-desk': ['Pult inspizieren','Verkabelt','Erreichbares ControlDesk'],
  'network-basics': ['Pultnetz erkunden','Eingebettet','Aktives Pultnetz'],
  'channels-demo': ['Logische Kanäle lesen','Eingebettet','cc_aeroworks.channels'],
  'wires-demo': ['Drahtkanäle lesen','Eingebettet','cc_aeroworks.wires'],
  'telemetry-read': ['Telemetrie auslesen','Eingebettet','Create-Telemetriequellen'],
  'control-override-demo': ['Steuerung vorübergehend übernehmen','Eingebettet','Mindestens ein freier Steuerkanal',true],
  dashboard: ['Anzeige für eine Eingabe','Verkabelt oder eingebettet','Numerischer Eingang und Anzeige',true],
  'pixel-test': ['Pixelraster testen','Verkabelt oder eingebettet','Erreichbare Anzeige',true],
  'touch-test': ['Tippen und zeichnen','Display-Handler','Touchfähige Advanced-Anzeige mit aktivierter Anzeigeeingabe',true],
  'input-monitor': ['Eingaben beobachten','Verkabelt oder eingebettet','Numerische Eingänge'],
  'embedded-console': ['Eingebautes Pult inspizieren','Eingebettet','Aktives Pultnetz'],
  'multiblock-dashboard': ['Pulte im Netz beobachten','Verkabelt oder eingebettet','Erreichbare Pulte'],
  'telemetry-dashboard': ['Telemetrie-Dashboard','Eingebettet','Create-Telemetrie, optional Create: Simulated'],
}

const names=Object.keys(demos)
function verifyFiles(directory){
  const files=readdirSync(directory).filter(name=>name.endsWith('.lua')).sort()
  if(files.join('\n')!==names.map(id=>id+'.lua').sort().join('\n'))throw new Error('Das CC-Aeroworks-Demoset hat sich geändert.')
}

function sync(source){
  const examples=join(source,'examples/cc')
  verifyFiles(examples)
  mkdirSync(snapshot,{recursive:true})
  const catalog=join(source,'src/main/resources/assets/cc_aeroworks/ccvisual.api.json')
  copyFileSync(catalog,catalogPath)
  const files={}
  for(const id of names){
    const file=id+'.lua'
    copyFileSync(join(examples,file),join(snapshot,file))
    files[file]=hash(readFileSync(join(snapshot,file)))
  }
  writeFileSync(join(snapshot,'source.json'),JSON.stringify({
    repository,version:'1.6.0',catalogSha256:hash(readFileSync(catalog)),files,
  },null,2)+'\n')
}

export function aeroworksDemoProjects(){
  const {version,catalogSha256,files}=JSON.parse(readFileSync(join(snapshot,'source.json'),'utf8'))
  const catalog=readFileSync(catalogPath)
  verifyFiles(snapshot)
  if(hash(catalog)!==catalogSha256 || JSON.parse(catalog).version!==version)throw new Error('CC-Aeroworks-Katalog stimmt nicht mit der festgelegten Quelle überein.')
  return names.map(id=>{
    const file=id+'.lua'
    const text=readFileSync(join(snapshot,file),'utf8')
    if(hash(text)!==files[file])throw new Error('Prüfsumme für '+file+' stimmt nicht.')
    const [title,mode,prerequisite,writes=false]=demos[id]
    const metadata={id,title,mode,prerequisite,writes,requirements:['cc_aeroworks@'+version],entrypoint:file,
      startMode:mode==='Display-Handler'?'display-handler':'program'}
    const project=buildLuaProject({[file]:text},{
      name:name+' · '+title,revision:hash(text,'sha1'),repository,license:'All Rights Reserved · CC-Aeroworks / TeutonStudio',
    })
    return {slug:'cc-aeroworks-'+id,metadata,project:{...project,slug:'cc-aeroworks-'+id,metadata}}
  })
}

export function buildAeroworksDemos(directory){
  mkdirSync(directory,{recursive:true})
  const projects=aeroworksDemoProjects()
  const items=projects.map(({slug,metadata,project})=>{
    writeFileSync(join(directory,slug+'.json'),JSON.stringify(project)+'\n')
    return {...metadata,slug,graph:'module:'+metadata.entrypoint}
  })
  writeFileSync(join(directory,'cc-aeroworks.json'),JSON.stringify(items)+'\n')
  return items
}

if(process.argv[2]==='--sync' && process.argv[3])sync(resolve(process.argv[3]))
