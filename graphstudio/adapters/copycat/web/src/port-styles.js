import { editorContract } from './studio-engine.mjs'
export const portStyles = {...editorContract().portStyles,SCRIPT:{name:'Skript',symbol:'◇',color:'#e8b85d'},PROGRAM:{name:'Lua-Programm',symbol:'◆',color:'#e8b85d'},NUMBER:{name:'Dezimalzahl',symbol:'#',color:'#8ecf70'},STRING:{name:'Text',symbol:'T',color:'#66b5ff'},VALUE:{name:'Unbestimmt',symbol:'?',color:'#a2abb1'}}
Object.assign(portStyles,{
  NO_OUTPUT:{name:'Kein Ausgang',symbol:'!',color:'#ff9587'},
  VEHICLE_BLOCK:{name:'Block',symbol:'⬡',color:'#87e2cc'},
  VEHICLE_SIDE:{name:'Blockseite',symbol:'◩',color:'#ffc95b'},
  HANDLE:{name:'Geräte-Handle',symbol:'↪',color:'#69c6ac'},
  TABLE:{name:'Lua-Tabelle',symbol:'{}',color:'#8cc8ef'},
  NIL:{name:'nil',symbol:'∅',color:'#a9c5d0'},
  ANY:{name:'Lua-Wert',symbol:'?',color:'#a9c5d0'},
  CALL_RESULT:{name:'Aufruf',symbol:'◇',color:'#e8b85d'},
  LUA_CHUNK:{name:'Lua-Datei',symbol:'▣',color:'#d2a3ed'},
  LUA_BLOCK:{name:'Lua-Block',symbol:'▤',color:'#e4b46e'},
  LUA_STATEMENT:{name:'Lua-Anweisung',symbol:'◇',color:'#e4b46e'},
  LUA_EXPRESSION:{name:'Lua-Ausdruck',symbol:'ƒ',color:'#8cc8ef'},
  LUA_NAME:{name:'Lua-Name',symbol:'a',color:'#8cc8ef'},
  LUA_PART:{name:'Lua-Syntaxelement',symbol:'·',color:'#a9c5d0'},
  LUA_LINK:{name:'Lua-Graphreferenz',symbol:'↗',color:'#d2a3ed'},
})
export function semanticType(raw = '') {
  if(!raw || raw==='VALUE')return 'VALUE'
  if(raw.startsWith('RESULT_OF:'))return 'CALL_RESULT'
  if(raw.includes('|'))return 'ANY'
  if (Object.hasOwn(portStyles,raw)) return raw
  if(raw==='BOOLEAN'||raw==='ROOF_TEMPLATE')return raw
  if(raw==='VALUE')return 'VALUE'
  if (raw === 'shape' || raw === 'COPYCAT' || raw.startsWith('COPYCAT_')) return 'shape'
  if (['rotation', 'mirroring', 'position', 'transformation'].includes(raw.toLowerCase())) return raw.toLowerCase()
  if (raw === 'INT') return 'INT'
  if (raw.startsWith('SEGMENT') || ['WALL', 'PATTERN', 'FLOOR', 'CEILING', 'ROTATION_SEGMENT'].includes(raw)) return 'segment'
  if (['ROOM', 'BAY_WINDOW', 'ROOM_LAYOUT', 'ROOM_GEOMETRY'].includes(raw)) return 'room'
  if (raw === 'STOREY') return 'storey'
  if (raw.startsWith('ROOF') || raw === 'DORMER') return 'roof'
  if (raw === 'AREA') return 'AREA'
  if (raw.toLowerCase() === 'material') return 'material'
  return 'structure'
}
export const portStyle = raw => portStyles[semanticType(raw)]
