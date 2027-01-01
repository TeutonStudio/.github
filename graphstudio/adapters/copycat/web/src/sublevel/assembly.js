import {catalog,sides,axis,opposite,add,sub,times} from './catalog.js'
import {operation,output,inputs,inputType,directSide,inputSide,sideOutputs,leaves,sourceOfSide} from './block-graph.js'

const directions=Object.keys(sides)
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0)
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const along={x:'east',y:'up',z:'south'}
const xyz=Object.keys(along)
const directionOf=v=>directions.find(s=>dot(sides[s],v)===1)
// The 24 proper rotations of a cube. Prefer the least change of orientation,
// then keep world up where possible. Reflections are never allowed.
const rotations=directions.flatMap(x=>directions.filter(y=>axis(x)!==axis(y)).map(y=>{
  const columns=[sides[x],sides[y],cross(sides[x],sides[y])]
  const vector=v=>xyz.map((_,i)=>columns.reduce((s,c,k)=>s+c[i]*v[k],0))
  const face=Object.fromEntries(directions.map(d=>[d,directionOf(vector(sides[d]))]))
  const score=columns.reduce((s,c,k)=>s+c[k],0)*4+columns[1][1]
  return {vector,face,score}
})).sort((a,b)=>b.score-a.score)
const identity=rotations[0]
const perpendicular=facing=>xyz.filter(k=>k!==axis(facing))

function rotateState(cell,r){
  const {fields}=catalog[cell.block]
  if(r===identity)return cell.state
  const state={...Object.fromEntries(Object.entries(fields).map(([k,options])=>[k,options[0]])),...cell.state}
  const remapAxis=a=>axis(r.face[along[a]])
  for(const key of ['axis','horizontal_axis'])if(Object.hasOwn(along,state[key]))state[key]=remapAxis(state[key])
  for(const key of ['facing','horizontal_facing','direction','orientation','placement_facing'])if(Object.hasOwn(r.face,state[key]))state[key]=r.face[state[key]]
  if(state.axis_along_first!=null&&state.facing){
    const from=perpendicular(cell.state.facing||fields.facing[0])[state.axis_along_first==='true'?0:1]
    state.axis_along_first=String(perpendicular(state.facing)[0]===remapAxis(from))
  }
  for(const prefix of ['', 'open_']){
    for(const dir of directions){
      const key=prefix+dir
      if(cell.state[key]==null)continue
      const next=prefix+r.face[dir]
      if(fields[next])state[next]=cell.state[key]
      else if(cell.state[key]!==fields[key]?.[0])return null
    }
  }
  // Standing controls and belts cannot be turned into unsupported wall variants.
  if(r.face.up!=='up'&&(cell.block==='create:belt'||['ceiling','face','attachment','half','target','double_face'].some(key=>key in state)))return null
  return Object.entries(state).every(([key,v])=>fields[key]?.includes(v))?state:null
}
function allPorts(shape){
  return new Set([...shape.refs.flatMap(ref=>Object.values(ref.ports)),
    ...[...shape.pending,...shape.aux].flatMap(c=>[c.a,c.b])])
}
function transform(shape,r,offset,states){
  const point=pos=>add(r.vector(pos),offset)
  for(const [i,c] of shape.blocks.entries()){
    if(states)c.state=states[i]
    c.at=point(c.at)
    if(c.data.Controller)c.data.Controller=point(c.data.Controller)
  }
  for(const p of allPorts(shape)){
    p.side=r.face[p.side]
    p.at=p.cell.at
  }
  return shape
}
function combine(a,b){
  for(const key of ['blocks','pending','aux','refs'])a[key].push(...b[key])
  return a
}
const empty=()=>({blocks:[],pending:[],aux:[],refs:[]})
function unique(shape,used,path,prefix){
  for(const cell of shape.blocks){
    if(used.has(cell.path))cell.path=path+prefix+'/'+cell.path.slice(path.length)
    used.add(cell.path)
  }
}
function extreme(candidates,index){
  if(index!=null)return candidates[index]
  return candidates.reduce((best,p)=>!best||dot(p.cell.at,sides[p.side])>dot(best.cell.at,sides[p.side])?p:best,undefined)
}
function anchors(shape,id,key){
  return shape.refs.filter(r=>r.id===id).map(r=>r.ports[key]).filter(Boolean)
}
function baseShape(id,item){
  const refs=item.blocks.length?[{id,ports:item.ports}]:[]
  for(const cell of item.blocks)cell.members=[id]
  return {blocks:item.blocks,pending:item.pending,aux:item.aux,refs}
}
function connect(a,b,A,B,n,report){
  const pin=n.fixed&&n.placement
  const candidates=pin?rotations.filter(r=>r.face.east===pin.east&&r.face.up===pin.up):
    n.rotate===false||n.fixed?[identity]:
    rotations.filter(r=>r.face[B.side]===opposite[A.side])
  const target=add(A.cell.at,sides[A.side])
  const occupied=new Set(a.blocks.map(c=>c.at.join()))
  let fallback
  for(const r of candidates){
    const states=b.blocks.map(c=>rotateState(c,r))
    if(states.includes(null))continue
    const offset=pin?pin.offset:n.fixed?[0,0,0]:sub(target,r.vector(B.cell.at))
    const placement={r,states,offset}
    fallback??=placement
    if(b.blocks.some(c=>occupied.has(add(r.vector(c.at),offset).join())))continue
    fallback=placement;break
  }
  if(!fallback){
    report('Keine zulässige Drehung für diese Blockseiten')
    fallback={r:identity,offset:sub(target,B.cell.at)}
  }
  transform(b,fallback.r,fallback.offset,fallback.states)
  a.pending.push({a:A,b:B,main:true})
  combine(a,b)
  return {east:fallback.r.face.east,up:fallback.r.face.up,offset:fallback.offset}
}

