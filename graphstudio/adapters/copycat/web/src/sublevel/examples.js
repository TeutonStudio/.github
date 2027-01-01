import {aeroworksTypedGraph,aeroworksTypedDocument} from '../aeroworks-examples.js'
import {importScript,selectSublevel} from '../studio-graph.js'
import {newNode} from '../studio-engine.mjs'
import {newCard} from '../cards.js'
import {replaceNodes} from '../model.js'
import {newBlock} from './catalog.js'
import {emptyProject} from './engine.js'
import {operator} from './block-graph.js'

// Keep both wheels independent of the middle row. A zero length row has
// no face to which the last wheel could be attached.
export function trackRowProject(){
  const wheel=newBlock('Anfang','tracks:track_mount','east')
  wheel.outputSides=[]
  const roller={...newBlock('Rolle',wheel.block,'east'),label:'Laufrolle',at:[0,0,1],outputSides:['south']}
  roller.track='tracks:small_suspension_track'
  roller.state.suspension_model='true'
  roller.data.HeldTrackItem.id=roller.track
  const row=operator('BLOCK_ROW','Reihe',{block:roller.id,side:roller.id},{
    inputSides:{side:'south'},allowZero:true,count:'=Länge - 2',label:'Laufrollen'})
  const error=operator('ERROR','Minimum',{},{when:'=Länge < 2',message:'Die Kettenradreihe braucht mindestens 2 Räder.'})
  const end={...structuredClone(wheel),id:'Ende',label:'Ende · Antriebsrad',at:[0,0,'=Länge - 1']}
  wheel.label='Anfang · Antriebsrad'
  return {...emptyProject(),name:'Kettenradreihe',params:{Länge:7},nodes:[wheel,roller,row,end,error]}
}

export function trackRowCard(){
  const project=trackRowProject()
  const [start,roller,row,end,error]=project.nodes
  const base=selectSublevel(newCard())
  const node=(kind,id,x,y,fields)=>({...newNode(true,kind,id,x,y,true),...fields})
  const card=replaceNodes(base,[...base.graph.nodes,
    node('COUNT','Standard',-1100,65,{name:'Standardlänge',countValue:7}),
    node('GROUP_INPUT','Laenge',-820,20,{name:'Länge',valueType:'COUNT',defaultSource:'Standard'}),
    node('COUNT','Raeder',-820,300,{name:'Anfang und Ende',countValue:2}),
    node('INT_SUBTRACT','AnzahlRollen',-480,165,{name:'Länge − 2',inputs:['Laenge','Raeder']}),
    node('INT_COMPARE','ZuKurz',-480,425,{name:'Länge < 2',operation:'LESS',inputs:['Laenge','Raeder']})
  ])
  project.canvas=true
  project.functions.Endrad={params:project.params,ports:{},links:[],nodes:[end]}
  project.params={}
  const call={id:'Hinten',call:'Endrad',label:end.label,at:[0,0,0],args:{},argSources:{Länge:'Laenge'}}
  Object.assign(row,{count:5,countSource:'AnzahlRollen'})
  Object.assign(error,{when:'',conditionSource:'ZuKurz'})
  project.nodes=[start,roller,row,call,error]
  const layout={Anfang:[-80,-260],Rolle:[-480,-225],Reihe:[-80,160],Hinten:[-80,-50],Minimum:[-80,425]}
  for(const n of project.nodes){
    const [x,y]=layout[n.id]
    n.xy={x,y}
  }
  card.name=project.name
  card.studio.sublevel=project
  return card
}

export function displayExample(){
  const p={...emptyProject(),name:'Pult-42'}
  const desk=newBlock('Pult','aeroworks:control_desk','south')
  desk.computer='computercraft:computer_advanced'
  desk.data.Modules=[{Type:'cc_aeroworks:two_digit_display',Socket:2,Config:{},Values:{}}]
  desk.program='demo42'
  const document=aeroworksTypedDocument(importScript(aeroworksTypedGraph('embedded')),'embedded')
  p.programs={demo42:{document,name:document.name}}
  p.nodes=[desk]
  return p
}
