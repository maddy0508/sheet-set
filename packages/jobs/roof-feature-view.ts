import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {verifyRoofFeaturesRevision,type RoofFeaturesRevision} from './roof-features.ts'
import type {RoofAnnotationView} from './roof-annotation-render.ts'

// The existing device-local feature revisions are the only persisted authority.
export function roofFeatureView(roof:RoofMeasurementRevision,history:readonly RoofFeaturesRevision[]):RoofAnnotationView{
 const row=history.filter(item=>item.jobId===roof.jobId&&item.roofId===roof.id)
  .reduce<RoofFeaturesRevision|undefined>((latest,item)=>!latest||item.revision>latest.revision?item:latest,undefined)
 if(row)verifyRoofFeaturesRevision(roof,row,row.removal?history.find(item=>item.jobId===roof.jobId&&item.revision===row.revision-1):undefined)
 const source={id:roof.id,jobId:roof.jobId,revision:roof.revision}
 return {roof:source,marks:(row?.features??[]).map(feature=>{
  const kind=feature.kind
  const points=kind==='skylight'?[{x:feature.xMm,y:feature.yMm}]:feature.edge.split('|').map(pair=>{
   const [x,y]=pair.split(',').map(Number)
   return {x:x!,y:y!}
  })
  return {source,kind,state:'current',points,label:kind==='skylight'?'Feature r'+row!.revision+' · Skylight marker, plane '+feature.plane:'Feature r'+row!.revision+' · Reviewed valley edge'}
 })}
}
