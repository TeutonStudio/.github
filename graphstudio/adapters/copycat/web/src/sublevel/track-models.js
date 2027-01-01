import {sides} from './catalog.js'

// The blockstate describes the mount. Tracks+ stores the fitted wheel in
// the block entity. The two drive wheels at opposite ends wrap differently.
export function trackNeighbors(entries){
  const tracks=new Map()
  for(const {cell} of entries)if(cell.block==='tracks:track_mount'&&cell.at)
    tracks.set(cell.at.join(','),cell)
  return cell=>{
    if(cell.block!=='tracks:track_mount'||!cell.at)return ''
    const [x,,z]=sides[cell.state.facing]
    const neighbor=step=>tracks.get([cell.at[0]-step*z,cell.at[1],cell.at[2]+step*x].join(','))
    const next=neighbor(1)
    if(!next&&neighbor(-1))return 'end'
    if(next?.data?.HeldTrackItem?.id?.endsWith('_drive_wheel'))return 'beforeEnd'
    return ''
  }
}

// TrackRenderTuning offsets are in block units at zero suspension travel.
// Only the layout changes here. The meshes and UVs come from tracks:block/.
export async function trackLayers(cell,state,library,neighbor){
  const data=cell.data||{}
  const match=/^tracks:(small_|large_)?(track_drive_wheel|suspension_track)$/.exec(data.HeldTrackItem?.id)
  if(!match)return []
  const drive=match[2]==='track_drive_wheel',reverse=drive&&neighbor==='end'
  const size=match[1]==='small_'?0:match[1]==='large_'?2:1
  const scale=(drive?[.8,1,1.25]:[.75,1,1.25])[size]
  const y=(drive?[-.1,0,-.3]:[-.45,-.25,-.9])[size]
  const offset=key=>Number.isFinite(data[key])?data[key]:0
  const rotation={y:{east:0,south:90,west:180,north:270}[state.facing]}
  const sign=reverse?-1:1
  async function piece(id,y,z,sx,sy=1,sz=1,angle=0){
    const model=await library.resolvePart('tracks:block/'+id,rotation)
    const belt=id.includes('link'),flip=belt?sign:1
    const a=angle*Math.PI/180
    return model.layers.map(layer=>({...layer,transform(p){
      const h=p.y*sy,d=p.z*sz
      p.set(1+offset('LongitudinalOffset')+flip*p.x*sx,
        y+offset('HeightOffset')+h*Math.cos(a)-d*Math.sin(a),
        z*sign+offset('LateralOffset')+flip*(h*Math.sin(a)+d*Math.cos(a)))
    }}))
  }
  const parts=[piece(drive?'cogs':'wheels',y,drive&&size===0?-.125:0,scale)]
  // The reference drill uses the small chain. At rest the lower run slopes
  // from the drive wheel to the first suspension and back at the other end.
  if(size===0&&drive){
    const rise=reverse?.55:0
    parts.push(piece('wrapped_link',.625,-.225,scale*1.175,1.125),
      piece('track_link',.6,-.475,scale*1.15,1,1,3),
      piece('track_link_down',reverse?-.55:-.5,reverse?-.425:-.475,scale*1.15,1.05,
        Math.hypot(1,reverse?.75:.5),10.75+Math.atan(rise)*180/Math.PI))
  }else if(size===0){
    const rise=neighbor==='beforeEnd'?.5:0
    parts.push(piece('track_link',.55,-.5,scale*1.225),
      piece('track_link_down',-.9,-.475,scale*1.225,1,Math.hypot(1,rise),Math.atan(rise)*180/Math.PI))
  }
  return (await Promise.all(parts)).flat()
}
