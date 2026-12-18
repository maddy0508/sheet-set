import {invoiceTemplateSha256,verifyInvoiceBackground} from './commercial-document.ts'
import type {InvoiceTemplate} from './commercial-document.ts'
export async function parseInvoiceTemplate(raw:unknown):Promise<InvoiceTemplate|null>{
 if(raw===null)return null
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid invoice artwork record.')
 const r=raw as Record<string,unknown>
 if(r.sha256!==invoiceTemplateSha256||typeof r.base64!=='string'||r.base64.length!==41568||!/^[A-Za-z0-9+/]+={0,2}$/.test(r.base64)||typeof r.importedAt!=='string'||!Number.isFinite(Date.parse(r.importedAt)))throw Error('Invalid invoice artwork fingerprint or metadata.')
 const bytes=Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0))
 const blob=await verifyInvoiceBackground(new Blob([bytes],{type:'image/webp'}))
 return {id:'invoice-template',sha256:invoiceTemplateSha256,blob,importedAt:r.importedAt}
}
export async function encodeInvoiceTemplate(template:InvoiceTemplate):Promise<string>{
 if(template.id!=='invoice-template'||template.sha256!==invoiceTemplateSha256||typeof template.importedAt!=='string'||!Number.isFinite(Date.parse(template.importedAt)))throw Error('Invalid local invoice artwork.')
 const blob=await verifyInvoiceBackground(template.blob)
 const bytes=new Uint8Array(await blob.arrayBuffer())
 let binary=''
 for(const byte of bytes)binary+=String.fromCharCode(byte)
 return btoa(binary)
}
