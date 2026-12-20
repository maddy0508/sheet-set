import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {measurePlane} from './roof-geometry.ts'
import {canonical} from './capture-history.ts'

export type FieldCheckInput={plane:number;edge:number;fieldMm:number;toleranceMm:number;evidence:string}
export function fieldCheck(roof:RoofMeasurementRevision,input:FieldCheckInput){
 const {plane,edge,fieldMm,toleranceMm}=input
 const planes=roof.planes??[{vertices:roof.vertices,pitchCentidegrees:roof.pitchCentidegrees}]
 if(!Number.isSafeInteger(plane)||!Number.isSafeInteger(edge)||plane<0||edge<0||!planes[plane]?.vertices[edge])throw Error('Select a saved plane edge.')
 const p=planes[plane]!,planMm=measurePlane(p.vertices,p.pitchCentidegrees).edgeLengthsMm[edge]!
 const evidence=input.evidence.trim()
 if(!evidence||evidence.length>200)throw Error('Enter a field evidence reference (up to 200 characters).')
 return {id:'field-check:'+roof.id+':'+plane+':'+edge,roofId:roof.id,jobId:roof.jobId,plane,edge,planMm,fieldMm,toleranceMm,evidence,...comparePlanLength(planMm,fieldMm,toleranceMm)}
}
export type FieldCheck=ReturnType<typeof fieldCheck>
export const checkOrder=(a:FieldCheck,b:FieldCheck)=>a.plane-b.plane||a.edge-b.edge
export function verifyFieldCheck(roof:RoofMeasurementRevision,row:FieldCheck){
 if(canonical(row)!==canonical(fieldCheck(roof,row)))throw Error('Invalid field check or measurement link.')
}
export function comparePlanLength(planMm:number,fieldMm:number,toleranceMm:number){
 if(![planMm,fieldMm,toleranceMm].every(Number.isSafeInteger)||planMm<=0||fieldMm<=0||toleranceMm<0){
  throw Error('Use positive whole millimetres and a non-negative tolerance.')
 }
 const differenceMm=fieldMm-planMm
 return {differenceMm,exceeds:Math.abs(differenceMm)>toleranceMm}
}


const edgeIds=(roof:RoofMeasurementRevision)=>{
 const frame=JSON.stringify([roof.frame,roof.source,roof.imageEvidenceId])
 const planes=roof.planes??[{vertices:roof.vertices}]
 return planes.flatMap((p,plane)=>{
  const edges=p.vertices.map((point,i)=>[point,p.vertices[(i+1)%p.vertices.length]].map(v=>v!.x+','+v!.y).sort().join(':'))
  const boundary=edges.slice().sort().join('|')
  return edges.map((segment,edge)=>({plane,edge,key:JSON.stringify([frame,boundary,segment])}))
 })
}
export function fieldReview(roof:RoofMeasurementRevision,roofs:RoofMeasurementRevision[],checks:FieldCheck[]){
 const current=checks.filter(r=>r.roofId===roof.id&&r.jobId===roof.jobId).sort(checkOrder)
 const review={checks:current,priorIssues:[] as string[],priorWarnings:[] as string[]}
 const prior=roofs.filter(r=>r.jobId===roof.jobId&&r.revision<roof.revision&&checks.some(c=>c.roofId===r.id&&c.jobId===r.jobId)).sort((a,b)=>b.revision-a.revision)
 if(!prior.length)return review
 const targets=edgeIds(roof),seen=new Set<string>()
 for(const source of [roof,...prior]){
  const edges=source===roof?targets:edgeIds(source)
  for(const check of checks.filter(r=>r.roofId===source.id&&r.jobId===roof.jobId).sort(checkOrder)){
   const from=edges.find(e=>e.plane===check.plane&&e.edge===check.edge)
   if(!from)continue
   const ambiguous=edges.filter(e=>e.key===from.key).length!==1
   if(!ambiguous){
    if(seen.has(from.key))continue
    seen.add(from.key)
   }
   if(source===roof||!check.exceeds)continue
   const found=targets.filter(e=>e.key===from.key)
   const summary=`Measurement r${source.revision}, plane ${check.plane+1} edge ${check.edge+1}: field ${check.fieldMm} mm vs plan ${check.planMm} mm exceeds ${check.toleranceMm} mm tolerance.`
   if(!ambiguous&&found.length===1){
    const target=found[0]!
    review.priorIssues.push(summary+` Save a fresh field check on current plane ${target.plane+1} edge ${target.edge+1} before signing.`)
   }else{
    review.priorWarnings.push(summary+' The earlier edge does not match uniquely in this revision. Verify the affected geometry against field evidence; no check was copied.')
   }
  }
 }
 return review
}
export type FieldReview=ReturnType<typeof fieldReview>
