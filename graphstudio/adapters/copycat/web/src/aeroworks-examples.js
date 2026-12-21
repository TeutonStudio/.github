import {newNode} from './lua-graph.mjs'
import {aeroworksRequirement} from './aeroworks-catalog.mjs'

const examples = {
  schrift:['Schrift mit automatischer Größe','Display-Handler','Advanced-Touchdisplay und aktueller Mod-Build',true],
  tankmonitor:['Tankmonitor mit zwei Seiten','Display-Handler','Advanced-Touchdisplay, Flüssigkeitstanks und aktueller Mod-Build',true],
  tankliste:['Tankliste mit Live-Füllstand','Display-Handler','Advanced-Touchdisplay, Advanced-Pultcomputer und aktueller Mod-Build',true],
  wired:['42 aufs Pult · Verkabelt','Verkabelt','Erreichbares ControlDesk mit numerischer Anzeige',true],
  embedded:['42 aufs Pult · Eingebettet','Eingebettet','Stationäre Pultreihe mit freier Anzeige',true],
  'desk-touch':['Touch-Spalte anzeigen','Eingebettet','Stationäre Pultreihe mit Advanced-Computer, Touchdisplay und freier Anzeige',true],
  input:['Eingang auf der Anzeige','Verkabelt','ControlDesk mit numerischem Eingang am gewählten Socket und Anzeige',true],
  pixels:['Pixelraster','Verkabelt','ControlDesk mit Pixelanzeige',true],
  touch:['Tap und Draw','Display-Handler','Touchfähige Advanced-Anzeige mit aktivierter Anzeigeeingabe',true],
  telemetry:['Telemetrie lesen','Eingebettet','CC-Aeroworks-Telemetrie'],
}
export const aeroworksTypedExamples=Object.entries(examples).map(([id,[title,mode,prerequisite,writes=false]])=>({
  id,title,mode,prerequisite,writes,startMode:mode==='Display-Handler'?'display-handler':'program',
}))

