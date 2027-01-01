import moduleCatalog from './modules.json' with {type:'json'}
export {moduleCatalog}
import registry from './registry.json' with {type:'json'}
import drill from './drill.json' with {type:'json'}

export const sides = {
  east:[1,0,0], west:[-1,0,0], up:[0,1,0], down:[0,-1,0], south:[0,0,1], north:[0,0,-1]
}
export const labels = {east:'Ost',west:'West',up:'Oben',down:'Unten',south:'Süd',north:'Nord'}
export const opposite = {east:'west',west:'east',up:'down',down:'up',north:'south',south:'north'}
export const axis = side => 'xyz'[sides[side]?.findIndex(Boolean)]
export const add = (a,b) => a.map((v,i)=>v+b[i])
export const sub = (a,b) => a.map((v,i)=>v-b[i])
export const times = (a,n) => a.map(v=>v*n)
const dirs = Object.keys(sides)
const axes=['x','y','z'], bool=['false','true']
export const numbered = (n=1) => Array.from({length:n},(_,i)=>i+1)
export const catalog = Object.create(null)
function register(id,label,kind='solid',fields={}) {
  catalog[id]={id,label,kind,fields:registry[id]||fields}
}
for(const [id,title] of Object.entries({
  andesite_casing:'Andesitgehäuse',brass_casing:'Messinggehäuse',industrial_iron_block:'Industrieeisen',
  purple_seat:'Sitz · Violett',redstone_link:'Redstone-Verbindung',display_link:'Anzeigeverbindung',
  fluid_tank:'Flüssigkeitstank',item_vault:'Lager',encased_chain_drive:'Kettenantrieb'
})) register('create:'+id,title)
for(const [id,title] of Object.entries({shaft:'Welle',cogwheel:'Zahnrad',large_cogwheel:'Großes Zahnrad',
  clutch:'Kupplung',gearshift:'Gangschaltung',speedometer:'Drehzahlmesser',stressometer:'Belastungsmesser',
  mechanical_pump:'Mechanische Pumpe'}))
  register('create:'+id,title,['speedometer','stressometer'].includes(id)?'meter':'shaft')
register('create:gearbox','Getriebe','gear')
register('create:creative_motor','Kreativmotor','out')
register('create:mechanical_drill','Bohrer','in')
register('create:mechanical_bearing','Mechanisches Lager','in')
register('create:belt','Riemen','belt')
register('create_connected:inverted_clutch','Invertierte Kupplung','shaft')
register('create_connected:brass_gearbox','Messinggetriebe','gear')
register('createpropulsion:redstone_transmission','Redstone-Getriebe','shaft')
register('createpropulsion:wing','Tragfläche')
register('createpropulsion:thruster','Triebwerk')
register('cavwb:variable_weight_block','Gewichtsblock','solid',{dirty:bool,facing:dirs})
register('minecraft:oak_log','Eichenstamm','solid',{axis:axes})
register('minecraft:barrel','Fass','solid',{facing:dirs,open:bool})
register('minecraft:iron_block','Eisenblock')
register('minecraft:redstone_block','Redstoneblock')
register('tracks:track_mount','Kettenhalterung','track')
register('offroad:borehead_bearing','Bohrkopflager','bearing')
register('offroad:rockcutting_wheel','Schneidrad','wheel')
register('offroad:wheel_mount','Radhalterung')
register('aeroworks:control_desk','Steuerungspult','pult')
register('aeroworks:control_stand','Steuerstand','pult')
register('aeroworks:gyroscope','Gyroskop')
register('teutonlib:peripheral_link','Peripheral Link')
for (const [id,label] of [['basic','Basismotor'],['advanced','Fortgeschrittener Motor'],['reinforced','Verstärkter Motor']]) {
  register('create_new_age:'+id+'_motor',label,'out')
  if(id!=='reinforced') register('create_new_age:'+id+'_motor_extension',label+' · Erweiterung','out')
}
for(const [id,label] of Object.entries({wooden_propeller:'Holzpropeller',andesite_propeller:'Andesitpropeller',
  smart_propeller:'Intelligenter Propeller',propeller_bearing:'Propellerlager',gyroscopic_propeller_bearing:'Gyro-Propellerlager'}))
  register('aeronautics:'+id,label,'in')
for(const [id,label] of Object.entries({gimbal:'Lagesensor',velocity:'Geschwindigkeitssensor',altitude:'Höhensensor',laser:'Lasersensor'}))
  register('simulated:'+id+'_sensor',label,'sensor')
// Registry values were collected by VehicleGameTest. The first entry is the game default.
for(const id of Object.keys(registry)){
  if(catalog[id])continue
  const path=id.split(':')[1]
  const label=path.replaceAll('_',' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
  const kind=/(?:^|_)(?:shaft|cogwheel|clutch|chain_drive|gearshift)$/.test(path)?'shaft':
    path.endsWith('_gearbox')?'gear':path.endsWith('_bearing')?'in':'solid'
  register(id,label,kind)
}
for(const item of Object.values(catalog)){
  item.sample=drill.find(b=>b.block===item.id)
}

export function portType(cell,face){
  const k=catalog[cell?.block]?.kind, s=cell?.state || {}, a=axis(face)
  if(cell.block==='create:mechanical_pump'&&axis(s.facing)===a)return 'Flüssigkeit'
  if(cell.block?.endsWith('fluid_pipe')&&s[face]==='true')return 'Flüssigkeit'
  if(k==='meter'&&bearingAxis(s)===a)return 'Welle'
  if(k==='shaft' && (s.axis || axis(s.facing))===a || k==='gear' && s.axis!==a ||
    k==='out' && face===s.facing || k==='in' && face===opposite[s.facing] ||
    k==='track' && face===opposite[s.facing] || k==='bearing' && a===bearingAxis(s))return 'Welle'
  if(k==='bearing' && face===s.facing)return 'Bohrkopf'
  if(k==='pult' && a!=='y' && a!==axis(s.facing))return 'Pultreihe'
  if(cell?.block?.startsWith('create_new_age:') && face===opposite[s.facing])return 'Energie'
  return 'Anbau'
}
function bearingAxis(s){
  const available=['x','y','z'].filter(a=>a!==axis(s.facing))
  return available[s.axis_along_first==='true'?0:1]
}
export function orient(block,face,prev={}){
  const def=catalog[block], a=axis(face)
  const state={...Object.fromEntries(Object.entries(def.fields).map(([k,v])=>[k,v[0]])),...prev}
  if(def.fields.axis?.includes(a))state.axis=def.kind==='gear'?(a==='y'?'x':'y'):a
  if(def.fields.facing?.includes(face))state.facing=face
  if(['bearing','meter'].includes(def.kind) && bearingAxis(state)!==a){
    state.facing=a==='z'?'east':'south'
    state.axis_along_first='true'
    if(bearingAxis(state)!==a)state.axis_along_first='false'
  }
  return state
}
export function newBlock(id,block,face='east'){
  const def=catalog[block], data=structuredClone(def.sample?.data)
  if(data?.Modules)data.Modules=[]
  if(data?.Controller)delete data.Controller
  return {id,kind:'BLOCK',block,at:[0,0,0],state:orient(block,face),...(data?{data}:{})}
}

export const moduleItems=Object.fromEntries(Object.entries(moduleCatalog).map(([id,m])=>[id,m.item]))
