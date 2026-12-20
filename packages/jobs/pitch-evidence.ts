import {parseModelProposal} from './roof-proposal.ts'
import type {ModelEvidence} from './roof-proposal.ts'
import {parsePitch} from './roof-geometry.ts'
import type {RoofPlane} from './roof-model.ts'

// This review gate does not infer roof pitch from a raster, terrain, or untyped XYZ.
// A physical reading and a roof-surface model must explicitly name the same plane.
export type PitchEvidence =
 | {planeRef:string;kind:'field';source:string;degrees:string}
 | {planeRef:string;kind:'roof-surface'|'terrain'|'rgb';source:string;units:readonly string[];model:ModelEvidence}
export type PitchReview={pitchCentidegrees:number|null;reason:'supported'|'missing'|'unsupported'|'conflict'|'invalid'}
export function reviewPitch(planeRef:string,plane:RoofPlane,evidence:readonly PitchEvidence[]):PitchReview {
 const unknown=(reason:Exclude<PitchReview['reason'],'supported'>):PitchReview=>({pitchCentidegrees:null,reason})
 if(!planeRef.trim()||!evidence.length)return unknown('missing')
 const pitches:number[]=[]
 for(const record of evidence){
  if(record.planeRef!==planeRef||!record.source.trim())return unknown('invalid')
  try{
   if(record.kind==='field'){
    const pitch=parsePitch(record.degrees)
    if(pitch===null)return unknown('missing')
    pitches.push(pitch)
   }else{
    if(record.kind!=='roof-surface'||record.units.length!==3||record.units.some(u=>u!=='mm')||record.model.sourceKind==='ai-derived')return unknown('unsupported')
    const proposal=parseModelProposal(JSON.stringify(record.model))
    const p=proposal.planes[0]
    if(proposal.planes.length!==1||!p||p.vertices.length!==plane.vertices.length||
      p.vertices.some((v,i)=>v.x!==plane.vertices[i]?.x||v.y!==plane.vertices[i]?.y))return unknown('invalid')
    pitches.push(p.pitchCentidegrees!)
   }
  }catch{return unknown('invalid')}
 }
 // Compare the existing centidegree representation, not a fabricated field tolerance.
 if(pitches.some(p=>p!==pitches[0]))return unknown('conflict')
 return {pitchCentidegrees:pitches[0]!,reason:'supported'}
}
