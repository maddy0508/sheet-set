import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseInvoiceTemplate,encodeInvoiceTemplate} from './invoice-template-sync.ts'
import {invoiceTemplateSha256} from './commercial-document.ts'
const at='2026-12-18T00:00:00Z'
test('template transfer rejects malformed or substituted artwork even at the expected size',async()=>{
 assert.equal(await parseInvoiceTemplate(null),null)
 await assert.rejects(parseInvoiceTemplate({sha256:invoiceTemplateSha256,base64:'wrong',importedAt:at}))
 await assert.rejects(parseInvoiceTemplate({sha256:invoiceTemplateSha256,base64:Buffer.alloc(31174).toString('base64'),importedAt:at}))
 await assert.rejects(encodeInvoiceTemplate({id:'invoice-template',sha256:invoiceTemplateSha256,blob:new Blob([new Uint8Array(31174)]),importedAt:at}))
})
