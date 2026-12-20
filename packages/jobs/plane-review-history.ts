import {canonical} from './capture-history.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'

export type PlaneDecision={id:string;jobId:string;roofId:string;plane:number;sequence:number;decision:'reviewed'|'rejected';evidence:string;at:string}
const planes=(roof:RoofMeasurementRevision)=>roof.planes??[{vertices:roof.vertices,pitchCentidegrees:roof.pitchCentidegrees}]
const key=(roofId:string,plane:number,sequence:number)=>'plane-review:'+roofId+':'+plane+':'+sequence
export function planeDecision(roof:RoofMeasurementRevision,plane:number,sequence:number,decision:PlaneDecision['decision'],evidence:string,at:string):PlaneDecision{
 if(!Number.isSafeInteger(plane)||plane<0||!planes(roof)[plane]||!Number.isSafeInteger(sequence)||sequence<1||
    !['reviewed','rejected'].includes(decision)||typeof evidence!=='string'||!evidence.trim()||evidence.length>400||
    typeof at!=='string'||!Number.isFinite(Date.parse(at)))throw Error('A valid plane decision and evidence or reason are required.')
 return {id:key(roof.id,plane,sequence),jobId:roof.jobId,roofId:roof.id,plane,sequence,decision,evidence:evidence.trim(),at}
}
export function verifyPlaneDecision(roof:RoofMeasurementRevision,row:PlaneDecision,prior?:PlaneDecision){
 if(canonical(row)!==canonical(planeDecision(roof,row.plane,row.sequence,row.decision,row.evidence,row.at))||
    (row.sequence>1&&prior?.id!==key(roof.id,row.plane,row.sequence-1)))throw Error('Invalid roof plane review history.')
}
function signature(roof:RoofMeasurementRevision,index:number){
 const all=planes(roof),plane=all[index]!
 const edges=(v:typeof plane.vertices)=>v.map((a,i)=>{
  const b=v[(i+1)%v.length]!
  return [a.x+','+a.y,b.x+','+b.y].sort().join('|')
 })
 const shared=new Set(edges(plane.vertices))
 const neighbours=all.filter((p,i)=>i!==index&&edges(p.vertices).some(e=>shared.has(e))).map(canonical).sort()
 return canonical([plane,neighbours])
}
export function planeReviewStatus(roof:RoofMeasurementRevision,plane:number,history:readonly RoofMeasurementRevision[],decisions:readonly PlaneDecision[]){
 const current=decisions.filter(r=>r.roofId===roof.id&&r.plane===plane).sort((a,b)=>b.sequence-a.sequence)
 const direct=current[0]
 if(direct)return {status:direct.decision,record:direct,sequence:direct.sequence,revision:roof.revision}
 if(!planes(roof)[plane])return {status:'unreviewed' as const,sequence:0}
 const source=(r:RoofMeasurementRevision)=>canonical([r.source,r.imageEvidenceId,r.proposalJson,r.aiOutline])
 const binding=source(roof)
 const target=signature(roof,plane),older=history.filter(r=>r.jobId===roof.jobId&&r.revision<roof.revision).sort((a,b)=>b.revision-a.revision)
 let previous=roof.revision
 for(const r of older){
  if(r.revision!==previous-1||source(r)!==binding)break
  const matching=planes(r).map((_,i)=>i).filter(i=>signature(r,i)===target)
  if(matching.length!==1)break
  previous=r.revision
  const record=decisions.filter(d=>d.roofId===r.id&&d.plane===matching[0]).sort((a,b)=>b.sequence-a.sequence)[0]
  if(record)return {status:record.decision,record,sequence:0,revision:r.revision}
 }
 return {status:older.some(r=>decisions.some(d=>d.roofId===r.id))?'needs review' as const:'unreviewed' as const,sequence:0}
}
