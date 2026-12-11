import document from './cc-aeroworks.api.json' with {type:'json'}

export const aeroworksVersion = document.version
export const aeroworksRequirement = document.mod+'@'+document.version
const contexts = new Map(document.contexts.map(context=>[context.id,context]))

function graphType(source) {
  let depth=0, start=0
  const types=[]
  for(let i=0;i<source.length;i++){
    const c=source[i]
    if(c==='<')depth++
    else if(c==='>')depth--
    else if(c==='|' && depth===0){types.push(source.slice(start,i));start=i+1}
  }
  types.push(source.slice(start))
  return [...new Set(types.map(type=>{
    if(type.startsWith('table') || (type.endsWith('[]')))return 'TABLE'
    if(type.endsWith('Handle') || type==='ControlDesk' || type==='handle')return 'HANDLE'
    if(type.startsWith('integer'))return 'INT'
    if(type.startsWith('number'))return 'NUMBER'
    return type.toUpperCase()
  }))].join('|')
}

const defs = {}
const calls = new Map()
const projected = new Map()
const socket = (id,type,label,value,optional=false)=>({id,type,label,value,optional})
const handle = socket('handle','HANDLE','Handle')
for(const entry of [...document.functions,...document.events.map(event=>({...event,method:event.id,effect:true,arguments:[]}))]){
  const context = contexts.get(entry.context)
  const kind = context?'AERO.'+entry.id:'AERO.event.'+entry.id
  const call = {...entry,receiver:context?.receiver || 'event',api:context?.api,global:context?.global,kind,
    sequenced:entry.effect || entry.returns.length!==1}
  calls.set(kind,call)
  const ports=[...(call.receiver==='handle'?[handle]:call.receiver==='peripheral'?[socket('address','STRING','Peripheral-Adresse')]:[]),
    ...call.arguments.map((arg,index)=>socket('arg_'+index,graphType(arg.type),arg.name,arg.default,arg.optional))]
  const label=context?context.name+' · '+entry.method+(entry.id.endsWith('.2')?' ('+entry.arguments.map(argument=>argument.name).join(', ')+')':''):entry.id
  defs[kind]={label,output:call.sequenced?'SCRIPT':graphType(entry.returns[0].type),ports,aero:true,
    requirements:entry.mod?[aeroworksRequirement,entry.mod]:[aeroworksRequirement],description:[context?.availability || 'CraftOS-Ereignis',entry.availability].filter(Boolean).join(' · ')}
  if(call.sequenced)for(const [index,result] of call.returns.entries()){
    const current=kind+'.return.'+(index+1)
    projected.set(current,{kind,index})
    defs[current]={label:label+' → '+result.name,output:graphType(result.type),ports:[socket('call','RESULT_OF:'+kind,'Aufruf')],
      aero:true,description:result.type}
  }
}

export const aeroHandler = 'AERO_HANDLER'
export const aeroEventValue = 'AERO_HANDLER_EVENT'
export const aeroDefinitions = Object.freeze({...defs,
  TABLE_VALUE:{label:'Lua-Tabelle',output:'TABLE',ports:[],value:[],literal:true},
  TABLE_GET:{label:'Tabellenwert lesen',output:'ANY',ports:[socket('table','TABLE','Tabelle'),socket('key','STRING|INT','Schlüssel',1)]},
  AERO_FIRST_DESK:{label:'Erstes eingebettetes Pult',output:'HANDLE',ports:[socket('desks','TABLE','Pulte')],aero:true,requirements:[aeroworksRequirement]},
  [aeroHandler]:{label:'Display-Handler',output:'SCRIPT',aero:true,requirements:[aeroworksRequirement],
    ports:document.displayHandlers.map(name=>socket(name,'SCRIPT',name,undefined,true))},
  [aeroEventValue]:{label:'Display-Handler · Ereignis',output:'TABLE',ports:[],aero:true,requirements:[aeroworksRequirement]},
})
export const aeroCall = kind=>calls.get(kind)
export const aeroProjection = kind=>projected.get(kind)
