import type {TakeoffRevision} from './roof-takeoff.ts'
export type MaterialProfile={id:string;revision:number;name:string;coverWidthMm:number;sheetRateCents:number|null;cappingRateCents:number|null}
export const chargeKinds={labour:'Labour',overhead:'Overhead',surcharge:'Surcharge',discount:'Discount'} as const
export type ChargeKind=keyof typeof chargeKinds
export type ManualCharge={description:string;quantity:number;unitRateCents:number;kind?:ChargeKind}
export type TaxTreatment='none'|'gst-10'
export type EstimateLine={description:string;unit:'m'|'each'|'hour';chargeKind?:ChargeKind;quantityMm?:number;quantity?:number;unitRateCents:number;amountCents:number;source:'sheet-stock'|'ridge-hip-capping'|'manual'}
export type Estimate={takeoffId:string;measurementId:string;profile:MaterialProfile;lines:EstimateLine[];subtotalCents:number;taxCents:number;totalCents:number;tax:TaxTreatment;warnings:string[]}
export type EstimateRevision=Estimate&{id:string;jobId:string;revision:number;createdAt:string;status:'draft';manualCharges:ManualCharge[]}
function integer(n:number,min:number,max:number,label:string){if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(label+' is outside the supported range.');return n}
export function parseRate(raw:string):number|null{
 const s=raw.trim();if(!s)return null
 if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))throw Error('Enter a nonnegative dollar amount with at most two decimal places.')
 const [whole,fraction='']=s.split('.');return Number(whole)*100+Number(fraction.padEnd(2,'0'))
}
function labourHundredths(raw:string):number{
 const match=/^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(raw.trim())
 if(!match)throw Error('Enter labour hours as a positive number with up to two decimal places.')
 const value=100*Number(match[1])+Number((match[2]??'').padEnd(2,'0'))
 return integer(value,1,10000000,'Labour hours')
}
export function parseLabourHours(raw:string):number{return labourHundredths(raw)/100}
export function validateProfile(p:MaterialProfile):MaterialProfile{
 if(!p.id||typeof p.name!=='string'||!p.name.trim()||p.name.length>160)throw Error('Material profile name is required.')
 integer(p.revision,1,1000000,'Profile revision');integer(p.coverWidthMm,1,10000,'Effective cover width')
 for(const rate of [p.sheetRateCents,p.cappingRateCents])if(rate!==null)integer(rate,0,999999999,'Rate')
 return {...p,name:p.name.trim()}
}
function roundRatio(n:bigint,d:bigint):number{
 const result=Number((n+d/2n)/d);if(!Number.isSafeInteger(result))throw Error('Amount exceeds safe cents range.');return result
}
export function buildEstimate(takeoff:TakeoffRevision,input:MaterialProfile,manual:readonly ManualCharge[],tax:TaxTreatment):Estimate{
 const profile=validateProfile(input)
 if(profile.coverWidthMm!==takeoff.settings.coverWidthMm)throw Error('Profile cover width differs from saved takeoff. Recalculate the takeoff.')
 if(tax!=='none'&&tax!=='gst-10')throw Error('Select tax treatment explicitly.')
 if(manual.length>100)throw Error('At most 100 manual charges.')
 const lines:EstimateLine[]=[]
 function lengthLine(description:string,quantityMm:number,rate:number|null,source:'sheet-stock'|'ridge-hip-capping'){
  integer(quantityMm,0,10000000000,'Stock quantity')
  if(!quantityMm)return
  if(rate===null)throw Error('Enter the '+description+' rate in Settings; an unknown rate is not zero.')
  lines.push({description,unit:'m',quantityMm,unitRateCents:rate,amountCents:roundRatio(BigInt(quantityMm)*BigInt(rate),1000n),source})
 }
 lengthLine('Roof sheet stock',takeoff.result.totalSheetLengthMm,profile.sheetRateCents,'sheet-stock')
 lengthLine('Ridge / hip capping',takeoff.result.cappingEstimateMm,profile.cappingRateCents,'ridge-hip-capping')
 for(const row of manual){
  if(!row.description.trim()||row.description.length>240)throw Error('Manual item description required.')
  const kind=row.kind
  const quantity=kind==='labour'?labourHundredths(String(row.quantity)):integer(row.quantity,1,100000,'Quantity')
  integer(row.unitRateCents,0,999999999,'Manual rate')
  if(kind!==undefined&&!Object.hasOwn(chargeKinds,kind))throw Error('Unknown manual charge category.')
  if((kind==='discount'||kind==='surcharge')&&row.quantity!==1)throw Error('Surcharges and discounts must be a fixed amount.')
  const rate=row.unitRateCents*(kind==='discount'?-1:1)
  lines.push({description:row.description.trim(),unit:kind==='labour'?'hour':'each',quantity:row.quantity,unitRateCents:rate,
   amountCents:kind==='labour'?roundRatio(BigInt(quantity)*BigInt(rate),100n):quantity*rate,source:'manual',...(kind?{chargeKind:kind}:{})})
 }
 const subtotalCents=Number(lines.reduce((sum,l)=>sum+BigInt(l.amountCents),0n))
 if(subtotalCents<0)throw Error('Discounts exceed the estimate subtotal.')
 integer(subtotalCents,0,Number.MAX_SAFE_INTEGER,'Subtotal')
 const taxCents=tax==='gst-10'?roundRatio(BigInt(subtotalCents),10n):0
 const totalCents=integer(subtotalCents+taxCents,0,Number.MAX_SAFE_INTEGER,'Total')
 const warnings=['Draft quantities only; not a quote or manufacturing order.','Labour, fasteners, valleys, gutters, flashings, waste and other accessories are excluded unless explicitly added.']
 if(takeoff.result.edgeTotalsMm.unknown||takeoff.result.edgeTotalsMm.transition)warnings.push('Unknown or transition edges require review.')
 return {takeoffId:takeoff.id,measurementId:takeoff.measurementId,profile,lines,subtotalCents,taxCents,totalCents,tax,warnings}
}