// Walk from consumers back to their sources before placing any blocks. A
// source shared by both branches stays live if any active consumer needs it.
export function planBranches(nodes,condition){
  const choices=new Map(),skipped=new Set(),problems=new Map()
  if(![...nodes.values()].some(n=>n.kind==='BLOCK_IF'))return {choices,skipped,problems}
  const visiting=new Set(),ordered=new Map(),needed=new Set(nodes.keys())
  function visit(n){
    if(!n||ordered.has(n))return
    if(visiting.has(n))throw Error('Kreis im Blockgraphen bei '+n.id)
    visiting.add(n)
    const sources=[]
    for(const [key,id] of Object.entries(n.inputs||{})){
      const from=nodes.get(id)
      visit(from)
      // Reading a face must never activate its block on the other branch.
      if(n.kind==='BLOCK_SIDE'||directSide(from,n,key))continue
      needed.delete(id)
      sources.push(id)
    }
    visiting.delete(n)
    ordered.set(n,sources)
  }
  for(const n of nodes.values())visit(n)
  for(const [n,sources] of [...ordered].reverse()){
    if(!needed.has(n.id)){skipped.add(n.id);continue}
    if(n.kind==='BLOCK_IF'){
      try{
        const key=condition(n)?'yes':'no'
        choices.set(n.id,key)
        needed.add(n.inputs[key])
      }catch(error){problems.set(n,error.message)}
    }else{
      for(const id of sources)needed.add(id)
    }
  }
  return {choices,skipped,problems}
}

