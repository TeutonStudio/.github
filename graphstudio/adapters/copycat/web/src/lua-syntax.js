import lua from 'luaparse'
import {quote} from './lua-graph.mjs'

export const syntaxKinds = {
  LUA_SYNTAX: 'Lua-Syntax',
  LUA_SYNTAX_ERROR: 'Fehler · Lua',
  LUA_SYNTAX_STATEMENT: 'Lua-Anweisung',
  LUA_SYNTAX_EXPRESSION: 'Lua-Ausdruck',
  LUA_SYNTAX_NAME: 'Lua-Name',
}
export const syntaxPalette = Object.keys(syntaxKinds).filter(kind=>kind!=='LUA_SYNTAX')
export const isLuaSyntax = node => Object.hasOwn(syntaxKinds,node?.kind)
export const parseLua = source => lua.parse(source,{luaVersion:'5.3',ranges:true,locations:true,comments:false})
export const syntaxPorts = node => node.params.ports
export const syntaxDefinition = node => ({label:syntaxKinds[node.kind],output:node.params?.output || 'LUA_EXPRESSION'})

export function syntaxErrorParams(message='Ungültiges Argument',conditional=false){
  const action='error('+quote(message)+')'
  return {output:'LUA_STATEMENT',message,
    ports:conditional?[{id:'condition',label:'Fehler wenn',type:'LUA_EXPRESSION'}]:[],
    pieces:conditional?['if ',' then '+action+' end']:[action]}
}

export function newSyntax(kind,id,x,y) {
  if(kind==='LUA_SYNTAX_ERROR')return {id,kind,x,y,name:'',inputs:[],scriptInputs:{},params:syntaxErrorParams()}
  const values = {
    LUA_SYNTAX_STATEMENT:['LUA_STATEMENT','print("Text")'],
    LUA_SYNTAX_EXPRESSION:['LUA_EXPRESSION','0'],
    LUA_SYNTAX_NAME:['LUA_NAME','wert']
  }
  const [output,text]=values[kind] || ['LUA_EXPRESSION','0']
  return {id,kind,x,y,name:'',inputs:[],scriptInputs:{},params:{output,ports:[],pieces:[text]}}
}

const outputTypes=new Set(['LUA_CHUNK','LUA_BLOCK','LUA_STATEMENT','LUA_EXPRESSION','LUA_NAME','LUA_PART','LUA_LINK'])
export function acceptsSyntax(from,to) {
  return from==='LUA_NAME' && to==='LUA_EXPRESSION'
}
export function checkSyntaxNode(node) {
  const {output,ports,pieces,inline}=node.params || {}
  if(node.kind==='LUA_SYNTAX_ERROR'){
    const expected=syntaxErrorParams(node.params?.message,!!ports?.length)
    if(typeof node.params?.message!=='string'||output!==expected.output||inline||
       !Array.isArray(ports)||ports.length!==expected.ports.length||
       ports.some(p=>p?.id!=='condition'||p.type!=='LUA_EXPRESSION'||p.optional)||
       JSON.stringify(pieces)!==JSON.stringify(expected.pieces))throw Error('Ungültiger Lua-Fehlerknoten')
  }
  if(!outputTypes.has(output) || !Array.isArray(ports) || ports.length>64 ||
      !Array.isArray(pieces) || pieces.length!==ports.length+1 ||
      pieces.some(piece=>typeof piece!=='string') ||
      ports.some(port=>!port || !/^[\w-]{1,48}$/.test(port.id) || typeof port.label!=='string' || !outputTypes.has(port.type)) ||
      new Set(ports.map(port=>port.id)).size!==ports.length ||
      (inline && (!node.libraryReference?.documentId || ports.length))) {
    throw new Error('Ungültiger Lua-Syntaxknoten: '+node.id)
  }
}

