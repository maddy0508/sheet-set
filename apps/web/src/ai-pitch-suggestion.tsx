import {useState} from 'react'
import {aiPitchForPlane} from '../../../packages/jobs/ai-pitch-suggestion.ts'
import {parseModelProposal,type RoofProposal} from '../../../packages/jobs/roof-proposal.ts'
import {fitSampledRoofPitch} from '../../../packages/jobs/sampled-roof-pitch.ts'
import {measurePlane,parseVertices} from '../../../packages/jobs/roof-geometry.ts'

export function AiPitchSuggestion({vertices,source,jobId,planeNumber,image,imagePending}:{vertices:string;source?:RoofProposal;jobId:string;planeNumber:number;image?:{sha256:string;micrometresPerPixel:number};imagePending?:boolean}){
 const [imported,setImported]=useState<RoofProposal>()
 const [sampled,setSampled]=useState<ReturnType<typeof fitSampledRoofPitch>>()
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const proposal=imported??(source?.evidence.sourceKind==='ai-derived'?source:undefined)
 let guess:ReturnType<typeof aiPitchForPlane>
 try{guess=proposal?aiPitchForPlane(proposal,parseVertices(vertices)):undefined}catch{/* Invalid draft does not match. */}
 let template:string|undefined
 try{
  const planeVertices=parseVertices(vertices);measurePlane(planeVertices,null)
  template=JSON.stringify({schemaVersion:1,kind:'roof-surface-samples',jobId,planeNumber,frame:'local-mm',
    units:['mm','mm','mm'],surface:'roof',sourceName:'',sourceId:'',capturedAt:'',modelVersion:'',
    commercialMeasurementAllowed:false,verticalUncertaintyMm:null,planeVertices,samples:[],
    ...(image?{cropSha256:image.sha256,cropMicrometresPerPixel:image.micrometresPerPixel}:{})},null,2)
 }catch{/* No valid outline to bind. */}
 async function load(file:File|undefined){
  if(!file||busy)return
  setBusy(true);setError('');setImported(undefined);setSampled(undefined)
  try{
   if(file.size>300000)throw Error('The 3D proposal file is too large.')
   const value=await file.text()
   if(JSON.parse(value)?.kind==='roof-surface-samples'){
    setSampled(fitSampledRoofPitch(value,jobId,planeNumber,parseVertices(vertices),image));return
   }
   const next=parseModelProposal(value)
   if(next.evidence.sourceKind!=='ai-derived')throw Error('Use Review pitch evidence for non-AI roof-surface measurements.')
   setImported(next)
  }catch(cause){setError(cause instanceof Error?cause.message:'AI roof surface could not be read.')}
  finally{setBusy(false)}
 }
 return <details open={source?.evidence.sourceKind==='ai-derived'||undefined}>
  <summary>AI pitch suggestion</summary>
  <p>The AI roof outline alone does not contain height. A suggestion needs a matching AI-derived 3D roof face or prepared roof-surface elevation samples. It does not fill the measured pitch or drive quantities.</p>
  <label>Open AI 3D pitch proposal (JSON)<input type="file" accept=".json,application/json" disabled={busy||imagePending} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void load(file)}}/></label>
  {imagePending&&<p>Calibrated image evidence is unavailable or no longer permitted for pitch review.</p>}
  {template&&!imagePending&&<p><a download="roof-surface-samples.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(template)}>Download sample template for this plane</a></p>}
  {error&&<p role="alert">{error}</p>}
  {sampled?<div><p role="status">Provisional sampled pitch: about {(sampled.pitchCentidegrees/100).toFixed(1)}° · Unverified</p>
   <p>Source: {sampled.source} · {sampled.version} · {sampled.capturedAt}{sampled.verticalDatum?' · '+sampled.verticalDatum:''}. {sampled.sampleCount} roof samples, {sampled.residualMm} mm RMS fit residual. Stated vertical uncertainty: {sampled.verticalUncertaintyMm} mm; this is not verified pitch accuracy.</p>
  </div>:guess?<div><p role="status">AI pitch estimate: about {(guess.pitchCentidegrees/100).toFixed(1)}° · Unverified</p>
   <p>Source: {guess.source} · model {guess.version}. Accuracy not established. Use independent roof evidence to enter or review measured pitch.</p>
  </div>:<p role="status">{proposal?'No matching 3D face for this plane. Pitch not suggested.':'No AI-derived 3D evidence. Pitch not suggested.'}</p>}
 </details>
}
