import {parseLua} from './lua-syntax.js'
import {projectReference} from './lua-project-model.js'

const labels={
  Chunk:'Lua-Datei', Block:'Anweisungsblock', List:'Eingangsliste', FunctionDeclaration:'Funktion',
  LocalStatement:'Lokale Zuweisung', AssignmentStatement:'Zuweisung', CallStatement:'Aufrufanweisung',
  CallExpression:'Funktionsaufruf', TableCallExpression:'Aufruf mit Tabelle', StringCallExpression:'Aufruf mit Text',
  IfStatement:'Bedingung', IfClause:'Wenn', ElseifClause:'Sonst wenn', ElseClause:'Sonst',
  ForNumericStatement:'Numerische Schleife', ForGenericStatement:'Iterator-Schleife', WhileStatement:'While-Schleife',
  RepeatStatement:'Repeat-Schleife', DoStatement:'Do-Block', ReturnStatement:'Rückgabe', BreakStatement:'Abbruch',
  GotoStatement:'Sprung', LabelStatement:'Sprungziel', BinaryExpression:'Rechen- oder Vergleichsausdruck',
  LogicalExpression:'Boolean-Ausdruck', UnaryExpression:'Einstelliger Operator', Identifier:'Name',
  IndexExpression:'Tabellenindex', MemberExpression:'Tabellenfeld', TableConstructorExpression:'Tabelle',
  TableKey:'Tabelleneintrag mit Schlüssel', TableKeyString:'Benannter Tabelleneintrag', TableValue:'Tabelleneintrag',
  StringLiteral:'Text', NumericLiteral:'Zahl', BooleanLiteral:'Boolean', NilLiteral:'Nil', VarargLiteral:'Variable Argumente',
}
const fields={
  body:'Anweisung', clauses:'Zweig', identifier:'Name', name:'Name', parameters:'Parameter',
  condition:'Bedingung', variables:'Ziel', variable:'Zähler', init:'Wert', expression:'Aufruf',
  base:'Basis', arguments:'Argument', argument:'Argument', fields:'Eintrag',
  key:'Schlüssel', value:'Wert', index:'Index', left:'Links', right:'Rechts',
  start:'Start', end:'Ende', step:'Schritt', iterators:'Iterator', label:'Sprungziel',
}
const expressions=/Expression$|Literal$/
const portType=node=>node.type==='Identifier'?'LUA_NAME':
  node.type==='FunctionDeclaration' && !node.identifier || expressions.test(node.type)?'LUA_EXPRESSION':
    node.type==='Chunk'?'LUA_CHUNK':node.type==='Block'?'LUA_BLOCK':
      /Statement$|^FunctionDeclaration$/.test(node.type)?'LUA_STATEMENT':'LUA_PART'
const isCall=node=>['CallExpression','StringCallExpression','TableCallExpression'].includes(node.type)
const maxVisible=72
export const projectGraphIdentity=(project,id)=>'lua-project:'+project.revision+':'+id

function group(type,items) {
  return {type,range:[items[0].range[0],items.at(-1).range[1]],loc:items[0].loc,items}
}

function children(node) {
  if(node.items)return node.items.map((item,index)=>({node:item,label:(node.type==='Block'?'Anweisung ':'Eintrag ')+(index+1)}))
  return Object.entries(node).flatMap(([key,value])=>{
    if(!Array.isArray(value))return value?.range ? [{node:value,label:fields[key] || key}] : []
    if(!value[0]?.range)return []
    const label=fields[key] || key
    if(key==='body')return [{node:group('Block',value),label:'Block'}]
    if(value.length>12)return [{node:group('List',value),label}]
    return value.map((child,index)=>({node:child,label:label+(value.length>1?' '+(index+1):'')}))
  }).sort((a,b)=>a.node.range[0]-b.node.range[0] || a.node.range[1]-b.node.range[1])
}

function tokenOperator(node,pieces) {
  if(!node.operator)return null
  const index=node.type==='UnaryExpression'?0:1
  const piece=pieces[index]
  const at=piece?.search(/\S/)
  if(at<0 || piece?.trim()!==node.operator)return null
  return {index,offset:at,length:node.operator.length}
}

