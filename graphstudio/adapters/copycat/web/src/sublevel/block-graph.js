import {labels,opposite,orient} from './catalog.js'
import {conditionName} from '../condition-node.js'

// Keep the original handle ids. Each joint has a pair of facing sides,
// with the middle block between the two pairs in the three-block variant.
const joinInputs={left:'Block 1',sideA:'Seite 1',sideB:'Seite 2',right:'Block 2'}
const thirdInputs={sideBOut:'Seite 3',sideC:'Seite 4',blockC:'Block 3'}
export const validJoinCount=count=>count===2||count===3
export const errorSeverities={fatal:'Gravierender Fehler',warning:'Akzeptabler Fehler'}
export const operations={
  ERROR:{title:'Fehler',inputs:{block:'Baugruppe'},output:null},
  BLOCK_SIDE:{title:'Blockseite',inputs:{block:'Block'},output:'Seite'},
  BLOCK_JOIN:{title:'Block aneinander',inputs:joinInputs,output:'Block'},
  BLOCK_IF:{title:conditionName,inputs:{yes:'Wenn wahr',no:'Wenn falsch'},output:'Block'},
  BLOCK_ROW:{title:'Blockreihe',inputs:{block:'Block',side:'Seite',count:'Anzahl'},output:'Block'},
  COUNT:{title:'Anzahl',inputs:{},output:'Anzahl'}
}
const warning={...operations.ERROR,output:'Block'}
const tripleJoin={...operations.BLOCK_JOIN,inputs:{...joinInputs,...thirdInputs}}
export function operation(node){
  if(node?.kind==='ERROR'&&node.severity==='warning')return warning
  if(node?.kind==='BLOCK_JOIN'&&node.blockCount===3)return tripleJoin
  return Object.hasOwn(operations,node?.kind)?operations[node.kind]:null
}
export const output=node=>operation(node)?operation(node).output:'Block'
export const inputs=node=>operation(node)?.inputs||{}
export const inputType=(node,key)=>['BLOCK_IF','ERROR'].includes(node.kind)&&Object.hasOwn(inputs(node),key)?'Block':inputs(node)[key]?.split(' ')[0]
export const newId=()=>'n_'+crypto.randomUUID().slice(0,8)

export function operator(kind,id=newId(),inputs={},extra={}){
  return {id,kind,inputs,...(kind==='ERROR'?{severity:'fatal',when:'',message:''}:{}),...(kind==='BLOCK_SIDE'?{side:'east'}:{}),
    ...(kind==='BLOCK_IF'?{when:true}:{}),
    ...(['COUNT','BLOCK_ROW'].includes(kind)?{count:1}:{}),...extra}
}
export const upstream=node=>Object.values(node.inputs||{}).filter(Boolean)
export function depends(def,id,other,visited=new Set()){
  if(id===other)return true
  if(visited.has(id))return false
  visited.add(id)
  const n=def.nodes.find(k=>k.id===id)
  return !!n&&upstream(n).some(src=>depends(def,src,other,visited))
}
// Keep source ids in inputs for the existing graph algorithms. inputSides
// records the particular outlet on each wire, including two uses of one block.
export const hasSideOutput=node=>!!node&&!operation(node)&&!!(node.block||node.call)
export const sideHandle=side=>'sideOut:'+side
export const isSideHandle=handle=>handle==='sideOut'||!!handle?.startsWith('sideOut:')
export const directSide=(from,to,key)=>hasSideOutput(from)&&inputType(to,key)==='Seite'
export function sideOutputs(node,p){
  if(!hasSideOutput(node))return []
  const faces=Object.keys(faceOptions(p,node))
  const selected=node.outputSides??[node.outputSide??faces[0]]
  return faces.filter(face=>selected.includes(face))
}
export const sideOutput=(node,p)=>sideOutputs(node,p)[0]
export const inputSide=(from,to,key)=>to.inputSides?.[key]??from.outputSide
export const handleFor=(from,to,key)=>directSide(from,to,key)?sideHandle(inputSide(from,to,key)):'out'
export function accepts(def,src,target,key,handle,p=def){
  const from=def.nodes.find(n=>n.id===src),to=def.nodes.find(n=>n.id===target)
  if(!from||!to||!inputType(to,key)||depends(def,src,target))return false
  if(!directSide(from,to,key))return (!handle||handle==='out')&&output(from)===inputType(to,key)
  const choices=sideOutputs(from,p)
  if(!handle||handle==='sideOut')return choices.length===1
  return choices.some(side=>sideHandle(side)===handle)
}
export function clearWire(node,key){
  delete node.inputs[key]
  if(node.inputSides){
    delete node.inputSides[key]
    if(!Object.keys(node.inputSides).length)delete node.inputSides
  }
}
export function resizeJoin(node,count){
  if(node.kind!=='BLOCK_JOIN'||!validJoinCount(count))throw Error('Ungültige Blockanzahl')
  if(count===2)for(const key of Object.keys(thirdInputs))clearWire(node,key)
  node.blockCount=count
}

