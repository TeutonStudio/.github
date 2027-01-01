import {describeNode,newNode,authoringBuildingNode} from './studio-engine.mjs'
import {categoryOfNode,describeCatalogNode,nodeCategories} from './node-catalog.js'
import {semanticType,portStyle} from './port-styles.js'
import {operatorFamily} from './operator-families.js'
import {axisLabel} from './axis-labels.js'
import {model} from './model.js'
import {inputListEnabled} from './input-list.js'
import {conditionMode,conditionModes,conditionName} from './condition-node.js'

export function nodePreview(mode,kind,patch={}) {
  const building=mode==='building'
  const draft=newNode(building,kind,'preview',0,0,true)
  const node={...(building?authoringBuildingNode(draft):draft),...structuredClone(patch)}
  const terminals=building
    ? [newNode(true,'SEGMENT','empty_wall',0,0,true),newNode(true,'BUILDING','result',0,0,true)]
    : [newNode(false,'OUTPUT','result',0,0)]
  const inspected={mode,...describeNode(building,{schema:building?2:3,palette:{wall:'minecraft:stone'},graph:{schema:Math.max(...(building?model.buildingSchemas:model.copycatSchemas)),nodes:[...terminals,node]}},node.id)}
  if(inspected.hasOutput===false)return {...inspected,outputType:'NO_OUTPUT'}
  if(kind==='POSITION_X')return {...inspected,node:{...inspected.node,kind:'POSITION_X'},outputType:'INT',outputs:['X','Y','Z'].map(axis=>({id:axis,name:axisLabel(axis),type:'INT'}))}
  return inspected
}

export function pickerEntries(kinds,mode,labels,properties,operations={},drafts={},onFailure,extraEntries=[]) {
  const seen=new Set()
  const extras=new Map(extraEntries.map(entry=>[entry.kind,entry]))
  const available=[...extras.keys(),...kinds]
  const describe=(kind,label,family,search)=>{
    let preview
    try {preview=nodePreview(mode,kind,drafts[kind])}
    catch(error){
      if(!onFailure)throw error
      onFailure(kind,error)
      return null
    }
    return {kind,family,search,label,category:categoryOfNode(kind),description:describeCatalogNode(kind),preview,
      output:semanticType(preview.outputType),inputs:preview.ports.length,variable:inputListEnabled(properties[kind]),available:properties[kind]?.available!==false}
  }
  return available.filter(kind=>!model.operators?.[kind]).flatMap(candidate=>{
    if(conditionMode(candidate)) {
      if(seen.has('condition'))return []
      seen.add('condition')
      const modes=conditionModes.filter(([kind])=>available.includes(kind))
      const search='Wenn dann sonst Bedingung Bedingte Abbildung '+modes.map(([,label])=>label).join(' ')
      const variants=modes.map(([kind])=>extras.has(kind)
        ? {...extras.get(kind),family:'condition',search:search+' '+extras.get(kind).search}
        : describe(kind,conditionName,'condition',search)).filter(Boolean)
      if(!variants.length)return []
      const selected=variants.find(entry=>entry.kind===operations.condition) || variants[0]
      return [{...selected,variants,modeOptions:modes.filter(([k])=>variants.some(v=>v.kind===k))}]
    }
    if(extras.has(candidate))return [extras.get(candidate)]
    const family=operatorFamily(mode,candidate)
    if(family && seen.has(family.id)) return []
    if(family) seen.add(family.id)
    const kind=family ? operations[family.id] || family.operations[0][0] : candidate
    return [describe(kind,family?.label || labels[kind] || kind,family?.id,family?.operations.map(([kind,label])=>`${kind} ${label}`).join(' '))]
  }).filter(Boolean)
}

export function selectPickerEntries(entries,{query='',category='all',output='all',capability='all',sort='name',direction='asc'}={}) {
  const needle=query.trim().toLocaleLowerCase('de')
  const key=entry=>({name:entry.label,category:nodeCategories.find(([id])=>id===entry.category)?.[1] || entry.category,output:portStyle(entry.output).name,inputs:entry.inputs}[sort] ?? entry.label)
  const matchesType=entry=>(category==='all' || entry.category===category) && (output==='all' || entry.output===output)
  return entries.flatMap(entry=>{
    if(matchesType(entry))return [entry]
    const variant=entry.variants?.find(matchesType)
    return variant ? [{...entry,...variant}] : []
  }).filter(entry=>
    (capability==='all' || entry.available && entry.variable===(capability==='yes'))
    && `${entry.label} ${entry.kind} ${entry.description} ${entry.search || ""}`.toLocaleLowerCase('de').includes(needle))
    .sort((a,b)=>{
      const left=key(a),right=key(b)
      const order=typeof left==='number' ? left-right : String(left).localeCompare(String(right),'de',{numeric:true})
      return (order || a.label.localeCompare(b.label,'de'))*(direction==='desc'?-1:1)
    })
}

export function groupPickerEntries(entries,group='none') {
  if(group==='none') return [['all',entries]]
  const groups=new Map()
  for(const entry of entries) {
    const key=group==='property' ? entry.available ? entry.variable ? 'yes':'no' : 'unknown' : entry[group]
    if(!groups.has(key)) groups.set(key,[])
    groups.get(key).push(entry)
  }
  return [...groups]
}
