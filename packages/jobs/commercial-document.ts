import type {QuoteSnapshot} from './commercial.ts'
export const invoiceTemplateSha256='de5618ea1967bf6b7cc6eaa7a7b46f85a1f1eebb5d52823d536b2d3f35bcbcf3'
export type InvoiceTemplate={id:'invoice-template';sha256:string;blob:Blob;importedAt:string}
export async function verifyInvoiceBackground(file:Blob):Promise<Blob>{
 if(file.size!==31174)throw Error('Select the original Mitchell’s invoice background, not a modified copy.')
 const bytes=await file.arrayBuffer()
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 if(digest!==invoiceTemplateSha256)throw Error('Invoice background does not match the supplied original.')
 return new Blob([bytes],{type:'image/webp'})
}
const esc=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const money=(n:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(n/100)
type Block={html:string;weight:number}
function textBlocks(label:string,text:string):Block[]{
 if(!text.trim())return []
 // Limit each block and retain all original text, including explicit line breaks.
 const parts:string[]=[]
 let remaining=text
 while(remaining.length){let end=Math.min(remaining.length,650);const lines=remaining.slice(0,end).split('\n');if(lines.length>16)end=lines.slice(0,16).join('\n').length+1;if(end<remaining.length){const space=remaining.lastIndexOf(' ',end);if(space>400)end=space+1}parts.push(remaining.slice(0,end));remaining=remaining.slice(end)}
 return parts.map((part,i)=>({html:'<section><h3>'+esc(label+(i?' (continued)':''))+'</h3><p class="preserve">'+esc(part)+'</p></section>',weight:3+part.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/65)),0)}))
}
export function renderDraftDocument(quote:QuoteSnapshot,kind:'quote'|'invoice'|'plain-invoice',background?:string):string{
 if(kind==='invoice'&&(!background||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(background)||background.length>100000))throw Error('Import the original invoice template first.')
 const title=kind==='quote'?'QUOTE DRAFT':kind==='plain-invoice'?'INVOICE DRAFT · NO ARTWORK':'INVOICE DRAFT'
 const blocks:Block[]=[
 ...textBlocks('Quote reference',quote.number??quote.id),
 ...textBlocks('Business',quote.business.businessName),
 ...textBlocks('ABN',quote.business.abn),
 ...textBlocks('Business address',quote.business.address),
 ...textBlocks('Contact',[quote.business.email,quote.business.phone].filter(Boolean).join('\n')),
 ...textBlocks('Customer',quote.customerName),
 ...textBlocks('Property',quote.address),
 ...textBlocks('Scope',quote.scope),
 ...textBlocks('Material profile',quote.estimate.profile.name)
 ]
 for(const l of quote.estimate.lines){
  const qty=l.unit==='m'?(l.quantityMm!/1000).toFixed(3):String(l.quantity)
  blocks.push({html:'<section class="line"><p class="preserve">'+esc(l.description)+'</p><div class="amount"><span>'+esc(qty+' '+l.unit+' × '+money(l.unitRateCents))+'</span><strong>'+esc(money(l.amountCents))+'</strong></div></section>',weight:4+Math.ceil(l.description.length/65)})
 }
 blocks.push({html:'<section class="totals"><div class="amount"><span>Subtotal</span><strong>'+money(quote.estimate.subtotalCents)+'</strong></div><div class="amount"><span>GST</span><strong>'+money(quote.estimate.taxCents)+'</strong></div><div class="amount total"><span>Total (AUD)</span><strong>'+money(quote.estimate.totalCents)+'</strong></div></section>',weight:7})
 if(kind!=='quote')blocks.push(...textBlocks('Payment details',quote.business.paymentDetails),...textBlocks('Invoice terms',quote.business.invoiceTerms))
 for(const w of quote.estimate.warnings)blocks.push(...textBlocks('Review note',w))
 const pages:Block[][]=[[]];let count=0
 for(const block of blocks){if(count+block.weight>54&&pages.at(-1)!.length){pages.push([]);count=0}pages.at(-1)!.push(block);count+=block.weight}
 return '<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#d7dce0;font:11pt Arial,sans-serif;color:#182631}.sheet{position:relative;width:210mm;height:297mm;overflow:hidden;margin:0 auto 8px;background:#fff;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}.background{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.content{position:absolute;left:18mm;right:18mm;top:'+ (kind==='invoice'?'83mm':'16mm') +';bottom:24mm;overflow:hidden}.header{border-bottom:1px solid #526f8d;margin-bottom:4mm;padding-bottom:2mm}h1{font-size:19pt;margin:0 0 1mm;color:#284050;letter-spacing:1px}h3{font-size:10pt;color:#405860;margin:0 0 1mm;text-transform:uppercase}p{margin:0}section{margin:0 0 2mm}.preserve{white-space:pre-wrap;overflow-wrap:anywhere}.line{border-bottom:1px solid #d8dfe2;padding-bottom:2mm}.amount{display:flex;justify-content:space-between;gap:4mm;align-items:baseline}.amount strong{white-space:nowrap}.total{margin-top:2mm;border-top:1px solid #526f8d;padding-top:2mm;font-size:14pt}.footer{position:absolute;bottom:19mm;right:18mm;font-size:9pt;color:#284050}@media print{body{background:#fff}.sheet{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>'+pages.map((page,i)=>'<article class="sheet">'+(kind==='invoice'?'<img class="background" alt="" src="'+background+'">':'')+'<div class="content"><header class="header"><h1>'+title+'</h1><p>NOT ISSUED · Internal review only · Quote revision '+quote.revision+' · '+esc(quote.createdAt.slice(0,10))+'</p></header>'+page.map(b=>b.html).join('')+'</div><div class="footer">'+(i+1)+' / '+pages.length+'</div></article>').join('')+'</body></html>'
}