function textName(node,source) {
  const label=labels[node.type] || node.type
  const text=node.type==='Identifier' || /Literal$/.test(node.type)
    ? source.slice(...node.range).replace(/\s+/g,' ')
    : isCall(node) ? source.slice(...node.base.range).replace(/\s+/g,' ') : node.operator
  return text ? label+' · '+(text.length>36?text.slice(0,35)+'…':text) : label
}

function title(entry) {
  if(entry.kind==='module')return entry.name.length<=64 ? entry.name : '…'+entry.name.slice(-63)
  const suffix=' · '+entry.file.split('/').at(-1)+':'+entry.line
  return entry.name.slice(0,Math.max(1,63-suffix.length))+suffix.slice(-62)
}

function indexModule(text) {
  const root={...parseLua(text),range:[0,text.length]}
  const index=new Map()
  function visit(node) {
    const childrenList=children(node)
    const tree={node,children:childrenList.map(child=>({...visit(child.node),label:child.label}))}
    // Breaking out nested functions preserves their scope and makes module
    // and function cards refer to the same original definition.
    tree.cost=1+tree.children.reduce((sum,child)=>sum+(child.node.type==='FunctionDeclaration'?1:child.cost),0)
    if(node.type==='FunctionDeclaration')index.set(node.range[0],tree)
    return tree
  }
  return {root:visit(root),index}
}

function optsForBlock(tree,parts) {
  return tree.node.type==='Block' ? parts.map(part=>({...part,type:'LUA_STATEMENT',optional:true})) : parts
}

