import {physicalMaskError,validatePhysicalGrid,type PhysicalMaskError} from './vision-physical.ts'
// Offline comparison only. The evaluator has no provider, image or training interface.
type Mask={building:string;pixels:number[]}
type Site={id:string;condition:string;width:number;height:number;groundSampleDistanceMm?:number;truth:Mask|null}
type Prediction={id:string}&(Mask|{reason:string})
type Run={model:string;predictions:Prediction[]}

function validateMask(mask:Mask,area:number){
 if(!mask.building?.trim()||!Array.isArray(mask.pixels)||!mask.pixels.length||
    mask.pixels.some(n=>!Number.isSafeInteger(n)||n<0||n>=area)||
    new Set(mask.pixels).size!==mask.pixels.length)throw Error('Invalid building or pixel mask.')
}
type Score={status:string;iou:number|null;reason?:string;physical?:PhysicalMaskError|null}
function score(site:Site,result:Prediction):Score{
 const area=site.width*site.height
 const scale=site.groundSampleDistanceMm
 const noPhysical=scale===undefined?{}:{physical:null}
 if('reason' in result){
  if(!result.reason.trim()||'pixels' in result||'building' in result)throw Error('Ambiguous abstention.')
  return {status:site.truth?'missed':'correct-abstention',iou:null,reason:result.reason,...noPhysical}
 }
 validateMask(result,area)
 if(!site.truth)return {status:'false-positive',iou:null,...noPhysical}
 if(site.truth.building!==result.building)return {status:'wrong-building',iou:null,...noPhysical}
 const expected=new Set(site.truth.pixels)
 const intersection=result.pixels.reduce((n,index)=>n+Number(expected.has(index)),0)
 const physical=scale===undefined?{}:{physical:physicalMaskError(site.truth.pixels,result.pixels,site.width,site.height,scale)}
 return {status:'correct-building',iou:intersection/(expected.size+result.pixels.length-intersection),...physical}
}

export function evaluatePair(sites:Site[],baseline:Run,candidate:Run){
 const ids=new Set(sites.map(s=>s.id))
 if(!sites.length||ids.size!==sites.length)throw Error('Expected a nonempty set of unique cases.')
 function index(run:Run){
  const rows=new Map(run.predictions.map(p=>[p.id,p]))
  if(!run.model.trim()||rows.size!==run.predictions.length||rows.size!==sites.length||
    sites.some(s=>!rows.has(s.id)))throw Error('Run must cover each case exactly once.')
  return rows
 }
 const a=index(baseline),b=index(candidate)
 const regressions:string[]=[]
 const rows=sites.map(site=>{
  const {id,width,height,condition}=site
  if(!id.trim()||!condition.trim()||![width,height,width*height].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Invalid case metadata.')
  if(site.groundSampleDistanceMm!==undefined)validatePhysicalGrid(width,height,site.groundSampleDistanceMm)
  if(site.truth!==null)validateMask(site.truth,width*height)
  const before=score(site,a.get(id)!),after=score(site,b.get(id)!)
  // Do not let aggregate improvement hide a lost building or unsafe prediction.
  if((before.status.startsWith('correct-')&&before.status!==after.status)||
    (after.iou??0)<(before.iou??0)||
    (before.physical&&after.physical&&(after.physical.boundaryPixelHausdorffMm>before.physical.boundaryPixelHausdorffMm||
     after.physical.absoluteRelativeAreaError>before.physical.absoluteRelativeAreaError))||
    (before.status==='missed'&&after.status==='wrong-building'))regressions.push(id)
  return {id,condition,width,height,...(site.groundSampleDistanceMm===undefined?{}:{groundSampleDistanceMm:site.groundSampleDistanceMm}),baseline:before,candidate:after}
 })
 function metrics(key:'baseline'|'candidate'){
  const results=rows.map(r=>r[key])
  const count=(status:string)=>results.filter(r=>r.status===status).length
  const correct=count('correct-building'),wrong=count('wrong-building'),missed=count('missed')
  const expected=correct+wrong+missed,abstained=count('correct-abstention'),unsafe=count('false-positive')
  const overlap=results.filter(r=>r.status==='correct-building').reduce((sum,r)=>sum+r.iou!,0)
  return {expected,correct,wrong,missed,selectionAccuracy:expected?correct/expected:null,
   totalAbstentions:missed+abstained,expectedAbstentions:abstained+unsafe,correctAbstentions:abstained,unsafe,
   outlineCases:correct,meanIoUOnCorrectBuilding:correct?overlap/correct:null}
 }
 return {baseline:baseline.model,candidate:candidate.model,metrics:{baseline:metrics('baseline'),candidate:metrics('candidate')},rows,regressions}
}

// Fixture-only selector. A single unambiguous anchor is required even at high confidence.
export function selectFixture(id:string,anchor:number,candidates:(Mask&{confidence:number;occluded?:boolean;clipped?:boolean})[]):Prediction{
 if(!Number.isSafeInteger(anchor)||anchor<0)throw Error('Invalid anchor.')
 const matches=candidates.filter(c=>c.pixels.includes(anchor))
 if(matches.length!==1)return {id,reason:matches.length?'ambiguous targets':'anchor outside candidates'}
 const match=matches[0]!
 if(match.occluded||match.clipped)return {id,reason:match.occluded?'occluded':'crop boundary'}
 return {id,building:match.building,pixels:match.pixels}
}
