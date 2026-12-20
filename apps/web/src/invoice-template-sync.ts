import {encodeInvoiceTemplate} from '../../../packages/jobs/invoice-template-sync.ts'
import {OperatorAccessDenied,type JobTransport} from '../../../packages/jobs/supabase-transport.ts'
import {readBoundInvoiceTemplate,installBoundInvoiceTemplate} from './job-store'
export async function syncInvoiceTemplate(transport:JobTransport){
 try{
  const local=await readBoundInvoiceTemplate(transport.workspace),remote=await transport.pullInvoiceTemplate()
  if(!local&&!remote)return {invoiceTemplateStatus:'not installed' as const}
  if(local){await encodeInvoiceTemplate(local)}
  if(local&&!remote){await transport.putInvoiceTemplate(local);return {invoiceTemplateStatus:'synced' as const}}
  if(!local&&remote){if(!await installBoundInvoiceTemplate(transport.workspace,remote))return {invoiceTemplateStatus:'held' as const}}
  return {invoiceTemplateStatus:'synced' as const}
 }catch(error){if(error instanceof OperatorAccessDenied)throw error;return {invoiceTemplateStatus:'held' as const}}
}
