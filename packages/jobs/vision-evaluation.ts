// Offline comparison only. The evaluator has no provider, image or training interface.
type Mask={building:string;pixels:number[]}
type Site={id:string;condition:string;width:number;height:number;truth:Mask|null}
type Prediction={id:string}&(Mask|{reason:string})
type Run={model:string;predictions:Prediction[]}

function validateMask(mask:Mask,area:number){
 if(!mask.building?.trim()||!Array.isArray(mask.pixels)||!mask.pixels.length||
    mask.pixels.some(n=>!Number.isSafeInteger(n)||n<0||n>=area)||
    new Set(mask.pixels).size!==mask.pixels.length)throw Error('Invalid building or pixel mask.')
}
function score(site:Site,result:Prediction){
 const area=site.width*site.height
 if('reason' in result){
  if(!result.reason.trim()||'pixels' in result||'building' in result)throw Error('Ambiguous abstention.')
  return {status:site.truth?'missed':'correct-abstention',iou:null,reason:result.reason}
 }
 validateMask(result,area)
 if(!site.truth)return {status:'false-positive',iou:null}
 if(site.truth.building!==result.building)return {status:'wrong-building',iou:0}
 const expected=new Set(site.truth.pixels)
 const intersection=result.pixels.reduce((n,index)=>n+Number(expected.has(index)),0)
 return {status:'correct-building',iou:intersection/(expected.size+result.pixels.length-intersection)}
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
  if(site.truth!==null)validateMask(site.truth,width*height)
  const before=score(site,a.get(id)!),after=score(site,b.get(id)!)
  // Do not let aggregate improvement hide a lost building or unsafe prediction.
  if((before.status.startsWith('correct-')&&before.status!==after.status)||
    (after.iou??0)<(before.iou??0)||
    (before.status==='missed'&&after.status==='wrong-building'))regressions.push(id)
  return {id,condition,width,height,baseline:before,candidate:after}
 })
 return {baseline:baseline.model,candidate:candidate.model,rows,regressions}
}