// Evaluate typed block values separately from placement. Only terminal block
// values enter the world. Side readers never add or consume physical blocks.
export function assemble(def,row,path,{functions,number,readCount,enabled,nodes,plan,place,errors,disabled,positions,spend}){
  const active=new Set(),cache=new Map(),used=new Set(),consumed=new Set()
  const diagnostics=new Set(),trees={},sizes={},occurrences={},placements={},sideCounts={}
  const report=(n,msg)=>{diagnostics.add(n.id);errors.push(path+(n.label||operation(n)?.title||n.id)+' · '+msg)}
  const {choices,skipped,problems}=plan
  for(const [n,message] of problems)report(n,message)
  for(const n of def.nodes){
    if(skipped.has(n.id))continue
    for(const [key,label] of Object.entries(inputs(n))){
      const id=n.inputs[key]
      if(n.kind==='BLOCK_IF')consumed.add(id)
      if(!id&&(key==='count'||n.kind==='ERROR'))continue
      const from=nodes.get(id)
      if(directSide(from,n,key)&&inputSide(from,n,key)){
        if(!sideOutputs(from,{functions}).includes(inputSide(from,n,key)))report(n,label+' · Ungültige Blockseite oder fehlender Funktionsanschluss')
        continue
      }
      if(!id||!from||output(from)!==inputType(n,key)){
        report(n,label+' fehlt oder hat den falschen Typ')
      }
    }
  }
  function evaluate(id){
    if(cache.has(id))return cache.get(id)
    if(active.has(id))throw Error('Kreis im Blockgraphen bei '+id)
    const n=nodes.get(id)
    if(!n||skipped.has(id)||diagnostics.has(id))return null
    active.add(id)
    const a=n.inputs||{}
    const get=key=>evaluate(a[key])
    const take=key=>{
      const shape=get(key)
      if(!shape)return null
      consumed.add(a[key])
      // A template can feed several independent operators. Only a branch needs
      // its own copy. Reference identity within the copied shape is preserved.
      return structuredClone(shape)
    }
    const locate=(shape,key,blockKey)=>{
      const from=nodes.get(a[key])
      if(skipped.has(from.id)){
        report(n,inputs(n)[key]+' ist im gewählten Zweig nicht verfügbar')
        return null
      }
      const s=directSide(from,n,key)?{id:from.id,via:from.id,port:inputSide(from,n,key)}:get(key)
      if(!s)return null
      if(!leaves(def,a[blockKey]).some(b=>b.id===s.id)){
        report(n,inputs(n)[key]+' gehört nicht zu '+inputs(n)[blockKey])
        return null
      }
      const all=anchors(shape,s.id,s.port)
      const list=all.filter(p=>p.cell.members.includes(s.via))
      if(from.kind==='BLOCK_SIDE')sideCounts[a[key]]=Math.min(sideCounts[a[key]]??Infinity,list.length)
      if(!list.length&&all.length)report(n,inputs(n)[key]+' stammt aus einer anderen Baugruppe')
      const found=extreme(list,s.index)
      if(!found&&list.length)report(n,'Dieses Exemplar existiert nicht')
      return found
    }
    let value
    if(!operation(n))value=baseShape(id,place(id))
    else if(n.kind==='BLOCK_IF')value=take(choices.get(id))
    else if(n.kind==='ERROR')value=take('block')
    else if(n.kind==='BLOCK_SIDE'){
      const source=sourceOfSide(def,n)
      if(!source)report(n,'Ursprungsblock auswählen')
      else if(source.call?!Object.hasOwn(functions[source.call].ports,n.side):!Object.hasOwn(sides,n.side))
        report(n,'Ungültige Seite oder fehlender Funktionsanschluss')
      else {
        const input=get('block')
        if(input)value={id:source.id,via:a.block,port:n.side,index:n.index}
      }
    }else if(n.kind==='COUNT'){
      value=number(n.count)
    }else if(n.kind==='BLOCK_ROW'){
      const block=take('block')
      const count=n.countSource?readCount?.(n.countSource):a.count?get('count'):number(n.count)
      if(n.countSource&&count==null)report(n,'Zahl aus der Graphkarte fehlt oder kann nicht berechnet werden')
      else if(!Number.isInteger(count)||count<(n.allowZero?0:1)||count>512)report(n,'Anzahl muss zwischen '+(n.allowZero?0:1)+' und 512 liegen')
      else if(count>0&&block&&enabled(n)){
        const side=locate(block,'side','block')
        if(side){
          const direction=sides[side.side]
          const projection=block.blocks.map(c=>dot(c.at,direction))
          const length=Math.max(...projection)-Math.min(...projection)+1
          spend((count-1)*block.blocks.length)
          value=empty()
          for(let i=0;i<count;i++){
            const copy=i?structuredClone(block):block
            if(i){
              transform(copy,identity,times(direction,length*i))
              for(const c of copy.blocks)c.path=path+id+'['+(i+1)+']/'+c.path.slice(path.length)
            }
            combine(value,copy)
          }
        }
      }
    }else if(n.kind==='BLOCK_JOIN'){
      const first=take('left'),second=take('right'),third=n.blockCount===3?take('blockC'):null
      if(first&&second){
        const start=locate(first,'sideA','left'),inlet=locate(second,'sideB','right')
        value=first
        if(start&&inlet&&enabled(n)){
          const paths=new Set(first.blocks.map(c=>c.path))
          unique(second,paths,path,id)
          placements[id]=connect(first,second,start,inlet,n,msg=>report(n,msg))
          if(third){
            // Look up the outgoing face on the transformed second operand
            // alone, even if the first and second use the same template.
            const outlet=locate(second,'sideBOut','right'),end=locate(third,'sideC','blockC')
            if(outlet&&outlet.cell===inlet.cell&&outlet.side===inlet.side)
              report(n,'Für Seite 2 und Seite 3 unterschiedliche Flächen von Block 2 wählen')
            else if(outlet&&end){
              unique(third,paths,path,id+'[3]')
              connect(first,third,outlet,end,{rotate:n.rotate},msg=>report(n,'Block 3 · '+msg))
            }
          }
        }
      }
    }
    if(output(n)==='Block'){
      value??=empty()
      if(operation(n)){
        spend(value.blocks.length)
        for(const c of value.blocks)c.members.push(id)
      }
    }
    active.delete(id)
    cache.set(id,value)
    return value
  }
  for(const n of def.nodes)evaluate(n.id)
  const result=empty()
  for(const n of def.nodes){
    if(output(n)!=='Block'||consumed.has(n.id))continue
    const item=cache.get(n.id)
    if(!item)continue
    unique(item,used,path,n.id)
    for(const cell of item.blocks)cell.assembly=n.id
    combine(result,item)
  }
  const visible=new Map()
  for(const c of result.blocks)for(const id of c.members){
    if(!visible.has(id))visible.set(id,[])
    visible.get(id).push(c)
  }
  for(const n of def.nodes){
    const id=n.id,refs=result.refs.filter(r=>r.id===id)
    const ports={}
    const keys=new Set(refs.flatMap(r=>Object.keys(r.ports)))
    for(const k of keys)ports[k]=extreme(anchors(result,id,k))
    const blocks=visible.get(id)||[]
    const side=n.kind==='BLOCK_SIDE'?cache.get(id):null
    if(side){
      const copies=result.refs.filter(r=>r.id===side.id&&r.ports[side.port]?.cell.members.includes(side.via))
      const endpoint=extreme(copies.map(r=>r.ports[side.port]),side.index)
      occurrences[id]=copies.slice(0,sideCounts[id]).map(r=>r.ports)
      if(endpoint){ports.side=endpoint;blocks.push(endpoint.cell)}
    }
    if(!path){
      sizes[id]=cache.get(id)?.blocks?.length||0
      if(!blocks.length&&n.kind!=='COUNT'&&n.kind!=='ERROR'&&!diagnostics.has(id))disabled.add(id)
      if(blocks.length)positions[id]=blocks[0].at
      trees[id]=blocks
      occurrences[id]??=refs.map(r=>r.ports)
    }
    row.set(id,{blocks,ports,copies:refs.map(r=>r.ports)})
  }
  return {...result,trees,sizes,occurrences,diagnostics,placements,skipped}
}
