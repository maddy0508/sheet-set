import {canonical} from './capture-history.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'

export const measuredRunKinds={ridge:'Ridge capping',hip:'Hip capping',flashing:'Flashing'} as const
export type MeasuredRunKind=keyof typeof measuredRunKinds
export type MeasuredRun={kind:MeasuredRunKind;lengthMm:number|null;allowanceBasisPoints:number|null;source:string}
export type MeasuredRunsRevision={id:string;jobId:string;roofId:string;revision:number;at:string;runs:MeasuredRun[]}

function validate(value:unknown):MeasuredRun{
 if(!value||typeof value!=='object')throw Error('Invalid measured run.')
 const {kind,lengthMm,allowanceBasisPoints,source}=value as MeasuredRun
 if(typeof kind!=='string'||!Object.hasOwn(measuredRunKinds,kind))throw Error('Choose a measured run type.')
 if(lengthMm!==null&&(!Number.isSafeInteger(lengthMm)||lengthMm<1||lengthMm>1000000))throw Error('Measured length must be 1–1,000,000 whole millimetres, or blank if unknown.')
 if(allowanceBasisPoints!==null&&(!Number.isSafeInteger(allowanceBasisPoints)||allowanceBasisPoints<0||allowanceBasisPoints>10000))throw Error('Allowance must be 0–100 percent, or blank if unknown.')
 if(typeof source!=='string'||source.length>240||lengthMm!==null&&!source.trim())throw Error('Enter a source reference for every measured length.')
 return {kind,lengthMm,allowanceBasisPoints,source:source.trim()}
}

export function measuredRunQuantity(input:MeasuredRun){
 const {lengthMm,allowanceBasisPoints}=validate(input)
 return lengthMm===null||allowanceBasisPoints===null?null:Math.round(lengthMm*(10000+allowanceBasisPoints)/10000)
}

export function measuredRunsRevision(roof:RoofMeasurementRevision,revision:number,at:string,inputs:readonly MeasuredRun[]):MeasuredRunsRevision{
 if(!Number.isSafeInteger(revision)||revision<1||typeof at!=='string'||!Number.isFinite(Date.parse(at))||!Array.isArray(inputs)||inputs.length>25)throw Error('Invalid measured runs revision.')
 return {id:'measured-runs:'+roof.jobId+':'+revision,jobId:roof.jobId,roofId:roof.id,revision,at,runs:inputs.map(validate)}
}

export function verifyMeasuredRunsRevision(roof:RoofMeasurementRevision,row:MeasuredRunsRevision){
 if(canonical(row)!==canonical(measuredRunsRevision(roof,row.revision,row.at,row.runs)))throw Error('Invalid measured runs revision.')
}
