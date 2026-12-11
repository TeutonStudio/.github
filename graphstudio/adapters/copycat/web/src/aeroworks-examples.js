import {newNode} from './lua-graph.mjs'
import {aeroworksRequirement} from './aeroworks-catalog.mjs'

const examples = {
  wired:['42 aufs Pult · Verkabelt','Verkabelt','Erreichbares ControlDesk mit numerischer Anzeige',true],
  embedded:['42 aufs Pult · Eingebettet','Eingebettet','Aktives Pultnetz mit numerischer Anzeige',true],
  input:['Eingang auf der Anzeige','Verkabelt','ControlDesk mit numerischem Eingang am gewählten Socket und Anzeige',true],
  pixels:['Pixelraster','Verkabelt','ControlDesk mit Pixelanzeige',true],
  touch:['Tap und Draw','Display-Handler','Touchfähige Advanced-Anzeige mit aktivierter Anzeigeeingabe',true],
  telemetry:['Telemetrie lesen','Eingebettet','CC-Aeroworks-Telemetrie'],
}
export const aeroworksTypedExamples=Object.entries(examples).map(([id,[title,mode,prerequisite,writes=false]])=>({
  id,title,mode,prerequisite,writes,startMode:id==='touch'?'display-handler':'program',
}))

export function aeroworksTypedGraph(id) {
  const example=aeroworksTypedExamples.find(item=>item.id===id)
  if(!example)throw new Error('Unbekanntes Pult-Beispiel.')
  const nodes=[], edges=[]
  function add(id,kind,column,row,params={},inputs={}){
    const node=newNode(kind,column*290,row*146,id)
    nodes.push({...node,params:{...node.params,...params}})
    for(const [port,from] of Object.entries(inputs))edges.push({from,to:id,port})
    return id
  }
  let body
  if(id==='touch'){
    const event=add('event','AERO_HANDLER_EVENT',0,1)
    const tap=add('tap','AERO.touchdisplay.setNumber',1,0,{arg_1:42},{arg_0:event})
    const draw=add('draw','AERO.touchdisplay.drawStroke',1,2,{}, {arg_0:event})
    body=add('handler','AERO_HANDLER',2,1,{}, {onTap:tap,onDraw:draw})
  }else if(id==='telemetry'){
    const read=add('status','AERO.telemetry.getStatus',0,0)
    const field=add('sources','TABLE_GET',1,0,{key:'sourceCount'},{table:read})
    body=add('print','PRINT',2,0,{}, {value:field})
  }else{
    const embedded=id==='embedded'
    const api='AERO.'+(embedded?'desk_handle.':'external_desk_handle.')
    const desk=embedded
      ? add('desk','AERO_FIRST_DESK',1,0,{}, {desks:add('desks','AERO.peripherals.getDesks',0,0)})
      : add('desk','AERO.discovery.findControlDesk',1,0)
    const displays=add('displays',api+'getDisplays',2,0,{}, {handle:desk})
    const display=add('display','TABLE_GET',3,0,{key:1},{table:displays})
    const socket=add('socket','TABLE_GET',4,0,{key:'socket'},{table:display})
    if(id==='pixels'){
      const points=add('pixels','TABLE_VALUE',4,1,{value:[{x:1,y:1},{x:2,y:2},{x:3,y:3}]})
      body=add('write',api+'setDisplayPixelBatch',5,0,{}, {handle:desk,arg_0:socket,arg_1:points})
    }else if(id==='input'){
      const input=add('number','AS_NUMBER',4,1,{}, {value:add('input',api+'getInput',3,1,{arg_0:1},{handle:desk})})
      body=add('write',api+'setDisplayNumber',5,0,{}, {handle:desk,arg_0:socket,arg_1:input})
    }else{
      body=add('write',api+'setDisplayNumber',5,0,{arg_1:42},{handle:desk,arg_0:socket})
    }
  }
  add('program','RESULT',id==='touch'||id==='telemetry'?3:6,0,{}, {body})
  return {format:'graphstudio.declarative-lua',schema:1,id:'aeroworks-example-'+id,name:example.title,nodes,edges}
}

export function aeroworksTypedDocument(document,id){
  const example=aeroworksTypedExamples.find(item=>item.id===id)
  return {...document,studio:{...document.studio,requirements:[aeroworksRequirement],startMode:example.startMode}}
}
