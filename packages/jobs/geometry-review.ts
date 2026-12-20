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
