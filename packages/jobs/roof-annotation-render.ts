import type {PointMm,RoofMeasurementRevision} from './roof-geometry.ts'

type SavedRoofIdentity=Pick<RoofMeasurementRevision,'jobId'|'id'|'revision'>
type AnnotationState='current'|'historical'|'review-required'|'rejected'|'unresolved'

// Rendering input only. Project the existing annotation history into this view;
// never store it, derive a sign-off from it or use it for takeoff.
export type RoofAnnotationView={
 roof:SavedRoofIdentity
 marks:readonly {
  source:SavedRoofIdentity
  kind:'skylight'|'valley'
  label:string
  state:AnnotationState
  points:readonly PointMm[]
 }[]
}

const states={
 current:{text:'Current (draft)',code:'C',dash:[]},
 historical:{text:'Historical',code:'H',dash:[6,3]},
 'review-required':{text:'Review required',code:'R',dash:[1,3]},
 rejected:{text:'Rejected',code:'X',dash:[]},
 unresolved:{text:'Unresolved',code:'U',dash:[]}
} as const
const sameRoof=(a:SavedRoofIdentity,b:SavedRoofIdentity)=>a.jobId===b.jobId&&a.id===b.id&&a.revision===b.revision

export function annotationMarksForRoof(roof:SavedRoofIdentity,view:RoofAnnotationView,context:{geometryChanged?:boolean;historicalRoof?:boolean}={}){
 if(!sameRoof(roof,view.roof))throw Error('Annotation view does not match the selected saved roof revision.')
 const sourceMarks=view.marks
 if(!Array.isArray(view.marks)||view.marks.length>200)throw Error('Annotation view exceeds the rendering limit.')
 return sourceMarks.map((mark,i)=>{
  const points=mark.points
  if(!mark.source.id||mark.source.jobId!==roof.jobId||!Number.isSafeInteger(mark.source.revision)||mark.source.revision<1||mark.source.revision>roof.revision||
   (mark.source.revision===roof.revision&&!sameRoof(mark.source,roof)))throw Error('Annotation source is not valid for this roof revision.')
  if((mark.kind!=='skylight'&&mark.kind!=='valley')||!Object.hasOwn(states,mark.state)||typeof mark.label!=='string'||!mark.label.trim()||mark.label.length>60)throw Error('Invalid annotation rendering input.')
  if(!Array.isArray(mark.points)||mark.points.length>100||points.some(p=>!Number.isSafeInteger(p?.x)||!Number.isSafeInteger(p?.y)||Math.abs(p.x)>1000000||Math.abs(p.y)>1000000))throw Error('Invalid annotation coordinates.')
  const state=mark.state==='current'?(context.geometryChanged?'review-required':context.historicalRoof||mark.source.revision<roof.revision?'historical':'current'):mark.state
  const plot=state!=='rejected'&&state!=='unresolved'&&mark.points.length>=(mark.kind==='skylight'?1:2)
  return {...mark,points,state,ref:'A'+(i+1),...states[state],plot}
 })
}
