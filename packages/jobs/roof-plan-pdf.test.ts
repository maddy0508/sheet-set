import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib'
import {renderDraftRoofPlan,roofPlanScale} from './roof-plan-pdf.ts'
import {measureRoof} from './roof-model.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
const plane={vertices:[{x:0,y:0},{x:10000,y:0},{x:5000,y:5000},{x:0,y:5000}],pitchCentidegrees:4500}
const totals=measureRoof([plane])
const row:RoofMeasurementRevision={id:'revision-fixture',jobId:'job-fixture',revision:2,createdAt:'2026-12-20T00:00:00Z',source:'manual-field',frame:'local-mm',status:'draft',vertices:plane.vertices,pitchCentidegrees:plane.pitchCentidegrees,measurement:totals.measurements[0]!,planes:[plane],roofTotals:totals}
test('draft plan scale is uniform and calibrated in physical A4 points',()=>{
 const scale=roofPlanScale(10000,5000)
 const ptPerMm=72/25.4
 assert.equal(scale.denominator,100)
 assert.equal(scale.pointsPerMm,ptPerMm/100)
 assert.ok(scale.barMm>0&&scale.barMm*scale.pointsPerMm<=120)
})
test('A4 PDF carries saved geometry, source and draft status, not release authority',async()=>{
 const bytes=await renderDraftRoofPlan(row)
 const pdf=await PDFDocument.load(bytes)
 const text=pdf.getPages().flatMap(page=>{
  assert.ok(Math.abs(page.getWidth()-210/25.4*72)<.01)
  assert.ok(Math.abs(page.getHeight()-297/25.4*72)<.01)
  const contents=page.node.Contents() as PDFArray
  return contents.asArray().flatMap(ref=>{
   const stream=pdf.context.lookup(ref,PDFRawStream)
   return Array.from(new TextDecoder().decode(decodePDFRawStream(stream).decode()).matchAll(/<([0-9A-F]+)> Tj/gi),m=>Buffer.from(m[1]!,'hex').toString('latin1'))
  })
 }).join('\n')
 for(const value of ['DRAFT ROOF PLAN - NOT FOR MANUFACTURE','Revision 2','revision-fixture','manual-field','37.50 m2','Scale 1:100','10000 mm','(5000, 5000)'])assert.ok(text.includes(value),value)
 assert.ok(!text.includes('RELEASED'))
})
