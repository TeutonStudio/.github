import lua from 'luaparse'

const unknown = Symbol('unknown binding')
const moduleId = path => 'module:' + path
const folderId = path => 'folder:' + path
const newTable = () => ({kind:'table', fields:new Map()})
const member = (base, key) => base && key ? {kind:'member', base, key} : null
const firstArgument = node => Array.isArray(node.arguments) ? node.arguments[0] : node.argument || node.arguments
const isCall = node => ['CallExpression','StringCallExpression','TableCallExpression'].includes(node?.type)
const startLine = node => node.loc.start.line

function staticString(node) {
  if(node?.type!=='StringLiteral')return null
  return node.raw.match(/^(['"])([\w./-]+)\1$/)?.[2]
    || node.raw.match(/^\[(=*)\[([\w./-]+)\]\1\]$/)?.[2] || null
}

function expressionName(node) {
  if(node?.type==='Identifier')return node.name
  if(node?.type==='MemberExpression')return expressionName(node.base)+node.indexer+node.identifier.name
  if(node?.type==='IndexExpression')return expressionName(node.base)+'['+(staticString(node.index) || '…')+']'
  if(isCall(node))return expressionName(node.base)+'(…)'
  return 'Ausdruck'
}

class Scope {
  constructor(parent=null) {
    this.parent=parent
    this.locals=new Map()
  }
  find(name) {
    return this.locals.get(name) || this.parent?.find(name)
  }
  declare(name,value) {
    this.locals.set(name,{kind:'binding',value})
  }
}

function analyzeModule(path,source,paths) {
  const tree=lua.parse(source,{luaVersion:'5.3',locations:true,ranges:true,scope:true})
  const module={id:moduleId(path),kind:'module',name:path, file:path,line:1,endLine:source.split('\n').length,
    start:0,end:source.length, refs:[],calls:[],returns:[]}
  const functions=[], globals=new Scope()
  const resolveModule=(spec,method)=>{
    if(!spec)return null
    const name=spec.replace(/^\/+|\.lua$/g,'')
    const candidates=method==='require' ? [name.replaceAll('.','/')+'.lua',name.replaceAll('.','/')+'/init.lua'] : [name+'.lua']
    return candidates.find(candidate=>paths.has(candidate)) || null
  }

  function defineFunction(node,scope,owner,label,bind) {
    const name=label || 'Callback · Zeile '+startLine(node)
    const result={id:module.id+'#'+node.range[0],kind:'function',name, file:path,
      line:startLine(node),endLine:node.loc.end.line,start:node.range[0],end:node.range[1],
      params:node.parameters.map(parameter=>parameter.name || '...'),refs:[],calls:[],returns:[]}
    functions.push(result)
    owner.refs.push({relation:'definition',target:result.id,label:name,line:result.line})
    const target={kind:'function',graph:result}
    bind?.(target)
    const local=new Scope(scope)
    for(const parameter of node.parameters)if(parameter.name)local.declare(parameter.name,null)
    if(node.identifier?.indexer===':')local.declare('self',null)
    block(node.body,local,result)
    return target
  }

  function assign(node,value,scope,owner,local=false) {
    if(node.type==='Identifier') {
      if(local)scope.declare(node.name,value)
      else {
        const binding=scope.find(node.name) || globals.find(node.name)
        if(binding)binding.value=binding.value==null || binding.value===value ? value : unknown
        else globals.declare(node.name,value)
      }
    } else {
      const key=node.identifier?.name || staticString(node.index)
      const table=unwrap(expr(node.base,scope,owner))
      if(table?.kind==='table' && key) {
        const old=table.fields.get(key)
        table.fields.set(key,old===undefined || old===value ? value : unknown)
      }
    }
  }

  function expr(node,scope,owner,label) {
    if(!node)return null
    switch(node.type) {
      case 'Identifier': return scope.find(node.name) || globals.find(node.name) || null
      case 'MemberExpression': return member(expr(node.base,scope,owner),node.identifier.name)
      case 'IndexExpression': {
        expr(node.index,scope,owner)
        return member(expr(node.base,scope,owner),staticString(node.index))
      }
      case 'FunctionDeclaration': return defineFunction(node,scope,owner,label)
      case 'TableConstructorExpression': {
        const table=newTable()
        for(const field of node.fields) {
          const key=field.type==='TableKeyString' ? field.key.name : staticString(field.key)
          if(field.type==='TableKey')expr(field.key,scope,owner)
          const value=expr(field.value,scope,owner,key)
          if(key)table.fields.set(key,value)
        }
        return table
      }
    }
    if(isCall(node)) {
      const base=expr(node.base,scope,owner)
      const name=expressionName(node.base)
      const args=Array.isArray(node.arguments) ? node.arguments : [firstArgument(node)].filter(Boolean)
      const values=args.map(argument=>expr(argument,scope,owner))
      const spec=staticString(firstArgument(node))
      const globalRequire=name==='require' && !base
      if(globalRequire || !base && ['shell.execute','shell.run','dofile','loadfile'].includes(name)) {
        const path=resolveModule(spec,name)
        if(path)owner.refs.push({relation:globalRequire || name==='loadfile' ? 'require' : 'entrypoint',target:moduleId(path),label:spec,line:startLine(node)})
        else owner.calls.push({name:spec ? name+' '+spec : name+'(…)',base:null,line:startLine(node)})
        return globalRequire && path ? {kind:'module', path} : null
      }
      owner.calls.push({name,base,line:startLine(node)})
      for(const [index,value] of values.entries())if(value && args[index].type!=='FunctionDeclaration') {
        owner.calls.push({name:expressionName(args[index]),base:value,line:startLine(args[index]),relation:'argument'})
      }
      return {kind:'call-result', base}
    }

    // Remaining Lua expressions contain other expressions but never open scopes.
    for(const key of ['argument','left','right'])if(node[key]?.type)expr(node[key],scope,owner)
    return null
  }

  function block(statements,scope,owner) {
    for(const node of statements) {
      switch(node.type) {
        case 'FunctionDeclaration':
          defineFunction(node,scope,owner,expressionName(node.identifier),
            value=>assign(node.identifier,value,scope,owner,node.isLocal))
          break
        case 'LocalStatement':
        case 'AssignmentStatement': {
          const values=node.init.map((value,index)=>expr(value,scope,owner,node.variables[index] && expressionName(node.variables[index])))
          node.variables.forEach((variable,index)=>assign(variable,values[index] ?? null,scope,owner,node.type==='LocalStatement'))
          break
        }
        case 'CallStatement': expr(node.expression,scope,owner);break
        case 'ReturnStatement': {
          const values=node.arguments.map(value=>expr(value,scope,owner))
          owner.returns.push(values[0] || null)
          break
        }
        case 'IfStatement':
          for(const clause of node.clauses) {
            expr(clause.condition,scope,owner)
            block(clause.body,new Scope(scope),owner)
          }
          break
        case 'ForNumericStatement':
        case 'ForGenericStatement': {
          const loop=new Scope(scope)
          const initializers=node.iterators || [node.start,node.end,node.step]
          for(const value of initializers)expr(value,scope,owner)
          for(const variable of node.variables || [node.variable])loop.declare(variable.name,null)
          block(node.body,loop,owner)
          break
        }
        case 'WhileStatement':
        case 'DoStatement':
          expr(node.condition,scope,owner)
          block(node.body,new Scope(scope),owner)
          break
        case 'RepeatStatement': {
          const loop=new Scope(scope)
          block(node.body,loop,owner)
          expr(node.condition,loop,owner)
          break
        }
      }
    }
  }

  block(tree.body,new Scope(),module)
  return [module,...functions]
}

function unwrap(value) {
  const seen=new Set()
  while(value?.kind==='binding' && !seen.has(value)) {
    seen.add(value)
    value=value.value
  }
  return value
}

function resolved(value,modules,seen=new Set()) {
  if(!value || seen.has(value))return null
  seen.add(value)
  switch(value.kind) {
    case 'binding': return resolved(value.value,modules,seen)
    case 'module': return resolved(singleReturn(modules.get(value.path)),modules,seen)
    case 'member': {
      const parent=resolved(value.base,modules,seen)
      return parent?.kind==='table' ? resolved(parent.fields.get(value.key),modules,seen) : null
    }
    case 'call-result': {
      const callee=resolved(value.base,modules,seen)
      return callee?.kind==='function' ? resolved(singleReturn(callee.graph),modules,seen) : null
    }
    case 'table':
    case 'function': return value
    default: return null
  }
}

function singleReturn(graph) {
  if(graph?.returns.length!==1)return null
  return graph.returns[0]
}

function addTree(graphs,paths,name) {
  const folders=new Map()
  const folder=path=>{
    if(folders.has(path))return folders.get(path)
    const item={id:folderId(path),kind:path?'folder':'project',name:path || name,refs:[]}
    folders.set(path,item)
    if(path) {
      const separator=path.lastIndexOf('/')
      folder(path.slice(0,Math.max(0,separator))).refs.push({relation:'contains',target:item.id,label:path.split('/').at(-1)})
    }
    return item
  }
  folder('')
  for(const path of paths) {
    const separator=path.lastIndexOf('/')
    folder(path.slice(0,Math.max(0,separator))).refs.push({relation:'contains',target:moduleId(path),label:path.split('/').at(-1)})
  }
  for(const item of folders.values())graphs.set(item.id,item)
}

function graphDocument(graph,graphs,revision) {
  const grouped=new Map()
  for(const ref of graph.refs) {
    const key=[ref.relation,ref.target].join(':')
    if(!grouped.has(key))grouped.set(key,{...ref,lines:[]})
    if(ref.line)grouped.get(key).lines.push(ref.line)
  }
  const references=[...grouped.values()].map(({relation,target,label,lines},index)=>{
    const destination=graphs.get(target)
    return {id:'ref_'+index,kind:'GRAPH_REFERENCE',name:label,relation,lines:[...new Set(lines)].sort((a,b)=>a-b),
      libraryReference:{documentId:target,version:1,revision,name:destination.name,collection:'luaProject'}}
  })
  const {id,kind,name,file,line,endLine,start,end,params,unresolved}=graph
  return {id,kind,name,version:1,file,line,endLine,start,end,params,unresolved,graph:{nodes:references}}
}

export function buildLuaProject(files,{name,revision,repository,license}) {
  const paths=new Set(Object.keys(files).sort())
  const graphs=new Map(),modules=new Map()
  for(const path of paths) {
    let analyzed
    try {analyzed=analyzeModule(path,files[path],paths)}
    catch(error) {throw new Error(path+': '+error.message,{cause:error})}
    modules.set(path,analyzed[0])
    for(const graph of analyzed)graphs.set(graph.id,graph)
  }
  for(const graph of graphs.values()) {
    const unresolved=new Map()
    for(const call of graph.calls) {
      const target=resolved(call.base,modules)
      if(target?.kind==='function') {
        graph.refs.push({relation:call.relation || 'call',target:target.graph.id,label:call.name,line:call.line})
      } else if(!call.relation) {
        if(!unresolved.has(call.name))unresolved.set(call.name,new Set())
        unresolved.get(call.name).add(call.line)
      }
    }
    graph.unresolved=[...unresolved].map(([label,lines])=>({label,lines:[...lines]}))
  }
  addTree(graphs,paths,name)
  if(paths.has('startup.lua'))graphs.get(folderId('')).refs.unshift({relation:'entrypoint',target:moduleId('startup.lua'),label:'Startprogramm'})
  const documents=Object.fromEntries([...graphs].map(([id,graph])=>[id,graphDocument(graph,graphs,revision)]))
  return {format:'graphstudio.lua-project',schema:1,name,revision,repository,license,root:folderId(''),
    files,documents}
}
