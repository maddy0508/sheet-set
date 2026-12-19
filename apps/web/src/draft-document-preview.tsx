import {reportFailure} from './diagnostics'
import {useState,useRef} from 'react'
import type {QuoteSnapshot} from '../../../packages/jobs/commercial.ts'
import {renderDraftDocument,verifyInvoiceBackground} from '../../../packages/jobs/commercial-document.ts'
import {readInvoiceTemplate} from './job-store'
export function DraftDocumentPreview({quote,kind}:{quote:QuoteSnapshot;kind:'quote'|'invoice'}){
 const [html,setHtml]=useState(''),[error,setError]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false)
 const frame=useRef<HTMLIFrameElement>(null),running=useRef(false)
 async function preview(plain=false){
  if(running.current)return
  running.current=true;setBusy(true);setReady(false);setError('');setHtml('')
  try{
   let background:string|undefined
   if(kind==='invoice'&&!plain){
    const source=await readInvoiceTemplate()
    if(!source)throw Error('Install the original invoice background in Settings first.')
    const blob=await verifyInvoiceBackground(source.blob),bytes=new Uint8Array(await blob.arrayBuffer())
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
    background='data:image/webp;base64,'+btoa(binary)
   }
   setHtml(renderDraftDocument(quote,plain?'plain-invoice':kind,background))
  }catch(e){reportFailure('document');setError(e instanceof Error?e.message:'Document preview unavailable.')}finally{setBusy(false);running.current=false}
 }
 function check(){
  const doc=frame.current?.contentDocument
  if(!doc)return
  const blocks=[...doc.querySelectorAll<HTMLElement>('.content')],images=[...doc.querySelectorAll<HTMLImageElement>('img.background')]
  if(!blocks.length||blocks.some(b=>b.scrollHeight>b.clientHeight+1||b.scrollWidth>b.clientWidth+1)||images.some(i=>!i.complete||i.naturalWidth!==1097||i.naturalHeight!==1536)){setError('Document content or background does not fit. Printing is blocked to avoid clipping.');setReady(false);return}
  setReady(true)
 }
 function print(){if(!ready)return;const view=frame.current?.contentWindow;if(view){view.focus();view.print()}}
 return <section><div className="actions"><button type="button" disabled={busy} onClick={()=>void preview()}>Preview {kind} document</button>{kind==='invoice'&&<button type="button" disabled={busy} onClick={()=>void preview(true)}>Preview plain invoice draft</button>}{html&&<><button type="button" disabled={!ready} onClick={print}>Print / save draft PDF</button><button type="button" onClick={()=>{setHtml('');setReady(false);setError('')}}>Close document preview</button></>}</div>{html&&<><p className="muted">A4 draft preview. Use the print dialog to save a PDF. No document has been issued.</p><iframe ref={frame} title={kind==='invoice'?'Invoice draft preview':'Quote draft preview'} srcDoc={html} sandbox="allow-same-origin allow-modals" onLoad={check} style={{width:'100%',height:'640px',border:'1px solid #526f8d',background:'#fff'}}/></>}{error&&<p role="alert">{error}</p>}</section>
}
