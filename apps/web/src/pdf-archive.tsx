import {useEffect,useState} from 'react'
import {wrapPdfLine} from '../../../packages/jobs/pdf-wrap.ts'
import type {CommercialState,QuoteSnapshot} from '../../../packages/jobs/commercial.ts'
import {verifyInvoiceBackground,invoiceTemplateSha256} from '../../../packages/jobs/commercial-document.ts'
import {archiveId,makeArchive,verifyArchive} from '../../../packages/jobs/document-archive.ts'
import type {ArchiveKind,ArchivedPdf} from '../../../packages/jobs/document-archive.ts'
import {readInvoiceTemplate,readPdf,storePdf} from './job-store'

const money=(c:number)=>'$'+(c/100).toFixed(2)
async function render(state:CommercialState,q:QuoteSnapshot,kind:ArchiveKind){
 const {PDFDocument}=await import('pdf-lib')
 const invoice=kind==='invoice',template=invoice?await readInvoiceTemplate():null
 const background=template?await createImageBitmap(await verifyInvoiceBackground(template.blob)):null
 const pdf=await PDFDocument.create()
 const canvas=document.createElement('canvas')
 canvas.width=1240;canvas.height=1754
 const ctx=canvas.getContext('2d')!
 const lines=[q.business.businessName,q.business.abn,q.business.address,q.business.email,q.business.phone,
  'Job '+state.id,'Quote '+(q.number??q.id)+' · r'+q.revision+' · '+q.createdAt,
  q.customerName,q.address,q.scope,...q.estimate.lines.map(l=>l.description+' · '+(l.unit==='m'?(l.quantityMm!/1000).toFixed(3):l.quantity)+' '+l.unit+' × '+money(l.unitRateCents)+' = '+money(l.amountCents)),
  'Subtotal '+money(q.estimate.subtotalCents)+'   GST '+money(q.estimate.taxCents)+'   Total AUD '+money(q.estimate.totalCents),
  ...(invoice?['Recorded '+state.issued!.recordedAt,'Due '+(state.issued!.dueDate??'date unset'),'Acceptance '+state.acceptance!.reference,q.business.paymentDetails,q.business.invoiceTerms]:[]),
  ...q.estimate.warnings]
 // Rasterise the type with the page so archived copies never depend on a later font or template.
 await document.fonts.ready
 ctx.font='26px sans-serif'
 const wrapped=lines.filter(Boolean).flatMap(v=>v.split('\n')).flatMap(line=>wrapPdfLine(line,1000,value=>ctx.measureText(value).width))
 const perPage=background?25:36
 try{
  for(let start=0;start<wrapped.length;start+=perPage){
   ctx.fillStyle='white';ctx.fillRect(0,0,1240,1754)
   if(background)ctx.drawImage(background,0,0,1240,1754)
   const top=background?540:110
   ctx.fillStyle='#152e40';ctx.font='bold 30px sans-serif'
   ctx.fillText(invoice?'EXTERNAL INVOICE RECORD · '+state.issued!.number:q.issueDate?'EXTERNAL QUOTE RECORD · '+q.issueDate:'QUOTE DRAFT · INTERNAL COPY',110,top,1000)
   ctx.font='26px sans-serif'
   ctx.fillText('Not a tax invoice · Review only · Page '+(1+start/perPage),110,top+42)
   wrapped.slice(start,start+perPage).forEach((line,i)=>ctx.fillText(line,110,top+105+i*36))
   const image=await pdf.embedJpg(canvas.toDataURL('image/jpeg',0.94))
   pdf.addPage([595,842]).drawImage(image,{x:0,y:0,width:595,height:842})
  }
 }finally{background?.close()}
 return makeArchive(state,kind,q.id,await pdf.saveAsBase64(),background?invoiceTemplateSha256:null,new Date().toISOString())
}
export function PdfArchive({state,quote,kind}:{state:CommercialState;quote:QuoteSnapshot;kind:ArchiveKind}){
 const [row,setRow]=useState<ArchivedPdf|null>(),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const id=archiveId(kind,quote.id)
 useEffect(()=>{let active=true;readPdf(id).then(v=>{if(active)setRow(v??null)},()=>setError('Archive unavailable.'));return()=>{active=false}},[id])
 async function act(){
  setBusy(true);setError('')
  try{
   if(!row){
    // The button can be stale if another tab archived the same revision.
    const existing=await readPdf(id)
    if(existing){await verifyArchive(state,existing);setRow(existing);return}
    const next=await render(state,quote,kind)
    setRow(await storePdf(state,next))
   }else{
    await verifyArchive(state,row)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(row.base64),c=>c.charCodeAt(0))],{type:'application/pdf'}))
    link.download=kind+'-'+quote.id+'.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   }
  }catch(e){setError(e instanceof Error?e.message:'PDF unavailable.')}finally{setBusy(false)}
 }
 return <section><p>Device archive · encrypted backup included · internal copy only.</p>
 {kind==='invoice'&&<p>{row?row.artwork?'Verified invoice background':'Plain record copy without artwork':'Uses installed verified artwork if available. Otherwise saves a plain record copy.'}</p>}
 <button type="button" disabled={busy||row===undefined} onClick={()=>void act()}>{row?'Retrieve archived':'Archive'} {kind} PDF</button>
 {row&&<p>Archived {row.createdAt} · SHA-256 {row.sha256.slice(0,16)}…</p>}{error&&<p role="alert">{error}</p>}</section>
}
