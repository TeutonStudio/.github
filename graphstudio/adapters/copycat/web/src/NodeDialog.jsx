import { IconSelect } from './IconSelect.jsx'
import { Component, useMemo, useRef, useState } from 'react'
import { Modal } from './Modal.jsx'
import { names } from './Inspector.jsx'
import { NodeAppearance } from './NodeAppearance.jsx'
import { nodeCategories, nodeCategoryColors } from './node-catalog.js'
import { pickerEntries, selectPickerEntries, groupPickerEntries } from './node-picker.js'
import { portStyle } from './port-styles.js'
import {configureNode} from './node-controls.js'
const labels = {...names, POSITION_X:'Position zerlegen', POSITION:'Position zusammenführen (hB)'}
const capabilityLabel='Kommutativ & Assoziativ'
const capabilityHint='Variable Eingangsanzahl; Eingänge lassen sich frei umsortieren und gruppieren.'

const pageSize=32
const noExtras=[]
class CardPreview extends Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed?<span>{this.props.label} · Vorschau nicht verfügbar</span>:this.props.children
  }
}

export function NodeDialog({extraEntries=noExtras,preferBlocks=false,partCount=0,mode='building',kinds,count,maxNodes,onAdd,onPlace,onClose,properties={}}) {
  const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[output,setOutput]=useState('all'),[capability,setCapability]=useState('all')
  const [sort,setSort]=useState('name'),[direction,setDirection]=useState('asc'),[group,setGroup]=useState('none'),[selected,setSelected]=useState(null)
  const [operations,setOperations]=useState(preferBlocks?{condition:'VEHICLE_BLOCK_IF'}:{}),[drafts,setDrafts]=useState({})
  const [drag,setDrag]=useState(null),pointer=useRef(null)
  const [offset,setOffset]=useState(0)
  const scroll=useRef(null)
  const {entries,failed}=useMemo(()=>{
    const failed=[]
    const entries=pickerEntries(kinds,mode,labels,properties,operations,drafts,kind=>failed.push(kind),extraEntries)
    return {entries,failed}
  },[kinds,mode,properties,operations,drafts,extraEntries])
  const matches=selectPickerEntries(entries,{query,category,output,capability,sort,direction})
  const filtered=preferBlocks&&!query&&category==='all'&&sort==='name'&&direction==='asc'
    ? [...matches.filter(e=>e.category==='sublevel'),...matches.filter(e=>e.category!=='sublevel')]:matches
  const start=offset<filtered.length?offset:0
  const grouped=groupPickerEntries(filtered.slice(start,start+pageSize),group)
  const paginate=next=>{setOffset(next);setSelected(null);scroll.current?.scrollTo(0,0)}
  const selectedEntry=filtered.find(entry=>entry.kind===selected)
  const atLimit=entry=>entry?.preview.node.vehicleKind?partCount>=1024:count>=maxNodes
  const filterEntries=entries.flatMap(entry=>entry.variants || [entry])
  const outputTypes=[...new Set(filterEntries.map(entry=>entry.output))].sort((a,b)=>portStyle(a).name.localeCompare(portStyle(b).name,'de'))
  const categoryLabel=id=>nodeCategories.find(([key])=>key===id)?.[1] || id
  const groupLabel=key=>group==='category' ? categoryLabel(key) : group==='output' ? `Ausgang: ${portStyle(key).name}` : group==='property' ? `${capabilityLabel}: ${key==='unknown'?'Unbekannt':key==='yes'?'Ja':'Nein'}` : 'Alle Knoten'
  const chooseOperation=(entry,kind)=>{
    if(entry.family==='condition') {
      const mode=entry.variants.find(variant=>variant.kind===kind)
      if(category!=='all' && category!==mode.category)setCategory('all')
      if(output!=='all' && output!==mode.output)setOutput('all')
    }
    setOperations(current=>({...current,[entry.family]:kind}))
    setSelected(kind)
  }
  const startPointer=(event,kind)=>{
    if(!onPlace || atLimit(filtered.find(e=>e.kind===kind)) || event.button!==0 || !event.target.closest('.node-catalog-select')) return
    pointer.current={id:event.pointerId,kind,x:event.clientX,y:event.clientY,moving:false}
  }
  const movePointer=event=>{
    const origin=pointer.current
    if(!origin || origin.id!==event.pointerId) return
    if(!origin.moving && Math.hypot(event.clientX-origin.x,event.clientY-origin.y)<6) return
    event.currentTarget.setPointerCapture(event.pointerId)
    origin.moving=true;setSelected(origin.kind);setDrag({kind:origin.kind,x:event.clientX,y:event.clientY})
  }
  const endPointer=event=>{
    const origin=pointer.current;pointer.current=null
    if(!origin?.moving) return
    event.preventDefault();setDrag(null)
    const choice=filtered.find(e=>e.kind===origin.kind)
    if(choice&&!atLimit(choice))onPlace(choice.preview.node,{x:event.clientX,y:event.clientY})
  }
  return <Modal title="Knoten hinzufügen" className={`node-dialog${drag?' is-dragging':''}`} onClose={onClose}>
    <div className="node-dialog-content" ref={scroll} onChangeCapture={()=>setOffset(0)}>
      <p className="hint">Operator wählen, Anschlüsse und Erklärung prüfen. Ein Klick wählt nur die Vorschau. Ziehe den Knoten an die gewünschte Stelle auf der Karte.</p>
      <div className="node-picker-toolbar">
        <label>Suchen<input type="search" data-autofocus value={query} placeholder="Name, Operator oder Aufgabe …" onChange={event=>setQuery(event.target.value)}/></label>
        <label>Sortieren nach<IconSelect domain="sort" aria-label="Sortieren nach" value={sort} onChange={event=>setSort(event.target.value)}><option value="name">Name</option><option value="category">Kategorie</option><option value="output">Ausgang</option><option value="inputs">Eingangsanzahl</option></IconSelect></label>
        <label>Reihenfolge<IconSelect domain="direction" aria-label="Reihenfolge" value={direction} onChange={event=>setDirection(event.target.value)}><option value="asc">Aufsteigend</option><option value="desc">Absteigend</option></IconSelect></label>
        <label>Gruppieren nach<IconSelect domain="grouping" aria-label="Gruppieren nach" value={group} onChange={event=>setGroup(event.target.value)}><option value="none">Keine Gruppierung</option><option value="category">Kategorie</option><option value="output">Ausgang</option><option value="property">{capabilityLabel}</option></IconSelect></label>
      </div>
      {extraEntries.length>0&&<div className="button-row node-catalog-shortcuts">
        <button type="button" aria-pressed={category==='all'} onClick={()=>{setCategory('all');paginate(0)}}>Alle Kategorien</button>
        <button type="button" aria-pressed={category==='sublevel'} onClick={()=>{setCategory('sublevel');paginate(0)}}>Sublevel · Blöcke</button>
      </div>}
      {failed.length>0&&<p role="status">Vorschau nicht verfügbar für {failed.join(', ')}</p>}
      <details className="node-picker-filters"><summary>Filtern</summary><div>
        <label>Kategorie<IconSelect domain="category" aria-label="Kategorie" value={category} onChange={event=>setCategory(event.target.value)}><option value="all">Alle Kategorien</option>{nodeCategories.filter(([id])=>filterEntries.some(entry=>entry.category===id)).map(([id,label])=><option key={id} value={id}>{label}</option>)}</IconSelect></label>
        <label>Ausgang<IconSelect domain="type" aria-label="Ausgang" value={output} onChange={event=>setOutput(event.target.value)}><option value="all">Alle Ausgänge</option>{outputTypes.map(type=><option key={type} value={type}>{portStyle(type).symbol} {portStyle(type).name}</option>)}</IconSelect></label>
        <label title={capabilityHint}>{capabilityLabel}<IconSelect domain="capability" aria-label={capabilityLabel} value={capability} onChange={event=>setCapability(event.target.value)}><option value="all">Alle Knoten</option><option value="yes">Ja · variable Eingänge, frei umsortierbar</option><option value="no">Nein</option></IconSelect></label>
      </div><p className="hint">{capabilityLabel}: {capabilityHint}</p></details>
      <p className="hint" role="status">{filtered.length} passende Knoten · {count} / {maxNodes} auf der Karte</p>
      {grouped.map(([key,list])=><details className="node-picker-group" key={`${group}:${key}`} open><summary>{group!=='none' && group==='category' && <span aria-hidden="true" className="category-color" style={{backgroundColor:nodeCategoryColors[key]}}/>}{groupLabel(key)} · {list.length}</summary>
        <div className="node-catalog">{list.map(entry=><article className={`node-catalog-card${selected===entry.kind?' is-selected':''}`} key={entry.kind} onClick={()=>setSelected(entry.kind)} onPointerDown={event=>startPointer(event,entry.kind)} onPointerMove={movePointer} onPointerUp={endPointer} onPointerCancel={()=>{pointer.current=null;setDrag(null)}}>
          <div role="button" tabIndex={0} className="node-catalog-select" aria-label={`${entry.label} auswählen`} aria-pressed={selected===entry.kind} onKeyDown={event=>{if(event.target===event.currentTarget && ['Enter',' '].includes(event.key)){event.preventDefault();setSelected(entry.kind)}}}><CardPreview label={entry.label}><NodeAppearance preview data={{...entry.preview,modeOptions:entry.modeOptions,onInputOrder:order=>setDrafts(current=>({...current,[entry.kind]:configureNode(entry.preview.node,'$inputOrder',order)})),onControl:(path,value)=>setDrafts(current=>({...current,[entry.kind]:configureNode(entry.preview.node,path,value)})),onOperation:entry.family?kind=>chooseOperation(entry,kind):undefined}}/></CardPreview></div>
          <p>{entry.description}</p>
          <small>{entry.output==='NO_OUTPUT'?'Kein Ausgang':portStyle(entry.output).symbol+' Ausgang · '+portStyle(entry.output).name} · {entry.inputs} {entry.inputs===1?'Eingang':'Eingänge'}</small>
          <dl className="node-algebra" title={capabilityHint}><div><dt>{capabilityLabel}:</dt><dd>{entry.available ? entry.variable?'Ja':'Nein':'—'}</dd></div></dl>
        </article>)}</div>
      </details>)}
      {!filtered.length && <p>Keine passenden Knoten. Ändere die Suche oder die Filter.</p>}
    </div>
    <footer><button type="button" onClick={onClose}>Schließen</button>
      {filtered.length>pageSize&&<div className="button-row" aria-label="Katalogseiten">
        <button type="button" disabled={!start} onClick={()=>paginate(start-pageSize)}>Zurück</button>
        <span>{start+1}–{Math.min(filtered.length,start+pageSize)} / {filtered.length}</span>
        <button type="button" disabled={start+pageSize>=filtered.length} onClick={()=>paginate(start+pageSize)}>Weiter</button>
      </div>}<button type="button" disabled={!selectedEntry || atLimit(selectedEntry)} onClick={()=>onAdd(selectedEntry.preview.node)}>Ausgewählten Knoten in Kartenmitte einfügen</button></footer>
    {drag && filtered.some(e=>e.kind===drag.kind) && <div aria-hidden="true" className="node-drag-preview" style={{left:drag.x+12,top:drag.y+12}}><CardPreview label={drag.kind}><NodeAppearance preview data={filtered.find(entry=>entry.kind===drag.kind).preview}/></CardPreview></div>}
  </Modal>
}
