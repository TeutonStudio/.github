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

const panelSteps = {
  'touchdisplay.getStorageGroup':['Speichergruppe','Fasst Tanks (fluid) oder Inventare (item) zusammen. CC-Namen mit Komma trennen, leer für alle.'],
  'touchdisplay.getFlow':['Durchfluss berechnen','Änderung pro Spielsekunde. Positiv bei Zulauf, negativ bei Verbrauch.'],
  'touchdisplay.getRemainingTime':['Restlaufzeit berechnen','Zeit bis leer oder voll aus Menge, Kapazität und Durchfluss.'],
  'touchdisplay.isThreshold':['Grenzwertschalter','Ein bei oder unter der unteren Grenze, aus ab der oberen. Speichergruppen liefern den Füllstand in Prozent.'],
  'touchdisplay.touchButton':['Touch-Schaltfläche','Zeichnet eine Taste. Den Rückgabeknoten für die Abfrage eines Tipps verwenden. Angaben in Prozent.'],
  'touchdisplay.getPage':['Seitenverwaltung','Blättert vor oder zurück. Start bei Seite 1, nach der letzten Seite folgt die erste.'],
  'touchdisplay.showText':['Schrift anzeigen','Passt Text in eine Fläche in Prozent ein. Ohne Maße wird die ganze Anzeige genutzt. Platzhalter wie {percent}, {total}, {flow} oder {time} mit Daten verbinden.'],
  'touchdisplay.showAlarm':['Alarmanzeige','Zeigt bei aktivem Signal einen invertierten Warnhinweis. Fläche in Prozent.'],
  'touchdisplay.showTrend':['Verlaufsdiagramm','Bis zu 240 Messpunkte pro Kurve. Werte oder Speichergruppen verbinden. Fläche in Prozent.'],
  'touchdisplay.showSvg':['SVG anzeigen','Skaliert ein einfarbiges SVG mit viewBox proportional in die Fläche. Angaben in Prozent.'],
  'peripherals.getSvgPixels':['SVG in Pixel umwandeln','Liefert binäre Bildzeilen für eine frei gewählte Rastergröße.'],
  'touchdisplay.getStorageView':['Touchliste steuern','Tipp, Wischen und automatische Aktualisierung je Display verarbeiten. Intervall in Sekunden, 1 bis 60.'],
  'touchdisplay.getStorageContents':['Speicher auslesen','Inventare und Tanks finden, gleiche IDs zusammenzählen und die Auswahl beibehalten.'],
  'touchdisplay.getTankLevels':['Tankfüllstand berechnen','Mengen und Kapazitäten in mB auswerten. Unbekannte Kapazität bleibt offen.'],
  'touchdisplay.showStorage':['Speicherliste anzeigen','Liste, Inhalt und Füllbalken bei Änderungen auf das Touchdisplay zeichnen.'],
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
  if(panelSteps[entry.id]){
    const [label,description]=panelSteps[entry.id]
    defs[kind]={...defs[kind],label,description}
    for(const port of ports)port.label=({event:'Ereignis',seconds:'Intervall (s)',view:'Ansicht',
      data:'Daten',addresses:'CC-Namen',kind:'Art (fluid / item)',key:'Speichername',low:'Einschalten bis',high:'Ausschalten ab',
      value:'Messwert',label:'Beschriftung',active:'Alarm aktiv',pages:'Seiten',forward:'Vorwärts',backward:'Zurück',
      x:'Links (%)',y:'Oben (%)',width:entry.context==='peripherals'?'Breite (px)':'Breite (%)',
      height:entry.context==='peripherals'?'Höhe (px)':'Höhe (%)',align:'left / center / right',text:'Text',samples:'Messpunkte',svg:'SVG-Code'})[port.label] || port.label
  }
  if(call.sequenced)for(const [index,result] of call.returns.entries()){
    const current=kind+'.return.'+(index+1)
    projected.set(current,{kind,index})
    defs[current]={label:entry.id==='touchdisplay.touchButton'?'Schaltfläche angetippt':label+' → '+result.name,output:graphType(result.type),ports:[socket('call','RESULT_OF:'+kind,'Aufruf')],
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