// Enabling an additional side must not redirect existing wires. Only changing
// the face of the single outlet in the node explicitly moves its consumers.
export function setSideOutputs(def,p,id,selected,moveWires=false){
  const source=def.nodes.find(n=>n.id===id)
  const allowed=Object.keys(faceOptions(p,source))
  if(!hasSideOutput(source)||selected.some(s=>!allowed.includes(s))||
    moveWires&&(sideOutputs(source,p).length!==1||selected.length!==1))throw Error('Ungültiger Seitenausgang')
  const next=allowed.filter(s=>selected.includes(s))
  for(const node of def.nodes){
    for(const [key,src] of Object.entries(node.inputs||{})){
      if(src!==id||!directSide(source,node,key))continue
      const side=moveWires?next[0]:inputSide(source,node,key)
      if(next.includes(side))(node.inputSides??={})[key]=side
      else clearWire(node,key)
    }
  }
  source.outputSides=next
  delete source.outputSide
}
export const changeSingleSide=(def,p,id,side)=>setSideOutputs(def,p,id,[side],true)
export function leaves(def,id,seen=new Set()){
  if(!id||seen.has(id))return []
  seen.add(id)
  const n=def.nodes.find(node=>node.id===id)
  if(!n||output(n)!=='Block')return []
  if(!operation(n))return [n]
  return Object.keys(inputs(n)).filter(k=>inputType(n,k)==='Block')
    .flatMap(k=>leaves(def,n.inputs[k],seen))
}
export function sourceOfSide(def,n){
  const available=leaves(def,n.inputs.block)
  return available.length===1?available[0]:available.find(k=>k.id===n.member)
}
export function faceOptions(p,source){
  if(source?.call)return Object.fromEntries(Object.keys(p?.functions?.[source.call]?.ports||{}).map(k=>[k,k]))
  return labels
}
export function wire(def,p,target,key,src,handle){
  const node=def.nodes.find(n=>n.id===target)
  if(!node||!inputType(node,key))throw Error('Unbekannter Eingang')
  if(src&&!accepts(def,src,target,key,handle,p))throw Error('Anschlusstyp oder Richtung passt nicht')
  const source=def.nodes.find(k=>k.id===src)
  clearWire(node,key)
  if(src&&directSide(source,node,key)){
    const side=sideOutputs(source,p).find(s=>sideHandle(s)===handle)??sideOutput(source,p)
    if(source.outputSides)(node.inputSides??={})[key]=side
    else source.outputSide=side
  }
  if(key==='count')delete node.countSource
  if(src)node.inputs[key]=src
  if(node.kind==='BLOCK_SIDE'){
    delete node.member
    delete node.index
    const source=sourceOfSide(def,node)
    const faces=faceOptions(p,source)
    if(source&&!Object.hasOwn(faces,node.side))node.side=Object.keys(faces)[0]||''
  }
}

// A side always refers to a particular originating block (or a published function
// port). The geometry wire can carry an entire assembly including that block.
export function joinNodes(left,sourceA,sideA,right,sourceB,sideB,ids=[newId(),newId(),newId()]){
  const a=operator('BLOCK_SIDE',ids[0],{block:sourceA},{side:sideA})
  const b=operator('BLOCK_SIDE',ids[1],{block:sourceB},{side:sideB})
  const joined=operator('BLOCK_JOIN',ids[2],{left,sideA:a.id,right,sideB:b.id})
  return [a,b,joined]
}