export function aeroworksTypedGraph(id,{display=1,value=42}={}) {
  const example=aeroworksTypedExamples.find(item=>item.id===id)
  if(!example)throw new Error('Unbekanntes Pult-Beispiel.')
  const nodes=[], edges=[]
  function add(id,kind,column,row,params={},inputs={}){
    const node=newNode(kind,column*290,row*146,id)
    if(kind==='SEQUENCE')node.slots=Object.keys(inputs)
    nodes.push({...node,params:{...node.params,...params}})
    for(const [port,from] of Object.entries(inputs))edges.push({from,to:id,port})
    return id
  }
  let body, title=example.title, graphId='aeroworks-example-'+id, resultColumn=6
  if(id==='embedded'||id==='desk-touch'){
    const live=id==='desk-touch'
    if(!Number.isSafeInteger(display)||display<1)throw new Error('Die Anzeigen werden ab 1 gezählt.')
    if(!live && (!Number.isInteger(value)||value < -99||value > 999))throw new Error('Eine ganze Zahl zwischen -99 und 999 eingeben.')
    graphId+='-'+display+(live?'':'-'+value)
    title=live?'Touch-Spalte · Anzeige '+display:value+' auf Anzeige '+display+' · Deskcomputer'
    const targetKind='AERO.peripherals.getDisplayTarget'
    const target=add('target',targetKind,0,1,{arg_0:display})
    const desk=add('desk',targetKind+'.return.1',1,0,{}, {call:target})
    const socket=add('socket',targetKind+'.return.2',1,2,{}, {call:target})
    const inputs={handle:desk,arg_0:socket}
    if(live){
      const eventKind='AERO.event.cc_aeroworks_console_touch'
      const tap=add('tap',eventKind,0,4)
      inputs.arg_1=add('column',eventKind+'.return.6',1,4,{}, {call:tap})
    }
    const write=add('write','AERO.desk_handle.setDisplayNumber',2,1,live?{arg_2:true}:{arg_1:value},inputs)
    const steps=add('steps','SEQUENCE',3,1,{},live?{a:'tap',b:target,c:write}:{a:target,b:write})
    body=live?add('loop','WHILE',4,1,{condition:true},{body:steps}):steps
    resultColumn=live?5:4
  }else if(id==='schrift'){
    const event=add('event','AERO_HANDLER_EVENT',0,1)
    const text=add('text','AERO.touchdisplay.showText',1,0,{arg_1:'OK'},{arg_0:event})
    body=add('handler','AERO_HANDLER',2,0,{}, {onTap:text,onRefresh:text})
    resultColumn=3
  }else if(id==='tankmonitor'){
    const event=add('event','AERO_HANDLER_EVENT',0,3)
    const input={arg_0:event}
    const button=add('button','AERO.touchdisplay.touchButton',1,0,{arg_1:'WEITER >',arg_2:0,arg_3:79,arg_4:100,arg_5:21},input)
    const tap=add('tap','AERO.touchdisplay.touchButton.return.1',2,0,{}, {call:button})
    const page=add('page','AERO.touchdisplay.getPage',3,0,{arg_1:2},{...input,arg_2:tap})
    const first=add('first','EQUAL',4,0,{b:1},{a:page})
    const group=add('group','AERO.touchdisplay.getStorageGroup',1,5,{arg_2:'fluid'},input)
    const flow=add('flow','AERO.touchdisplay.getFlow',2,6,{}, {arg_0:group})
    const stats=add('stats','AERO.touchdisplay.getRemainingTime',3,6,{}, {arg_0:flow})
    const low=add('low','AERO.touchdisplay.isThreshold',4,4,{arg_2:20,arg_3:90},{...input,arg_1:group})
    const svg='<svg viewBox="0 0 24 28"><path d="M12 1 C10 6 2 13 2 18 C2 30 22 30 22 18 C22 13 14 6 12 1 Z"/><path fill="none" stroke="black" stroke-width="2" d="M6 17 Q6 23 12 23"/></svg>'
    const icon=add('icon','AERO.touchdisplay.showSvg',5,0,{arg_1:svg,arg_2:1,arg_3:2,arg_4:23,arg_5:36},input)
    const amount=add('amount','AERO.touchdisplay.showText',5,3,{arg_1:'{percent}%',arg_2:27,arg_3:1,arg_4:72,arg_5:38},{...input,arg_7:stats})
    const total=add('total','AERO.touchdisplay.showText',5,6,{arg_1:'{total} / {capacity} MB',arg_2:0,arg_3:42,arg_4:100,arg_5:15},{...input,arg_7:group})
    const alarm=add('alarm','AERO.touchdisplay.showAlarm',5,9,{arg_2:'TANK NIEDRIG',arg_3:0,arg_4:59,arg_5:100,arg_6:17},{...input,arg_1:low})
    const chart=add('chart','AERO.touchdisplay.showTrend',7,3,{arg_3:40,arg_4:0,arg_5:0,arg_6:100,arg_7:38},{...input,arg_1:group})
    const rate=add('rate','AERO.touchdisplay.showText',7,6,{arg_1:'{flow} MB/S',arg_2:0,arg_3:41,arg_4:100,arg_5:16},{...input,arg_7:stats})
    const time=add('time','AERO.touchdisplay.showText',7,9,{arg_1:'{target} {time}',arg_2:0,arg_3:60,arg_4:100,arg_5:16},{...input,arg_7:stats})
    const overview=add('overview','SEQUENCE',6,0,{}, {a:icon,b:amount,c:total,d:alarm})
    const history=add('history','SEQUENCE',8,6,{}, {a:chart,b:rate,c:time})
    const choose=add('choose','IF',9,1,{}, {condition:first,yes:overview,no:history})
    const steps=add('steps','SEQUENCE',10,1,{}, {a:button,b:choose})
    body=add('handler','AERO_HANDLER',11,1,{}, {onTap:steps,onRefresh:steps})
    resultColumn=12
  }else if(id==='tankliste'){
    const event=add('event','AERO_HANDLER_EVENT',0,1)
    const view=add('view','AERO.touchdisplay.getStorageView',1,1,{arg_1:1},{arg_0:event})
    const data=add('data','AERO.touchdisplay.getStorageContents',2,1,{}, {arg_0:view})
    const levels=add('levels','AERO.touchdisplay.getTankLevels',3,1,{}, {arg_0:data})
    const screen=add('screen','AERO.touchdisplay.showStorage',4,1,{}, {arg_0:levels})
    body=add('handler','AERO_HANDLER',5,0,{}, {onTap:screen,onDraw:screen,onRefresh:screen})
  }else if(id==='touch'){
    resultColumn=3
    const event=add('event','AERO_HANDLER_EVENT',0,1)
    const tap=add('tap','AERO.touchdisplay.setNumber',1,0,{arg_1:42},{arg_0:event})
    const draw=add('draw','AERO.touchdisplay.drawStroke',1,2,{}, {arg_0:event})
    body=add('handler','AERO_HANDLER',2,1,{}, {onTap:tap,onDraw:draw})
  }else if(id==='telemetry'){
    resultColumn=3
    const read=add('status','AERO.telemetry.getStatus',0,0)
    const field=add('sources','TABLE_GET',1,0,{key:'sourceCount'},{table:read})
    body=add('print','PRINT',2,0,{}, {value:field})
  }else{
    const api='AERO.external_desk_handle.'
    const desk=add('desk','AERO.discovery.findControlDesk',1,0)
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
  add('program','RESULT',resultColumn,0,{}, {body})
  return {format:'graphstudio.declarative-lua',schema:1,id:graphId,name:title,nodes,edges}
}

export function aeroworksTypedDocument(document,id){
  const example=aeroworksTypedExamples.find(item=>item.id===id)
  return {...document,studio:{...document.studio,requirements:[aeroworksRequirement],startMode:example.startMode}}
}
