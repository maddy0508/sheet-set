import {useState} from 'react'
import {parseModelProposal} from '../../../packages/jobs/roof-proposal.ts'
import type {RoofProposal} from '../../../packages/jobs/roof-proposal.ts'
const example=JSON.stringify({schemaVersion:1,sourceKind:'building-model',sourceName:'Source name',sourceId:'Building or capture identifier',capturedAt:null,licence:'Commercial measurement permission',commercialMeasurementAllowed:true,frame:'local-mm',planes:[{vertices:[{x:0,y:0,z:0},{x:10000,y:0,z:0},{x:10000,y:5000,z:5000},{x:0,y:5000,z:5000}]}]},null,2)
export function ImportRoofProposal({onUse,disabled}:{onUse:(raw:string,proposal:RoofProposal)=>void;disabled:boolean}){
 const [raw,setRaw]=useState(''),[proposal,setProposal]=useState<RoofProposal|null>(null),[error,setError]=useState('')
 async function readFile(file:File|undefined){setProposal(null);setError('');if(!file)return;if(file.size>300000){setError('Proposal exceeds supported size.');return}try{setRaw(await file.text())}catch{setError('Proposal file could not be read.')}}
 function validate(){setError('');setProposal(null);try{setProposal(parseModelProposal(raw))}catch(cause){setError(cause instanceof Error?cause.message:'Invalid proposal.')}}
 return <details className="image-trace"><summary>Import 3D roof proposal</summary>
 <p>Import a rights-cleared building model, LiDAR-derived roof face model or an AI-derived 3D roof face using the local integer XYZ schema. This is not a raw LAS/LAZ importer. Verify the source building, coordinate frame, capture date and permissions before use. Pitch and fall are calculated from face elevations. AI-derived values are suggestions only and will not fill measured pitch or fall.</p>
 <fieldset disabled={disabled}><div className="field"><label htmlFor="roof-proposal-file">Local proposal file (JSON)</label><input id="roof-proposal-file" type="file" accept=".json,application/json" onChange={e=>void readFile(e.target.files?.[0])}/></div>
 <div className="field"><label htmlFor="roof-proposal-json">Roof proposal JSON</label><textarea id="roof-proposal-json" rows={8} maxLength={300000} value={raw} onChange={e=>{setRaw(e.target.value);setProposal(null);setError('')}} placeholder={example}/></div>
 <details><summary>Schema example (illustrative only)</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{example}</pre></details>
 <div className="actions"><button type="button" disabled={!raw.trim()} onClick={validate}>Validate roof proposal</button></div>
 {error&&<p role="alert">{error}</p>}
 {proposal&&<><p role="status">Valid 3D proposal · {proposal.planes.length} plane(s)</p><p>{proposal.evidence.sourceName} · Capture: {proposal.evidence.capturedAt??'Unknown'} · {proposal.evidence.licence}</p><ol>{proposal.planes.map((plane,i)=><li key={i}>Plane {i+1}: {proposal.evidence.sourceKind==='ai-derived'?'unverified AI pitch estimate':'pitch'} {(plane.pitchCentidegrees??0)/100}°, fall {(plane.fallAzimuthCentidegrees??0)/100}°</li>)}</ol><button className="primary" type="button" onClick={()=>onUse(raw,proposal)}>Use imported roof</button><p className="muted">Confirming this proposal only populates an editable draft. AI-derived pitch, fall and elevations are not copied into measured inputs. It is not proof of imagery rights, current building condition or measurement accuracy.</p></>}
 </fieldset></details>
}