// Convert the old single-parent fields into explicit wires. Reuse the accumulated
// output for each additional child, keeping side references on the original node.
export function explicitProject(project){
  if(![project,...Object.values(project.functions)].some(d=>d.nodes.some(n=>n.join)))return project
  const p=structuredClone(project)
  for(const d of [p,...Object.values(p.functions)]){
    if(!d.nodes.some(n=>n.join))continue
    const original=d.nodes.slice(),taken=new Set(original.map(n=>n.id))
    let i=0
    const fresh=()=>{while(taken.has('op_'+(++i))){};return 'op_'+i}
    const visited=new Set()
    function branch(parent){
      if(visited.has(parent.id))throw Error('Kreis aus Hauptanschlüssen')
      visited.add(parent.id)
      let left=parent.id
      for(const child of original.filter(n=>n.join?.id===parent.id)){
        const right=branch(child)
        const {port,inlet}=child.join
        const src=parent.call?p.functions[parent.call]?.ports[port]?.port:port
        const more=joinNodes(left,parent.id,port,right,child.id,inlet||opposite[src]||'west',[fresh(),fresh(),fresh()])
        const join=more[2]
        // Old projects used translation only. Preserve that placement on opening.
        join.rotate=false
        if(child.auto&&child.block&&opposite[src]){
          child.state=orient(child.block,src,child.state)
          delete child.auto
        }
        if(child.fixed)join.fixed=true
        d.nodes.push(...more)
        delete child.join
        left=join.id
      }
      return left
    }
    const roots=original.filter(n=>!n.join)
    for(const root of roots)branch(root)
    if(original.some(n=>n.join))throw Error('Fehlender oder zyklischer Hauptanschluss')
    for(const n of d.nodes)delete n.xy
  }
  return p
}

export function nodeSpacing(n){
  if(n.kind==='ERROR')return 282
  if(n.kind==='BLOCK_JOIN'&&n.blockCount===3)return 206+3*25
  if(operation(n))return 206
  return 178+Math.max(0,(n.outputSides?.length||0)-1)*25
}
export function graphLayout(def){
  const index=new Map(def.nodes.map(n=>[n.id,n])),layers=new Map(),visiting=new Set()
  const typed=def.nodes.some(operation)
  function depth(id){
    if(layers.has(id))return layers.get(id)
    if(!index.has(id)||visiting.has(id))return 0
    visiting.add(id)
    const sources=upstream(index.get(id))
    const col=sources.length?Math.max(...sources.map(depth))+1:0
    visiting.delete(id);layers.set(id,col)
    return col
  }
  const slots=new Map(),out={}
  for(const [i,n] of def.nodes.entries()){
    if(n.xy){out[n.id]=n.xy;continue}
    const col=typed?depth(n.id):i%2
    const row=slots.get(col)||0
    out[n.id]={x:col*255,y:row}
    slots.set(col,row+nodeSpacing(n))
  }
  return out
}
export function rowExample(newBlock,emptyProject){
  const p=emptyProject()
  p.name='Wellenstrecke'
  const a=newBlock('Motor','create:creative_motor','east')
  const b=newBlock('Welle','create:shaft','east')
  const c=newBlock('Getriebe','create:gearbox','east')
  const east=operator('BLOCK_SIDE','Richtung',{block:b.id},{side:'east'})
  const row=operator('BLOCK_ROW','Strecke',{block:b.id,side:east.id},{count:4})
  const first=joinNodes(a.id,a.id,'east',row.id,b.id,'west',['Ausgang','Anfang','Antrieb'])
  const last=joinNodes('Antrieb',b.id,'east',c.id,c.id,'west',['Ende','Aufnahme','Gesamt'])
  last[0].inputs.block=row.id
  p.nodes=[a,b,c,east,row,...first,...last]
  const xy={Motor:[0,91],Welle:[0,325],Getriebe:[500,505],Ausgang:[248,0],Anfang:[248,188],
    Richtung:[248,443],Strecke:[500,319],Antrieb:[750,74],Ende:[750,258],Aufnahme:[750,559],Gesamt:[1010,340]}
  for(const node of p.nodes){const [x,y]=xy[node.id];node.xy={x,y}}
  return p
}
