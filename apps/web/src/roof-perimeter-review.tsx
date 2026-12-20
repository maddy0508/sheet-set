import {useState} from 'react'
import type {RoofPlane} from '../../../packages/jobs/roof-model'
import {parseVertices} from '../../../packages/jobs/roof-geometry'
import {validateRoofPerimeter} from '../../../packages/jobs/roof-topology'

type Check={key:string;error?:string}
export function usePerimeterReview(planes:RoofPlane[]|null,enabled:boolean){
 const [entered,setEntered]=useState('')
 const [check,setCheck]=useState<Check>()
 const designated=enabled&&!!entered.trim()
 const key=designated?JSON.stringify([entered,planes?.map(plane=>plane.vertices)]):''
 const current=check?.key===key?check:undefined
 function verify(){
  if(!key||!planes)return
  try{
   validateRoofPerimeter(planes,parseVertices(entered))
   setCheck({key})
  }catch(cause){setCheck({key,error:cause instanceof Error?cause.message:'Unable to compare the supplied perimeter.'})}
 }
 function clear(){setEntered('');setCheck(undefined)}
 return {entered,setEntered,designated,current,verify,clear,ready:!!planes,blocks:designated&&(!current||!!current.error)}
}
export function RoofPerimeterReview({review}:{review:ReturnType<typeof usePerimeterReview>}){
 return <details>
  <summary>Check an independently measured plan perimeter (optional)</summary>
  <p>For one structure only, enter its independently measured outer boundary in the same local plan frame as the roof planes. Use X, Y in whole millimetres, one point per line in boundary order; do not repeat the starting point. Do not copy the roof draft to manufacture a reference. Without a reference, separate structures remain valid.</p>
  <label>Independent perimeter vertices (mm)<textarea rows={5} maxLength={2400} value={review.entered} onChange={e=>review.setEntered(e.target.value)}/></label>
  <div className="actions">
   <button type="button" disabled={!review.designated||!review.ready} onClick={review.verify}>Compare plan perimeter</button>
   <button type="button" disabled={!review.entered} onClick={review.clear}>Remove perimeter reference</button>
  </div>
  {review.designated&&!review.current&&<p role="status">Compare the reference with the current plan before saving. Plan edits invalidate the previous comparison.</p>}
  {review.current?.error&&<p role="alert">{review.current.error}</p>}
  {review.current&&!review.current.error&&<p role="status">Current plan matches the supplied perimeter exactly.</p>}
  <p className="muted">Temporary comparison only. No reference or result is saved, and matching does not validate source accuracy, pitch or manufacture.</p>
 </details>
}
