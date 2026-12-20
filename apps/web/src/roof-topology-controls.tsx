import {useState} from 'react'
import {splitPlane,mergePlanes} from '../../../packages/jobs/roof-topology.ts'
import type {TopologyOperation} from '../../../packages/jobs/roof-topology.ts'
import type {RoofPlane} from '../../../packages/jobs/roof-model.ts'

export function RoofTopologyControls({planes,selected,canEdit,onApply}:{planes:RoofPlane[]|null;selected:number;canEdit:boolean;onApply:(planes:RoofPlane[],operation:TopologyOperation)=>void}){
 const [start,setStart]=useState(0),[end,setEnd]=useState(2),[other,setOther]=useState(-1),[error,setError]=useState('')
 const vertices=planes?.[selected]?.vertices??[]
 function apply(kind:'split'|'merge'){
  if(!planes||!canEdit)return
  setError('')
  try{
   if(kind==='split')onApply(splitPlane(planes,selected,start,end),{kind,plane:selected+1,vertices:[start+1,end+1]})
   else onApply(mergePlanes(planes,selected,other),{kind,planes:[selected+1,other+1]})
  }catch(cause){setError(cause instanceof Error?cause.message:'Topology operation unavailable.')}
 }
 return <details className="roof-topology-controls"><summary>Split or merge planes</summary>
  <p>Changes are drafts until saved. Undo before saving if needed. Split along a diagonal between existing boundary vertices of a convex plane. Merge two coplanar planes with one complete shared edge and a convex combined outline. Both operations require known pitch, fall and anchor elevation.</p>
  {!canEdit&&<p>Save a valid measurement in this source frame first, then edit its topology.</p>}
  <fieldset disabled={!canEdit||!planes}>
   <label htmlFor="split-start">Split from vertex</label><select id="split-start" value={start} onChange={e=>setStart(Number(e.target.value))}>{vertices.map((v,i)=><option key={i} value={i}>{i+1}: {v.x}, {v.y} mm</option>)}</select>
   <label htmlFor="split-end">Split to vertex</label><select id="split-end" value={end} onChange={e=>setEnd(Number(e.target.value))}>{vertices.map((v,i)=><option key={i} value={i}>{i+1}: {v.x}, {v.y} mm</option>)}</select>
   <button type="button" disabled={vertices.length<4} onClick={()=>apply('split')}>Split selected plane</button>
   <label htmlFor="merge-plane">Merge with plane</label><select id="merge-plane" value={other} onChange={e=>setOther(Number(e.target.value))}><option value={-1}>Choose adjacent plane</option>{planes?.map((_,i)=>i!==selected?<option key={i} value={i}>Plane {i+1}</option>:null)}</select>
   <button type="button" disabled={other<0} onClick={()=>apply('merge')}>Merge selected planes</button>
  </fieldset>
  {error&&<p role="alert">{error}</p>}
 </details>
}
