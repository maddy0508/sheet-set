import type {RoofMeasurementRevision} from '../../packages/jobs/roof-geometry.ts'
import {measureRoof} from '../../packages/jobs/roof-model.ts'
import type {RoofAnnotationView} from '../../packages/jobs/roof-annotation-render.ts'
const vertices=[{x:0,y:0},{x:10000,y:0},{x:10000,y:3000},{x:3000,y:3000}]
const plane={vertices,pitchCentidegrees:4500}
const row=(revision:number):RoofMeasurementRevision=>{
 const planes=[plane,{vertices:[{x:0,y:0},{x:3000,y:3000},{x:revision===1?3000:2800,y:5000},{x:0,y:5000}],pitchCentidegrees:4500}]
 const totals=measureRoof(planes)
 return {id:'fixture-roof-'+revision,jobId:'fixture-job',revision,createdAt:'2026-12-20T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',vertices:plane.vertices,pitchCentidegrees:plane.pitchCentidegrees,measurement:totals.measurements[0]!,planes,roofTotals:totals}
}
export const r1=row(1),r2=row(2)
const original=[{x:7000,y:1000},{x:8200,y:1000},{x:8200,y:2000},{x:7000,y:2000}]
const corrected=[{x:7000,y:1000},{x:8000,y:1000},{x:8000,y:2000},{x:7000,y:2000}]
const valley=[{x:0,y:0},{x:3000,y:3000}]
// These are presentation fixtures, not records or a proposed annotation history schema.
export const v1:RoofAnnotationView={roof:r1,marks:[
 {source:r1,kind:'skylight',label:'Original skylight 1200 mm',state:'current',points:original},
 {source:r1,kind:'valley',label:'Valley before adjacency change',state:'current',points:valley}
]}
export const v2:RoofAnnotationView={roof:r2,marks:[
 {source:r2,kind:'skylight',label:'Corrected skylight 1000 mm',state:'current',points:corrected},
 {source:r1,kind:'skylight',label:'Original skylight 1200 mm',state:'historical',points:original},
 {source:r1,kind:'valley',label:'Valley requires fresh review',state:'review-required',points:valley},
 {source:r2,kind:'skylight',label:'Rejected reflection',state:'rejected',points:corrected},
 {source:r2,kind:'skylight',label:'Unresolved mark',state:'unresolved',points:[]}
]}
