import {measureRoof} from './roof-model.ts'
import type {RoofPlane} from './roof-model.ts'
import {buildRoof3d} from './roof-3d.ts'
import type {Point3Mm} from './roof-3d.ts'
export type ModelEvidence={schemaVersion:1;sourceKind:'building-model'|'lidar-derived'|'ai-derived';sourceName:string;sourceId:string;capturedAt:string|null;licence:string;commercialMeasurementAllowed:true;frame:'local-mm';modelVersion?:string;aiProcessingAllowed?:true;planes:{vertices:Point3Mm[]}[]}
export type RoofProposal={evidence:ModelEvidence;planes:RoofPlane[]}
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Expected a proposal object.');return value as Record<string,unknown>}
function text(value:unknown,max:number,label:string):string{if(typeof value!=='string'||!value.trim()||value.length>max)throw Error(label+' is required.');return value.trim()}
function coord(value:unknown):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||Math.abs(value)>1000000)throw Error('XYZ coordinates must be integer mm within +/- 1,000,000.');return value||0}
function fit(vertices:Point3Mm[]):RoofPlane{
 // Fit z = ax + by + c using centered normal equations, in the declared local frame.
 const n=vertices.length
 const mx=vertices.reduce((s,p)=>s+p.x,0)/n,my=vertices.reduce((s,p)=>s+p.y,0)/n,mz=vertices.reduce((s,p)=>s+p.z,0)/n
 let xx=0,yy=0,xy=0,xz=0,yz=0
 for(const p of vertices){const x=p.x-mx,y=p.y-my,z=p.z-mz;xx+=x*x;yy+=y*y;xy+=x*y;xz+=x*z;yz+=y*z}
 const determinant=xx*yy-xy*xy
 if(!Number.isFinite(determinant)||determinant<=Math.max(1,xx*yy)*1e-12)throw Error('Roof face has insufficient independent plan coordinates.')
 const a=(xz*yy-yz*xy)/determinant,b=(yz*xx-xz*xy)/determinant
 const pitch=Math.round(Math.atan(Math.hypot(a,b))*18000/Math.PI)
 if(pitch>=9000)throw Error('Vertical roof face is unsupported.')
 const fall=pitch===0?0:((Math.round(Math.atan2(-a,-b)*18000/Math.PI)%36000)+36000)%36000
 const first=vertices[0]!
 const height=Math.round(mz+a*(first.x-mx)+b*(first.y-my))||0
 const plane:RoofPlane={vertices:vertices.map(({x,y})=>({x,y})),pitchCentidegrees:pitch,fallAzimuthCentidegrees:fall,anchorHeightMm:height}
 const model=buildRoof3d([plane])!
 if(model.planes[0]!.some((p,i)=>Math.abs(p.z-vertices[i]!.z)>2))throw Error('Face is non-planar or cannot be represented at current draft pitch precision; review the source model.')
 return plane
}
export function parseModelProposal(raw:string):RoofProposal{
 if(raw.length>300000)throw Error('Proposal exceeds supported size.')
 const o=object(JSON.parse(raw))
 if(o.schemaVersion!==1||o.frame!=='local-mm'||o.commercialMeasurementAllowed!==true)throw Error('Schema v1, local-mm coordinates and commercial measurement permission required.')
 const sourceKind=o.sourceKind
 if(sourceKind!=='building-model'&&sourceKind!=='lidar-derived'&&sourceKind!=='ai-derived')throw Error('Unsupported source type.')
 const sourceName=text(o.sourceName,240,'Source name'),sourceId=text(o.sourceId,240,'Source identifier'),licence=text(o.licence,1000,'Licence or permission')
 const capturedAt=o.capturedAt
 if(capturedAt!==null&&(typeof capturedAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(capturedAt)||!Number.isFinite(Date.parse(capturedAt))||new Date(capturedAt).toISOString().slice(0,10)!==capturedAt))throw Error('Capture date must be YYYY-MM-DD or null if unknown.')
 if(sourceKind==='ai-derived'&&o.aiProcessingAllowed!==true)throw Error('Explicit AI-processing rights required for AI-derived proposals.')
 const modelVersion=sourceKind==='ai-derived'?text(o.modelVersion,240,'Model version'):undefined
 if(!Array.isArray(o.planes)||o.planes.length<1||o.planes.length>20)throw Error('Use 1 to 20 roof faces.')
 const faces=o.planes.map(face=>{const v=object(face).vertices;if(!Array.isArray(v)||v.length<3||v.length>100)throw Error('Each face needs 3 to 100 XYZ boundary vertices.');return {vertices:v.map(p=>{const q=object(p);return {x:coord(q.x),y:coord(q.y),z:coord(q.z)}})}})
 const original=new Map<string,number>()
 for(const face of faces)for(const p of face.vertices){const key=p.x+','+p.y,previous=original.get(key);if(previous!==undefined&&Math.abs(previous-p.z)>1)throw Error('Source model has inconsistent shared vertex heights.');original.set(key,p.z)}
 const planes=faces.map(face=>fit(face.vertices))
 buildRoof3d(planes,measureRoof(planes))
 const evidence:ModelEvidence={schemaVersion:1,sourceKind,sourceName,sourceId,capturedAt,licence,commercialMeasurementAllowed:true,frame:'local-mm',planes:faces,...(sourceKind==='ai-derived'?{modelVersion,aiProcessingAllowed:true as const}:{})}
 return {evidence,planes}
}
