import type {RoofProposal} from './roof-proposal.ts'
import type {PointMm} from './roof-geometry.ts'
import type {RoofPlane} from './roof-model.ts'

export function proposalDraftPlanes(proposal:RoofProposal):RoofPlane[]{
 return proposal.evidence.sourceKind==='ai-derived'?
  proposal.planes.map(({vertices})=>({vertices,pitchCentidegrees:null})):proposal.planes
}

export function sameOutline(a:readonly PointMm[],b:readonly PointMm[]){
 if(a.length!==b.length||a.length<3)return false
 const n=a.length,start=b.findIndex(p=>p.x===a[0]!.x&&p.y===a[0]!.y)
 if(start<0)return false
 return [1,-1].some(direction=>a.every((p,i)=>{
  const q=b[(n+start+i*direction)%n]
  return p.x===q?.x&&p.y===q?.y
 }))
}

export function aiPitchForPlane(proposal:RoofProposal,vertices:readonly PointMm[]){
 if(proposal.evidence.sourceKind!=='ai-derived'||!proposal.evidence.modelVersion)return undefined
 const matches=proposal.planes.filter(plane=>sameOutline(vertices,plane.vertices))
 if(matches.length!==1||matches[0]!.pitchCentidegrees===null)return undefined
 return {pitchCentidegrees:matches[0]!.pitchCentidegrees,version:proposal.evidence.modelVersion,
  source:proposal.evidence.sourceName+' · '+proposal.evidence.sourceId}
}
