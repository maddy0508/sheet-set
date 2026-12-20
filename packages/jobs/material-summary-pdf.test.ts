import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib'
import {renderMaterialSummaryPdf} from './material-summary-pdf.ts'
import {deriveRoofTakeoff} from './roof-takeoff.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import {measureRoof} from './roof-model.ts'

const createdAt='2026-12-20T00:00:00Z'
const vertices=[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}]
const planes=[{vertices,pitchCentidegrees:4500,fallAzimuthCentidegrees:18000,anchorHeightMm:0}]
const roofTotals=measureRoof(planes)
const roof:RoofMeasurementRevision={id:'roof-r1',jobId:'fixture-job',revision:1,source:'manual-field',createdAt,status:'draft',frame:'local-mm',planes,vertices,pitchCentidegrees:4500,measurement:roofTotals.measurements[0]!,roofTotals}
const settings={coverWidthMm:100,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
const saved:TakeoffRevision={id:'takeoff-r1',jobId:roof.jobId,measurementId:roof.id,measurementRevision:1,revision:1,createdAt,status:'draft',algorithm:'convex-strip-v1',settings,result:deriveRoofTakeoff(planes,settings)}

test('long stock schedule keeps first and last blank and draft marking on every A4 page',async()=>{
 const bytes=await renderMaterialSummaryPdf(roof,saved)
 const pdf=await PDFDocument.load(bytes)
 assert.ok(pdf.getPages().length>1)
 const pages=pdf.getPages().map(page=>{
  assert.ok(Math.abs(page.getWidth()-210/25.4*72)<.05)
  return (page.node.Contents() as PDFArray).asArray().flatMap(ref=>Array.from(new TextDecoder().decode(decodePDFRawStream(pdf.context.lookup(ref,PDFRawStream)).decode()).matchAll(/<([0-9A-F]+)> Tj/gi),m=>Buffer.from(m[1]!,'hex').toString('latin1'))).join('\n')
 })
 for(const page of pages){assert.match(page,/NOT FOR MANUFACTURE/);assert.match(page,/Takeoff r1 \/ measurement r1/)}
 assert.match(pages.join('\n'),/Blank 1 · 7122 mm/)
 assert.match(pages.at(-1)!,/Blank 100 · 7122 mm/)
})
test('rejects a mismatched source or altered saved stock totals',async()=>{
 await assert.rejects(renderMaterialSummaryPdf({...roof,revision:2},saved),/do not match/)
 await assert.rejects(renderMaterialSummaryPdf(roof,{...saved,result:{...saved.result,totalSheetLengthMm:1}}),/does not reproduce/)
})

test('saved material summary names rule version and original settings; unknown is not zero',async()=>{
 const bytes=await renderMaterialSummaryPdf(roof,saved)
 const pdf=await PDFDocument.load(bytes)
 const text=pdf.getPages().flatMap(p=>(p.node.Contents() as PDFArray).asArray().flatMap(ref=>Array.from(new TextDecoder().decode(decodePDFRawStream(pdf.context.lookup(ref,PDFRawStream)).decode()).matchAll(/<([0-9A-F]+)> Tj/gi),m=>Buffer.from(m[1]!,'hex').toString('latin1')))).join(' ')
 for(const v of ['Measurement 1 · roof-r1','Takeoff 1 · takeoff-r1','Rule revision convex-strip-v1','Input snapshot: takeoff takeoff-r1','Material profile revision: not recorded','Cover 100 mm','Blank allowance 50 mm','Finished cut lengths: unknown','Waste: unknown','Fixings: unknown','Other capping and penetration quantities: unknown','712200 mm stock'])assert.ok(text.includes(v),v)
 const corrected={...roof,id:'roof-r2',revision:2}
 await assert.rejects(renderMaterialSummaryPdf(corrected,saved),/do not match/)
 await assert.rejects(renderMaterialSummaryPdf(roof,{...saved,settings:{...settings,coverWidthMm:200}}),/does not reproduce/)
 await assert.rejects(renderMaterialSummaryPdf(roof,{...saved,algorithm:'unverified-rule'} as TakeoffRevision),/does not reproduce/)
 await assert.rejects(renderMaterialSummaryPdf({...roof,jobId:'another-fixture'},saved),/do not match/)
 // Explicit historical selection is valid and deterministic; latest mismatch is not.
 assert.deepEqual(await renderMaterialSummaryPdf(roof,saved),bytes)
 assert.equal(deriveRoofTakeoff([{...planes[0]!,pitchCentidegrees:null}],settings),null)
})