export function renderLuaSyntax(document,{selected='',resolve}={}) {
  const active=new Set()
  let budget=60_000,textLength=0
  const piece=text=>{
    textLength+=text.length
    if(textLength>16_000_000)throw new Error('Der Lua-Export überschreitet 16 MB Quelltext.')
    return text
  }
  function render(card,target) {
    const identity=card.studio?.luaSource?.identity || card.id
    if(active.has(identity))throw new Error('Zyklus zwischen Lua-Definitionen: '+card.name)
    active.add(identity)
    const nodes=new Map(card.graph.nodes.map(node=>[node.id,node]))
    const root=target || card.graph.nodes.find(node=>node.resultType==='PROGRAM')?.resultSource
    function emit(id,ancestors=new Set()) {
      if(--budget<0 || ancestors.size>512 || active.size>128)throw new Error('Lua-Export überschreitet das Größenlimit.')
      if(ancestors.has(id))throw new Error('Zyklus zwischen Lua-Syntaxknoten: '+id)
      const node=nodes.get(id)
      if(!isLuaSyntax(node))throw new Error('Lua-Syntax am Eingang fehlt: '+(node?.name || id || 'Ergebnis'))
      const {ports,pieces,inline}=node.params
      if(inline) {
        const replacement=resolve?.(node.libraryReference,node)
        return replacement ? render(replacement) : piece(pieces[0])
      }
      const next=new Set([...ancestors,id])
      return ports.reduce((text,port,index)=>{
        const source=node.scriptInputs[port.id]
        if(!source && !port.optional)throw new Error('Lua-Eingang offen: '+(node.name || syntaxKinds[node.kind])+' / '+port.label)
        return text+(source ? emit(source,next) : '')+piece(pieces[index+1])
      },piece(pieces[0]))
    }
    try {return emit(root)}
    finally {active.delete(identity)}
  }
  return render(document,selected)
}

export function exportLuaSyntax(document,{selected='',resolve}={}) {
  const text=renderLuaSyntax(document,{selected,resolve})
  if(selected)return text
  const source=document.studio?.luaSource
  // Lua allows anonymous functions only as expressions. Return that value
  // when exporting it as a standalone chunk, but not when embedding it.
  const code=source?.wrap==='expression' ? 'return '+text+'\n' : text
  if(source?.kind==='fragment' && !source.wrap)return code
  try {parseLua(code)}
  catch(error) {throw new Error('Ungültiges Lua im Export: '+error.message)}
  return code
}

// Preserve the exact inlined bodies when exporting or freezing a version.
export function freezeLuaSources(document,resolve) {
  if(!document.studio?.luaSource || !resolve)return document
  const nodes=document.graph.nodes.map(node=>{
    if(!isLuaSyntax(node) || !node.params.inline)return node
    const draft=resolve(node.libraryReference,node)
    if(!draft)return node
    return {...node,params:{...node.params,pieces:[renderLuaSyntax(draft,{resolve})],frozen:true}}
  })
  return {...document,graph:{...document.graph,nodes}}
}

// A nested function can be edited directly from the project search. If its
// owner has never been opened, apply the edited descendant at its exact span
// inside the unedited reference text. Draft ancestors still own their wiring.
export function luaDraftResolver(entries) {
  const sources=new Map()
  for(const entry of entries) {
    const source=entry?.document?.studio?.luaSource
    if(source && source.identity===entry.fileIdentity)sources.set(source.identity,entry.document)
  }
  return (ref,node)=>{
    if(sources.has(ref.documentId))return sources.get(ref.documentId)
    if(!node || node.params.frozen || !Number.isInteger(ref.start) || node.params.pieces[0].length!==ref.end-ref.start)return null
    const descendants=[...sources.values()].map(document=>document.studio.luaSource).filter(source=>
      source.revision===ref.revision && source.file===ref.file &&
      source.start>=ref.start && source.end<=ref.end && (source.start>ref.start || source.end<ref.end)
    ).sort((a,b)=>a.start-b.start || b.end-a.end)
    if(!descendants.length)return null
    const original=node.params.pieces[0], pieces=[], ports=[], scriptInputs={}, nodes=[]
    let cursor=ref.start
    for(const source of descendants) {
      if(source.start<cursor)continue
      const id='part_'+ports.length
      pieces.push(original.slice(cursor-ref.start,source.start-ref.start))
      cursor=source.end
      ports.push({id})
      scriptInputs[id]=id
      nodes.push({id,kind:'LUA_SYNTAX',libraryReference:{documentId:source.identity},params:{inline:true}})
    }
    pieces.push(original.slice(cursor-ref.start))
    nodes.push({id:'source',kind:'LUA_SYNTAX',params:{pieces,ports},scriptInputs})
    return {id:ref.documentId,name:ref.name,graph:{nodes:[...nodes,{resultType:'PROGRAM',resultSource:'source'}]}}
  }
}
