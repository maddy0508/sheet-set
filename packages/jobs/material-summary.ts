import {deriveRoofTakeoff} from './roof-takeoff.ts'
import {canonical} from './capture-history.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'

export function materialSummary(roof:RoofMeasurementRevision,draft:TakeoffRevision){
 if(roof.id!==draft.measurementId||roof.jobId!==draft.jobId||roof.revision!==draft.measurementRevision)
  throw Error('Measurement and takeoff revisions do not match.')
 const {result,settings}=draft
 const planes=roof.planes??[roof]
 if(draft.algorithm!=='convex-strip-v1'||canonical(deriveRoofTakeoff(planes,settings))!==canonical(result))
  throw Error('Stock layout does not reproduce from the saved geometry, pitch and rules.')
 const lines=[
  'SHEET SET | DRAFT MATERIAL SUMMARY',
  'Review only. Not approved for ordering, cutting or manufacture.',
  'Job '+draft.jobId,
  'Measurement '+roof.revision+' · '+roof.id+' · '+roof.createdAt,
  'Source '+roof.source+' · '+roof.frame+(roof.imageEvidenceId?' · evidence '+roof.imageEvidenceId:''),
  'Takeoff '+draft.revision+' · '+draft.id+' · '+draft.createdAt,
  'Algorithm '+draft.algorithm+' · Stock blank lengths rounded up to whole mm',
  'Rule revision '+draft.algorithm+' (calculation only) · Input snapshot: takeoff '+draft.id,
  'Manufacturer rule revision: not recorded or verified.',
  'Material profile revision: not recorded in this takeoff; confirm profile separately.',
  'Manufacturer and capping rules unverified. Classified ridges and hips only. Final cuts unavailable.',
  'Cover '+settings.coverWidthMm+' mm · Blank allowance '+settings.blankAllowanceMm+' mm',
  'Capping allowance '+settings.cappingAllowanceBasisPoints/100+'%',
  '',
  'Whole job · '+result.sheetCount+' sheets · '+result.totalSheetLengthMm+' mm stock',
  'Ridge and hip capping estimate '+result.cappingEstimateMm+' mm',
  'Finished cut lengths: unknown · Waste: unknown · Fixings: unknown',
  'Other capping and penetration quantities: unknown',
  'Classified ridge and hip estimate is not total capping; total capping unknown.',
  'Classified edge lengths below are geometry, not material quantities.',
  ...Object.entries(result.edgeTotalsMm).map(([kind,length])=>kind+' · '+length+' mm'),
  'Confirm unknown and transition edges, supports, profile limits, laps and installation rules separately.'
 ]
 for(const {planeIndex,sheets} of result.planes){
  const plane=planes[planeIndex]
  if(!plane||plane.pitchCentidegrees===null)throw Error('Missing source plane or pitch.')
  lines.push('','Plane '+(planeIndex+1)+' · '+sheets.length+' sheets · '+sheets.reduce((sum,s)=>sum+s.lengthMm,0)+' mm stock',
   'Pitch '+plane.pitchCentidegrees/100+'° · Local plan vertices (mm) '+plane.vertices.map(p=>'('+p.x+', '+p.y+')').join(' '),
   ...sheets.map(s=>'Blank '+s.number+' · '+s.lengthMm+' mm'))
 }
 return lines.join('\n')+'\n'
}
