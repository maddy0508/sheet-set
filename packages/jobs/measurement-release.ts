import {verifyFieldCheck} from './geometry-review.ts'
import type {FieldCheck} from './geometry-review.ts'
import {canonical} from './capture-history.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {measureRoof} from './roof-model.ts'
import {buildRoof3d} from './roof-3d.ts'

export type Review={operator:string;evidence:string;check:string;confirmed:boolean;reviewed:boolean;uncertaintyMm:number;toleranceMm:number;fieldChecks?:FieldCheck[]}
export function blockers(roof:RoofMeasurementRevision,review:Review){
 const issues:string[]=[]
 if(roof.source!=='manual-field'||roof.aiOutline||roof.proposalJson||roof.imageEvidenceId||roof.proposalSource)
  issues.push('Proposals and imagery require a separate manual field measurement.')
 if(!roof.planes?.length||roof.frame!=='local-mm')issues.push('Save planes in local millimetres.')
 else{
  roof.planes.forEach((p,i)=>{
   const label='Plane '+(i+1)+' needs '
   if(p.pitchCentidegrees==null)issues.push(label+'pitch.')
   if(p.fallAzimuthCentidegrees==null)issues.push(label+'fall direction.')
   if(p.anchorHeightMm==null)issues.push(label+'anchor elevation.')
  })
  try{
   const totals=measureRoof(roof.planes)
   buildRoof3d(roof.planes,totals)
   if(canonical(totals)!==canonical(roof.roofTotals))issues.push('Saved totals disagree with geometry.')
  }catch(e){issues.push(e instanceof Error?e.message:'Invalid geometry.')}
 }
 for(const check of review.fieldChecks??[]){
  try{
   verifyFieldCheck(roof,check)
   if(check.exceeds)issues.push(`Plane ${check.plane+1} edge ${check.edge+1}: field ${check.fieldMm} mm vs plan ${check.planMm} mm exceeds ${check.toleranceMm} mm tolerance. Recheck this edge under the roof plan before release.`)
  }catch{issues.push('Invalid saved field check. Review the comparison against this measurement revision.')}
 }
 if(new Set((review.fieldChecks??[]).map(r=>r.id)).size!==(review.fieldChecks??[]).length)issues.push('Duplicate saved field check.')
 if(!review.operator.trim()||!review.evidence.trim())issues.push('Enter the reviewing operator and field evidence.')
 if(![review.uncertaintyMm,review.toleranceMm].every(v=>Number.isSafeInteger(v)&&v>=0))issues.push('Enter uncertainty and tolerance in whole mm.')
 else if(review.uncertaintyMm>review.toleranceMm)issues.push('Field uncertainty exceeds the job tolerance.')
 if(review.check.trim()&&review.confirmed!==true)issues.push('Confirm the additional job check.')
 if(review.reviewed!==true)issues.push('Review all planes against field evidence.')
 return issues
}
export function releaseMeasurement(roof:RoofMeasurementRevision,review:Review,revision:number,at:string){
 const issues=blockers(roof,review)
 if(issues.length)throw Error(issues.join(' '))
 return structuredClone({id:'release:'+roof.jobId+':'+revision,jobId:roof.jobId,revision,at,review,roof,
  status:'released',purpose:'measurement only',rules:'local-mm-3d-v1',model:buildRoof3d(roof.planes!,measureRoof(roof.planes!))})
}
export type Release=ReturnType<typeof releaseMeasurement>
export function changes(before:RoofMeasurementRevision,after:RoofMeasurementRevision){
 const result:string[]=[]
 const a=before.planes??[],b=after.planes??[]
 if(before.source!==after.source)result.push('Source '+before.source+' → '+after.source)
 for(let i=0;i<Math.max(a.length,b.length);i++){
  const left=a[i],right=b[i],label='Plane '+(i+1)+' '
  if(!left||!right){result.push(label+(left?'removed':'added'));continue}
  for(const key of ['vertices','pitchCentidegrees','fallAzimuthCentidegrees','anchorHeightMm'] as const){
   if(JSON.stringify(left[key])!==JSON.stringify(right[key]))result.push(label+key+' '+JSON.stringify(left[key])+' → '+JSON.stringify(right[key]))
  }
 }
 return result
}
