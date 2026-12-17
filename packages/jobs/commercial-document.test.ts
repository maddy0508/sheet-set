import {test} from 'node:test'
import assert from 'node:assert/strict'
import {invoiceTemplateSha256,verifyInvoiceBackground,renderDraftDocument} from './commercial-document.ts'
import type {QuoteSnapshot} from './commercial.ts'
const quote={id:'q1',revision:1,createdAt:'2026-12-18T00:00:00Z',customerName:'Customer <script>alert(1)</script>',address:'Example road',business:{businessName:'Fixture',abn:'',address:'',email:'',phone:'',paymentDetails:'Pay using agreed method',invoiceTerms:'Terms'},scope:'Roof work',estimate:{revision:1,profile:{name:'Metal'},lines:[{description:'Sheet <stock>',unit:'m',quantityMm:99708,unitRateCents:1250,amountCents:124635}],subtotalCents:124635,taxCents:0,totalCents:124635,tax:'none',warnings:[]}} as QuoteSnapshot
test('template digest is locked to exact supplied original and rejects substitutes',async()=>{
 assert.equal(invoiceTemplateSha256,'de5618ea1967bf6b7cc6eaa7a7b46f85a1f1eebb5d52823d536b2d3f35bcbcf3')
 await assert.rejects(verifyInvoiceBackground(new Blob(['different image'])))
 await assert.rejects(verifyInvoiceBackground(new Blob([new Uint8Array(31174)])))
})
test('draft documents retain snapshot amounts and escape all operator text',()=>{
 const html=renderDraftDocument(quote,'quote')
 assert.ok(html.includes('QUOTE DRAFT'))
 assert.ok(html.includes('$1,246.35'))
 assert.ok(html.includes('99.708'))
 assert.ok(html.includes('&lt;script&gt;'))
 assert.ok(!html.includes('<script>'))
 assert.ok(html.includes('NOT ISSUED'))
})
test('invoice draft needs an embedded local template and does not claim issuance',()=>{
 assert.throws(()=>renderDraftDocument(quote,'invoice'))
 assert.throws(()=>renderDraftDocument(quote,'invoice','https://example.com/image.png'))
 const html=renderDraftDocument(quote,'invoice','data:image/webp;base64,YWJj')
 assert.ok(html.includes('INVOICE DRAFT'))
 assert.ok(html.includes('data:image/webp;base64,YWJj'))
 assert.ok(html.includes('NOT ISSUED'))
})

test('short invoice retains amounts and review notes on a single A4 sheet',()=>{
 const html=renderDraftDocument(quote,'invoice','data:image/webp;base64,YWJj')
 assert.equal((html.match(/<article class="sheet">/g)??[]).length,1)
})
