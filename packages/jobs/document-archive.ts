import type {CommercialState} from './commercial.ts'
import {invoiceTemplateSha256} from './commercial-document.ts'
import {canonical} from './capture-history.ts'

export type ArchiveKind='quote'|'invoice'
export function documentSource(state:CommercialState,kind:ArchiveKind,quoteId:string){
 const quote=state.quotes.find(q=>q.id===quoteId)
 if(!quote)throw Error('Missing archived quote revision.')
 if(kind==='quote')return {jobId:state.id,kind,quote}
 if(kind!=='invoice'||!state.issued||state.invoice?.quoteId!==quoteId)throw Error('Missing external invoice record.')
 return {jobId:state.id,kind,quote,invoiceId:state.invoice.id,issue:state.issued,acceptance:state.acceptance}
}
export type ArchivedPdf={id:string;jobId:string;kind:ArchiveKind;quoteId:string;source:string;createdAt:string;artwork:string|null;base64:string;sha256:string}
export const archiveId=(kind:ArchiveKind,quoteId:string)=>'pdf:'+kind+':'+quoteId
export async function digest(text:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
export async function makeArchive(state:CommercialState,kind:ArchiveKind,quoteId:string,base64:string,artwork:string|null,createdAt:string):Promise<ArchivedPdf>{
 if(!Number.isFinite(Date.parse(createdAt))||!base64.startsWith('JVBERi0')||base64.length>12000000||!atob(base64).trimEnd().endsWith('%%EOF'))throw Error('Invalid or oversized PDF archive.')
 if(artwork!==null&&(kind!=='invoice'||artwork!==invoiceTemplateSha256))throw Error('Unverified invoice artwork.')
 const source=await digest(canonical(documentSource(state,kind,quoteId)))
 const row={id:archiveId(kind,quoteId),jobId:state.id,kind,quoteId,source,createdAt,artwork,base64}
 return {...row,sha256:await digest(canonical(row))}
}
export async function verifyArchive(state:CommercialState,row:ArchivedPdf){
 const rebuilt=await makeArchive(state,row.kind,row.quoteId,row.base64,row.artwork,row.createdAt)
 if(canonical(row)!==canonical(rebuilt))throw Error('PDF integrity or source mismatch.')
}
