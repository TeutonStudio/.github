import {acceptsSyntax} from './lua-syntax.js'
import {compatible} from './lua-graph.mjs'
export function acceptsValue(port,entry) {
 const actual=entry?.outputType
 return actual!=null && actual!=='VALUE' && (port?.types || []).some(expected=>compatible(actual,expected,entry.node?.kind?.slice(4)) || acceptsSyntax(actual,expected) || actual==='ROOF'&&expected==='WALL')
}
