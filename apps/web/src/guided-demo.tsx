import {useEffect,useRef,useState} from 'react'
import {measureRoof} from '../../../packages/jobs/roof-model.ts'
import type {RoofPlane} from '../../../packages/jobs/roof-model.ts'
import {deriveRoofTakeoff} from '../../../packages/jobs/roof-takeoff.ts'
import {buildEstimate} from '../../../packages/jobs/estimate.ts'
import type {EstimateRevision} from '../../../packages/jobs/estimate.ts'
import {applyCommercial,emptyCommercial} from '../../../packages/jobs/commercial.ts'
import type {CommercialState} from '../../../packages/jobs/commercial.ts'
import {renderDraftDocument} from '../../../packages/jobs/commercial-document.ts'

const id='fictional-practice-job'
const createdAt='2026-12-20T00:00:00.000Z'
const fictionalName='Fictional demo customer'
const fictionalAddress='Example roof · no real address'
const business={businessName:'Fictional Roofing Practice',abn:'',address:'',email:'',phone:'',paymentDetails:'',invoiceTerms:'Practice only. No payment is due.'}
const profile={id:'fictional-profile',revision:1,name:'Practice profile (not a product specification)',coverWidthMm:762,sheetRateCents:1250,cappingRateCents:null}
const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:0}
const scope='Fictional practice only. Do not send, order materials, or use for any real property.'
const stages=['Roof measurement','Materials','Quote draft','Invoice draft'] as const
const formatMoney=(cents:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100)

// Deliberately has no store, workspace, transport, or job-list imports.
// All progress lives in React for this visit and is discarded on exit.
export default function GuidedDemo({onExit}:{onExit:()=>void}){
 const [pitch,setPitch]=useState<30|45>(45),[stage,setStage]=useState(0)
 const [commercial,setCommercial]=useState<CommercialState>(()=>emptyCommercial(id))
 const [preview,setPreview]=useState(false)
 const heading=useRef<HTMLHeadingElement>(null)
 useEffect(()=>{heading.current?.focus()},[stage])
 const plane:RoofPlane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:pitch*100,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
 const roof=measureRoof([plane])
 const result=deriveRoofTakeoff([plane],settings)
 if(!result)throw Error('The fictional roof fixture is invalid.')
 const estimate:EstimateRevision={...buildEstimate({id:'fictional-takeoff',jobId:id,measurementId:'fictional-roof',measurementRevision:1,revision:1,createdAt,settings,result,status:'draft',algorithm:'convex-strip-v1'},profile,[],'none'),id:'fictional-estimate',jobId:id,revision:1,createdAt,status:'draft',manualCharges:[]}
 const context={customerName:fictionalName,address:fictionalAddress,business,estimate,sourceCurrent:true}
 const quote=commercial.quotes[0]
 const invoice=commercial.invoice
 function reset(){setCommercial(emptyCommercial(id));setPitch(45);setPreview(false);setStage(0);heading.current?.focus()}
 function makeQuote(){
  setCommercial(applyCommercial(emptyCommercial(id),{type:'quote',number:'PRACTICE-Q1',estimateId:estimate.id,scope,reviewed:true},{id:'fictional-quote',at:createdAt,context}))
  setPreview(false);setStage(2)
 }
 function makeInvoice(){
  if(!quote)return
  const accepted=applyCommercial(commercial,{type:'accept',quoteId:quote.id,reference:'Fictional acceptance only'},{id:'fictional-acceptance',at:createdAt,context})
  setCommercial(applyCommercial(accepted,{type:'invoice'},{id:'fictional-invoice',at:createdAt,context}))
  setPreview(false);setStage(3)
 }
 const current=stage===3?invoice?.quote:quote
 const doc=preview&&current?renderDraftDocument(current,stage===3?'plain-invoice':'quote').replaceAll('<h1>','<h1>FICTIONAL DEMO · '):null
 return <section className="panel detail" aria-label="Fictional practice workspace">
  <button type="button" className="back" onClick={onExit}>Exit fictional practice</button>
  <h1>Fictional roofing job</h1>
  <p>This example never creates a job or changes your workspace. Nothing is synced, issued or payable. Leaving clears your practice progress.</p>
  <p>Step {stage+1} of {stages.length}</p>
  <h2 tabIndex={-1} ref={heading}>{stages[stage]}</h2>
  {stage===0&&<>
   <p>Start with a fictional 10 m × 5 m single roof plane. Choose a measured example pitch to see how slope changes the surface area.</p>
   <label htmlFor="practice-pitch">Practice roof pitch</label><select id="practice-pitch" value={pitch} onChange={e=>setPitch(e.target.value==='30'?30:45)}><option value={30}>30°</option><option value={45}>45°</option></select>
   <dl><div><dt>Plan area</dt><dd>{(roof.planAreaMm2/1e6).toFixed(2)} m²</dd></div><div><dt>Sloped area</dt><dd>{((roof.surfaceAreaMm2??0)/1e6).toFixed(2)} m²</dd></div></dl>
   <button type="button" onClick={()=>setStage(1)}>Use this practice measurement</button>
  </>}
  {stage===1&&<>
   <p>Sheet Set calculated the stock from the roof you selected. This is draft-only stock, not an order.</p>
   <dl><div><dt>Stock sheets</dt><dd>{result.sheetCount}</dd></div><div><dt>Total sheet stock</dt><dd>{(result.totalSheetLengthMm/1000).toFixed(3)} m</dd></div><div><dt>Fictional estimate</dt><dd>{formatMoney(estimate.totalCents)}</dd></div></dl>
   <div className="actions"><button type="button" onClick={()=>setStage(0)}>Change practice measurement</button><button type="button" onClick={makeQuote}>Create fictional quote draft</button></div>
  </>}
  {stage===2&&quote&&<>
   <p>Practice quote {quote.number} · {quote.customerName} · {formatMoney(quote.estimate.totalCents)}</p>
   <p>On a real job, you need the customer’s acceptance before drafting an invoice. Here you can simulate that step.</p>
   <button type="button" onClick={makeInvoice}>Simulate acceptance and draft invoice</button>
  </>}
  {stage===3&&invoice&&<>
   <p>Fictional invoice draft from quote {invoice.quote.number} · {formatMoney(invoice.quote.estimate.totalCents)}</p>
   <p>Not issued. No payment is due.</p>
   <button type="button" onClick={reset}>Start practice again</button>
  </>}
  {stage>=2&&current&&<div>
   <button type="button" onClick={()=>setPreview(v=>!v)}>{preview?'Hide':'Show'} fictional document</button>
   {doc&&<iframe title="Fictional practice document" srcDoc={doc} sandbox="" style={{width:'100%',height:'min(640px,65vh)',border:0}}/>}
  </div>}
 </section>
}
