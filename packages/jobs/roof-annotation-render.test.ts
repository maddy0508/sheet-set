import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib'
import {annotationMarksForRoof} from './roof-annotation-render.ts'
import {renderDraftRoofPlan} from './roof-plan-pdf.ts'
import {r1,r2,v1,v2} from '../../tests/fixtures/roof-annotation-render.ts'

async function contents(bytes:Uint8Array){
 const doc=await PDFDocument.load(bytes)
 const streams=doc.getPages().flatMap(page=>(page.node.Contents() as PDFArray).asArray().map(ref=>new TextDecoder().decode(decodePDFRawStream(doc.context.lookup(ref,PDFRawStream)).decode())))
 const text=streams.flatMap(stream=>Array.from(stream.matchAll(/<([0-9A-F]+)> Tj/gi),m=>Buffer.from(m[1]!,'hex').toString('latin1'))).join('\n')
 return {doc,streams,text}
}
test('render marks show distinct states and source revisions; no history or geometry mutated',()=>{
 const before=JSON.stringify([r1,r2,v1,v2])
 const marks=annotationMarksForRoof(r2,v2)
 assert.deepEqual(marks.map(m=>[m.code,m.source.revision,m.plot,m.dash]),[
  ['C',2,true,[]],['H',1,true,[6,3]],['R',1,true,[1,3]],['X',2,false,[]],['U',2,false,[]]
 ])
 assert.equal(annotationMarksForRoof(r2,v2,{geometryChanged:true})[0]!.state,'review-required')
 assert.equal(annotationMarksForRoof(r2,{roof:r2,marks:[{...v1.marks[0]!,state:'current'}]})[0]!.state,'historical')
 assert.equal(annotationMarksForRoof(r1,v1,{historicalRoof:true})[0]!.state,'historical')
 assert.equal(JSON.stringify([r1,r2,v1,v2]),before)
})
test('wrong roof, job, revision, or future source fail closed even with otherwise valid marks',()=>{
 assert.throws(()=>annotationMarksForRoof(r1,v2),/selected saved roof/)
 assert.throws(()=>annotationMarksForRoof({...r1,jobId:'other'},v1),/selected saved roof/)
 assert.throws(()=>annotationMarksForRoof(r1,{roof:r1,marks:[v2.marks[0]!]}),/not valid/)
 assert.throws(()=>annotationMarksForRoof(r1,{roof:r1,marks:[{...v1.marks[0]!,source:{...r1,id:'different'}}]}),/not valid/)
 assert.throws(()=>annotationMarksForRoof(r1,{roof:r1,marks:[{...v1.marks[0]!,points:[{x:NaN,y:0}]}]}),/coordinates/)
})
test('PDF includes only exact selected revision labels; historical export remains byte-identical',async()=>{
 const old=await renderDraftRoofPlan(r1,undefined,v1)
 const newer=await contents(await renderDraftRoofPlan(r2,undefined,v2))
 const historical=await contents(await renderDraftRoofPlan(r1,undefined,v1))
 assert.deepEqual(await renderDraftRoofPlan(r1,undefined,v1),old)
 assert.match(historical.text,/Original skylight 1200 mm/)
 assert.doesNotMatch(historical.text,/Corrected skylight|Rejected reflection|Unresolved mark|fresh review|Source revision 2/)
 for(const label of ['Corrected skylight 1000 mm','Original skylight 1200 mm','Review required','Rejected reflection','Unresolved mark','Not plotted'])assert.ok(newer.text.includes(label),label)
 assert.doesNotMatch((await contents(await renderDraftRoofPlan(r1))).text,/Draft annotations - selected revision/)
 await assert.rejects(renderDraftRoofPlan(r1,undefined,v2),/selected saved roof/)
 await assert.rejects(renderDraftRoofPlan(r1,undefined,{roof:r1,marks:[v2.marks[0]!]}),/not valid/)
})
test('generated A4 PDF scale bar has a 20 mm physical line at 1:100',async()=>{
 const {doc,streams,text}=await contents(await renderDraftRoofPlan(r1,undefined,v1))
 assert.ok(Math.abs(doc.getPage(0).getWidth()-210*72/25.4)<0.01)
 assert.ok(Math.abs(doc.getPage(0).getHeight()-297*72/25.4)<0.01)
 assert.match(text,/Scale 1:100.*Bar must measure 20 mm on paper/)
 const bars=streams[0]!.matchAll(/([\d.]+) 346 m\s+([\d.]+) 346 l/g)
 assert.ok([...bars].some(m=>Math.abs(Number(m[2])-Number(m[1])-20*72/25.4)<0.001))
})

test('actual editor renders labelled read-only SVG and accessible history legend, fails closed on mismatched view',async()=>{
 const {renderAnnotationEditor}=await import('../../tests/fixtures/render-annotation-editor.ts')
 const html=await renderAnnotationEditor(r2,v2)
 assert.match(html,/aria-label="Corrected skylight 1000 mm; Current \(draft\); source revision 2"/)
 assert.match(html,/A2 H r1/)
 assert.match(html,/A3 R r1/)
 assert.match(html,/stroke-dasharray="6 3"/)
 assert.match(html,/stroke-dasharray="1 3"/)
 assert.match(html,/pointer-events="none"/)
 assert.match(html,/Rejected reflection \(not plotted\)/)
 assert.match(html,/Unresolved mark \(not plotted\)/)
 assert.doesNotMatch(html,/aria-label="Rejected reflection/)
 const historic=await renderAnnotationEditor(r1,v1,true)
 assert.match(historic,/Original skylight 1200 mm; Historical; source revision 1/)
 assert.doesNotMatch(historic,/Corrected skylight/)
 const mismatched=await renderAnnotationEditor(r1,v2)
 assert.match(mismatched,/Annotations unavailable for this saved roof revision/)
 assert.doesNotMatch(mismatched,/Corrected skylight/)
})
