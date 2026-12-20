import {deriveRoofTakeoff,type TakeoffSettings,type RoofTakeoff} from './roof-takeoff.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {revisionPlanes} from './roof-topology.ts'
import {measureRoof} from './roof-model.ts'
import {buildRoof3d} from './roof-3d.ts'

export function takeoffDiagnostics(roof:RoofMeasurementRevision,settings:TakeoffSettings){
 const planes=revisionPlanes(roof),totals=measureRoof(planes)
 const rows: {plane:number;sheets:number;stockMm:number}[]=[]
 const blockers:string[]=[]
 const surfaces=new Map<number,NonNullable<ReturnType<typeof buildRoof3d>>>()
 let complete:RoofTakeoff|null=null
 try{complete=deriveRoofTakeoff(planes,settings)}catch(e){blockers.push('Whole roof: '+(e instanceof Error?e.message:'Unsupported takeoff.'))}
 for(const [i,p] of planes.entries()){
  const label='Plane '+(i+1)+': '
  const missing=[p.pitchCentidegrees===null?'pitch':null,p.fallAzimuthCentidegrees===undefined?'fall direction':null,p.anchorHeightMm===undefined?'first-vertex elevation':null].filter(Boolean)
  if(missing.length){blockers.push(label+'missing '+missing.join(', ')+'.');continue}
  try{
   const model=buildRoof3d([p]);if(model)surfaces.set(i,model)
   const r=deriveRoofTakeoff([p],settings)
   if(r)rows.push({plane:i+1,sheets:r.sheetCount,stockMm:r.totalSheetLengthMm})
  }catch(e){blockers.push(label+(e instanceof Error?e.message:'Unsupported stock layout.'))}
 }
 for(const [i,e] of totals.edges.entries()){
  const label='Edge '+(i+1)+' (plane '+e.planes.map(n=>n+1).join('/')+'): '
  if(e.planes.some(n=>!surfaces.has(n))){blockers.push(label+'true length and classification unavailable.');continue}
  if(e.planes.length===2){
   const get=(n:number,p:{x:number;y:number})=>surfaces.get(n)!.planes[0]!.find(v=>v.x===p.x&&v.y===p.y)!.z
   if([e.a,e.b].some(p=>Math.abs(get(e.planes[0]!,p)-get(e.planes[1]!,p))>1))blockers.push(label+'shared elevations conflict; join and capping unresolved.')
  }
 }
 if(complete)for(const [i,e] of complete.edges.entries()){
  if(e.kind==='unknown'||e.kind==='transition')blockers.push('Edge '+(i+1)+' (plane '+e.planes.map(n=>n+1).join('/')+'): '+e.kind+' classification; verify before assigning product.')
 }
 const rules=['Stock to finished cuts: profile-specific cut, lap and installation rules unverified.','Capping and valley products: verified lap and cutting rules unavailable; no manufacturing quantity.','Flashings, fasteners, supports and other accessories: required profile/system evidence unavailable.']
 return {measurementId:roof.id,measurementRevision:roof.revision,algorithm:'convex-strip-v1' as const,settings:{...settings},rows,
  partial:!complete,stockSubtotalMm:rows.length?rows.reduce((s,v)=>s+v.stockMm,0):null,blockers,rules,manufacturingAllowed:false as const}
}
