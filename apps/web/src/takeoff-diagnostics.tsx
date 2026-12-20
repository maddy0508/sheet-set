import {useMemo} from 'react'
import {takeoffDiagnostics} from '../../../packages/jobs/takeoff-diagnostics.ts'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import type {TakeoffSettings} from '../../../packages/jobs/roof-takeoff.ts'
export function TakeoffDiagnostics({roof,settings}:{roof:RoofMeasurementRevision;settings:TakeoffSettings}){
 const computed=useMemo(()=>{try{return {view:takeoffDiagnostics(roof,settings)}}catch(e){return {error:e instanceof Error?e.message:'Cannot inspect quantities.'}}},[roof,settings.coverWidthMm,settings.blankAllowanceMm,settings.cappingAllowanceBasisPoints])
 if(!computed.view)return <p role="alert">{computed.error}</p>
 const view=computed.view
 return <section aria-label="Quantity verification"><h3>Quantity verification</h3>
 <p>Measurement r{view.measurementRevision} · {view.algorithm} · cover {view.settings.coverWidthMm} mm · blank allowance {view.settings.blankAllowanceMm} mm</p>
 {view.partial&&<><p role="status">Partial draft stock only — not a saved takeoff or estimate. Missing quantities are not zero.</p>
 <ul>{view.rows.map(r=><li key={r.plane}>Plane {r.plane}: {r.sheets} draft blanks · {r.stockMm} mm stock</li>)}</ul><p>Partial stock subtotal: {view.stockSubtotalMm===null?'unknown':view.stockSubtotalMm+' mm'}</p></>}
 <ul>{[...view.blockers.filter(reason=>!reason.startsWith('Whole roof: ')),...view.rules].map((b,i)=><li key={i}>{b}</li>)}</ul>
 <p>Manufacturing export blocked — unresolved product rules. Existing draft summary remains review-only.</p>
 </section>
}
