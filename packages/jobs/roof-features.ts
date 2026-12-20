import {canonical} from './capture-history.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'

type Feature = {id:string;source:string}
export type RoofFeature =
 | Feature & {kind:'skylight';plane:number;xMm:number;yMm:number;widthMm:number;lengthMm:number}
 | Feature & {kind:'valley';edge:string}
export type RoofFeaturesRevision = {id:string;jobId:string;roofId:string;revision:number;at:string;features:RoofFeature[];removal?:{featureId:string;reason:string}}

const planes=(roof:RoofMeasurementRevision)=>roof.planes??[{vertices:roof.vertices,pitchCentidegrees:roof.pitchCentidegrees}]
export function roofValleyCandidates(roof:RoofMeasurementRevision){
 return measureRoof(planes(roof)).edges.filter(edge=>edge.planes.length===2).map(edge=>({
  key:[edge.a,edge.b].map(p=>p.x+','+p.y).sort().join('|'),
  label:'Planes '+edge.planes.map(i=>i+1).join(' and ')+' · '+edge.a.x+','+edge.a.y+' to '+edge.b.x+','+edge.b.y+' · '+edge.lengthMm+' mm projected',
 }))
}

function inside(x:number,y:number,vertices:ReturnType<typeof planes>[number]['vertices']){
 let result=false
 for(let i=0;i<vertices.length;i++){
  const a=vertices[i]!,b=vertices[(i+1)%vertices.length]!
  if((b.x-a.x)*(y-a.y)===(b.y-a.y)*(x-a.x)&&x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)&&y>=Math.min(a.y,b.y)&&y<=Math.max(a.y,b.y))return false
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)result=!result
 }
 return result
}

export function roofFeaturesRevision(roof:RoofMeasurementRevision,revision:number,at:string,features:readonly RoofFeature[]):RoofFeaturesRevision{
 if(!Number.isSafeInteger(revision)||revision<1||typeof at!=='string'||!Number.isFinite(Date.parse(at))||!Array.isArray(features)||features.length>25)throw Error('Invalid roof feature revision.')
 const ids=new Set<string>(),edges=new Set<string>(),allPlanes=planes(roof)
 const candidates=features.some(f=>f?.kind==='valley')?roofValleyCandidates(roof):[]
 return {id:'roof-features:'+roof.jobId+':'+revision,jobId:roof.jobId,roofId:roof.id,revision,at,features:features.map(f=>{
  if(!f||typeof f.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(f.id)||ids.has(f.id))throw Error('Invalid or duplicate roof feature identifier.')
  ids.add(f.id)
  if(typeof f.source!=='string'||!f.source.trim()||f.source.length>240)throw Error('Enter a source for each roof feature.')
  const base={id:f.id,source:f.source.trim()}
  if(f.kind==='valley'){
   if(!candidates.some(c=>c.key===f.edge)||edges.has(f.edge))throw Error('Choose a current shared edge for each valley; do not reuse the same edge.')
   edges.add(f.edge)
   return {...base,kind:f.kind,edge:f.edge}
  }
  if(f.kind==='skylight'){
   const {plane,xMm,yMm,widthMm,lengthMm}=f
   const vertices=Number.isSafeInteger(plane)&&allPlanes[plane-1]?.vertices
   if(!vertices||![xMm,yMm].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000)||!inside(xMm,yMm,vertices))throw Error('Place the skylight marker inside its selected plane.')
   if(![widthMm,lengthMm].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1000000))throw Error('Enter positive whole millimetres for skylight dimensions.')
   return {...base,kind:f.kind,plane,xMm,yMm,widthMm,lengthMm}
  }
  throw Error('Unsupported roof feature.')
 })}
}

export function removeRoofFeature(roof:RoofMeasurementRevision,previous:RoofFeaturesRevision,at:string,featureId:string,reason:string):RoofFeaturesRevision{
 if(!previous||previous.jobId!==roof.jobId||previous.roofId!==roof.id)throw Error('A previous annotation revision for this roof is required.')
 if(typeof reason!=='string'||!reason.trim()||reason.trim().length>240)throw Error('Enter a removal reason of 1 to 240 characters.')
 if(!previous.features.some(feature=>feature.id===featureId))throw Error('Choose a current annotation to remove.')
 return {...roofFeaturesRevision(roof,previous.revision+1,at,previous.features.filter(feature=>feature.id!==featureId)),removal:{featureId,reason:reason.trim()}}
}

export function verifyRoofFeaturesRevision(roof:RoofMeasurementRevision,row:RoofFeaturesRevision,previous?:RoofFeaturesRevision){
 if(row.removal!==undefined&&!previous)throw Error('A previous annotation revision is required for this removal.')
 const expected=row.removal===undefined?roofFeaturesRevision(roof,row.revision,row.at,row.features):
  removeRoofFeature(roof,previous!,row.at,row.removal.featureId,row.removal.reason)
 if(canonical(row)!==canonical(expected))throw Error('Invalid roof feature revision.')
}