export function createLuaEditorProject(project) {
  const modules=new Map(), cards=new Map(), fragments=new Map()
  const fileIndex=file=>{
    if(!modules.has(file))modules.set(file,indexModule(project.files[file]))
    return modules.get(file)
  }
  const identity=id=>projectGraphIdentity(project,id)
  const refFor=(entry,extra={})=>({
    documentId:identity(entry.id), version:1, collection:'luaProject', revision:project.revision, projectSlug:project.slug,
    name:entry.name, graphId:entry.id, file:entry.file, start:entry.start, end:entry.end, ...extra
  })
  function card(id) {
    if(cards.has(id))return cards.get(id)
    const entry=project.documents[id] || fragments.get(id)?.entry
    if(!entry?.file)return null
    const {root,index}=fileIndex(entry.file)
    const tree=entry.kind==='module'?root:entry.kind==='function'?index.get(entry.start):fragments.get(id).tree
    if(!tree)throw new Error('Lua-Definition fehlt: '+id)
    const file=project.files[entry.file]
    const graphNodes=[], matched=new Set()
    const seenCalls=(entry.graph?.nodes || []).filter(node=>node.relation!=='definition')
    function add(tree,depth,limit,root=false) {
      const ast=tree.node
      const {range:[start,end]}=ast
      const nodeId='lua_'+graphNodes.length
      const output=portType(ast)
      const name=textName(ast,file)
      const node={id:nodeId,kind:'LUA_SYNTAX',name,x:680-depth*280,y:0,
        inputs:[],scriptInputs:{},params:{output,ports:[],pieces:[file.slice(start,end)]}}
      graphNodes.push(node)
      const definition=ast.type==='FunctionDeclaration'&&!root && project.documents['module:'+entry.file+'#'+start]
      const maxChildren=32
      if(!root && (definition || tree.children.length && (tree.children.length>maxChildren || tree.children.length>=limit || depth>=4 && tree.cost>8))) {
        const graphId='fragment:'+entry.file+'#'+start+':'+end+':'+ast.type
        const destination=definition || {id:graphId,kind:'fragment',name,file:entry.file,line:ast.loc?.start.line || entry.line,start,end}
        if(!definition) fragments.set(graphId,{entry:destination,tree})
        node.name=destination.name
        node.libraryReference=refFor(destination,definition?{relation:'definition'}:{relation:'fragment',parents:[...(fragments.get(id)?.parents || []),id]})
        if(!definition) fragments.get(graphId).parents=node.libraryReference.parents
        node.params.inline=true
        return nodeId
      }
      if(isCall(ast)) {
        const callee=file.slice(...ast.base.range)
        const line=ast.loc.start.line
        const argument=Array.isArray(ast.arguments) ? ast.arguments[0] : ast.argument
        const spec=argument?.type==='StringLiteral'
          ? argument.raw.match(/^(['"])([\w./-]+)\1$/)?.[2] || argument.raw.match(/^\[(=*)\[([\w./-]+)\]\1\]$/)?.[2]
          : null
        const ref=seenCalls.find(candidate=>candidate.lines.includes(line) &&
          (candidate.name===callee || ['entrypoint','require'].includes(candidate.relation) &&
            candidate.name===spec && ['require','shell.execute','shell.run','dofile','loadfile'].includes(callee)))
        if(ref) {
          const destination=projectReference(project,ref)
          if(destination) {
            matched.add(ref.id)
            node.libraryReference=refFor(destination,{relation:ref.relation})
          }
        }
      }
      let cursor=start
      const pieces=[], ports=[]
      const groupSize=Math.max(12,Math.ceil(tree.children.length/24))
      const parts=tree.children.length>maxChildren
        ? Array.from({length:Math.ceil(tree.children.length/groupSize)},(_,index)=>{
          const section=tree.children.slice(index*groupSize,(index+1)*groupSize)
          const block=group(ast.type==='Block'?'Block':'List',section.map(child=>child.node))
          return {node:block,children:section,cost:1+section.reduce((sum,child)=>sum+child.cost,0),label:'Abschnitt '+(index+1)}
        }) : tree.children
      let budget=limit-1
      for(const [index,child] of parts.entries()) {
        const [from,to]=child.node.range
        if(from<cursor || to>end)throw new Error('Überlappende Lua-Syntax in '+entry.file+' bei '+start)
        pieces.push(file.slice(cursor,from))
        const port={id:'part_'+ports.length,label:child.label,type:portType(child.node)}
        ports.push(port)
        const before=graphNodes.length
        node.scriptInputs[port.id]=add(child,depth+1,Math.floor(budget/(parts.length-index)))
        budget-=graphNodes.length-before
        cursor=to
      }
      pieces.push(file.slice(cursor,end))
      const op=tokenOperator(ast,pieces)
      node.params={output,ports:ast.type==='Block' && tree.children.length<=maxChildren ? optsForBlock(tree,ports):ports,pieces,
        ...(op?{operator:op}:{}),...(ast.type==='Block' && tree.children.length<=maxChildren?{block:true}:{})}
      return nodeId
    }
    const rootId=add(tree,0,maxVisible,true)
    const columns=new Map()
    for(const node of graphNodes) {
      node.y=columns.get(node.x) || 0
      columns.set(node.x,node.y+Math.max(100,67+node.params.ports.length*22))
    }
    // Keep references for callback arguments and calls not visible at this
    // level available as independent navigation nodes.
    let linkIndex=0
    for(const ref of seenCalls.filter(ref=>!matched.has(ref.id))) {
      const destination=projectReference(project,ref)
      if(!destination)continue
      graphNodes.push({id:'lua_link_'+ref.id,kind:'LUA_SYNTAX',name:ref.name,x:1250+Math.floor(linkIndex/14)*245,y:(linkIndex++%14)*84,
        inputs:[],scriptInputs:{},libraryReference:refFor(destination,{relation:ref.relation}),params:{output:'LUA_LINK',ports:[],pieces:['']}})
    }
    const result={id:identity(id),name:title(entry),graphNodes,rootId,source:{
      identity:identity(id),graphId:id,revision:project.revision,projectSlug:project.slug,file:entry.file,line:entry.line,start:entry.start,end:entry.end,
      kind:entry.kind,output:portType(tree.node),wrap:portType(tree.node)==='LUA_EXPRESSION'?'expression':null
    }}
    cards.set(id,result)
    return result
  }
  function fromReference(ref) {
    if(ref?.collection!=='luaProject' || ref.revision!==project.revision ||
      ref.version!==1 || ref.documentId!==identity(ref.graphId))return null
    // Reconstruct fragment indices lazily after reopening a saved parent.
    if(!project.documents[ref.graphId] && !fragments.has(ref.graphId)) {
      for(const parent of ref.parents || [])card(parent)
    }
    return card(ref.graphId)
  }
  return {card,fromReference,identity,project}
}
