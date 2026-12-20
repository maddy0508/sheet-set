import {buildEstimate,type EstimateRevision} from './estimate.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'
import {materialSummary} from './material-summary.ts'
import {canonical} from './capture-history.ts'

export function estimateLineProvenance(estimate:EstimateRevision,roofs:readonly RoofMeasurementRevision[],takeoffs:readonly TakeoffRevision[],index:number){
 const matches=takeoffs.filter(t=>t.id===estimate.takeoffId&&t.jobId===estimate.jobId&&t.measurementId===estimate.measurementId)
 if(matches.length!==1)throw Error('Exact source takeoff unavailable.')
 const takeoff=matches[0]!,found=roofs.filter(r=>r.id===estimate.measurementId&&r.jobId===estimate.jobId&&r.revision===takeoff.measurementRevision)
 if(found.length!==1)throw Error('Exact source measurement unavailable.')
 const roof=found[0]!
 materialSummary(roof,takeoff) // Replay exact historical geometry and stock settings; no current rule data.
 const {id,jobId,revision,createdAt,status,manualCharges,...snapshot}=estimate
 if(canonical(buildEstimate(takeoff,snapshot.profile,manualCharges,snapshot.tax))!==canonical(snapshot))throw Error('Estimate does not reproduce from its saved inputs.')
 if(!Number.isSafeInteger(index)||!estimate.lines[index])throw Error('Exact estimate line unavailable.')
 const line=estimate.lines[index]!,manualIndex=estimate.lines.slice(0,index).filter(l=>l.source==='manual').length
 return structuredClone({estimate:{id,revision},line,roof:{id:roof.id,revision:roof.revision,source:roof.source,planes:roof.planes??[{vertices:roof.vertices,pitchCentidegrees:roof.pitchCentidegrees}]},
  takeoff:{id:takeoff.id,revision:takeoff.revision,algorithm:takeoff.algorithm,settings:takeoff.settings},
  rate:line.source==='manual'?{kind:'manual' as const,estimateRevision:revision,charge:manualCharges[manualIndex]!}:{kind:'profile' as const,profile:estimate.profile},
  stock:line.source==='sheet-stock'?takeoff.result.planes.map(p=>({plane:p.planeIndex+1,stockMm:p.sheets.reduce((n,s)=>n+s.lengthMm,0)})):undefined,
  classifiedEdges:line.source==='ridge-hip-capping'?takeoff.result.edges.filter(e=>e.kind==='ridge'||e.kind==='hip'):undefined})
}
