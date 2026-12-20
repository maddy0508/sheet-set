import {useContext,useEffect,useRef,useState} from 'react'
import {UnfinishedWorkspace} from './unfinished-input'

export type ManualPlaneInput={vertices:string;pitch:string;fall:string;anchor:string}
type Copy={base:string|null;inputs:ManualPlaneInput[];id:string}
const maxCopy=160_000
const fields=['vertices','pitch','fall','anchor'] as const

function read(key:string):Copy|null{
 const raw=localStorage.getItem(key)
 if(!raw||raw.length>maxCopy)return null
 const data=JSON.parse(raw) as Copy|null
 if(!data||(data.base!==null&&typeof data.base!=='string')||typeof data.id!=='string'||
    !Array.isArray(data.inputs)||data.inputs.length<1||data.inputs.length>20||
    !data.inputs.every(p=>p&&fields.every(k=>typeof p[k]==='string'&&p[k].length<=(k==='vertices'?3750:40))))return null
 return data
}

export function useManualRoofRecovery(jobId:string){
 const workspace=useContext(UnfinishedWorkspace)
 const key=workspace===undefined?null:'sheet-set:manual-roof:v1:'+JSON.stringify([
  workspace?['hosted',workspace.origin,workspace.ownerId]:['device-only'],jobId])
 const owned=useRef<string | undefined>(undefined)
 const [offer,setOffer]=useState<Copy|null>(null),[unavailable,setUnavailable]=useState(false)
 const [retained,setRetained]=useState(false)
 useEffect(()=>{
  owned.current=undefined;setRetained(false);setUnavailable(false)
  try{setOffer(key?read(key):null)}catch{setOffer(null);setUnavailable(true)}
 },[key])
 function remove(id:string|undefined){
  if(!key||!id)return
  if(read(key)?.id===id)localStorage.removeItem(key)
 }
 function clear(){
  try{remove(owned.current);owned.current=undefined;setRetained(false);setUnavailable(false)}catch{setUnavailable(true)}
 }
 function stash(base:string|null,inputs:ManualPlaneInput[]){
  if(offer||!key)return
  try{
   const current=read(key)
   if(current&&current.id!==owned.current){
    // Do not replace a copy another tab created while this editor remained open.
    setOffer(current);setRetained(false);return
   }
   // Save only manually editable text; never copy evidence, approvals, or topology history.
   const id=crypto.randomUUID()
   const row={base,id,inputs:inputs.map(({vertices,pitch,fall,anchor})=>({vertices,pitch,fall,anchor}))}
   const raw=JSON.stringify(row)
   if(raw.length>maxCopy||!row.inputs.every(p=>fields.every(k=>p[k].length<=(k==='vertices'?3750:40)))){
    remove(owned.current);owned.current=undefined;setRetained(false);setUnavailable(true);return
   }
   localStorage.setItem(key,raw);owned.current=id;setRetained(true);setUnavailable(false)
  }catch{setUnavailable(true)}
 }
 function take(base:string|null){
  if(!key||!offer||offer.base!==base)return null
  try{
   const current=read(key)
   if(current?.id!==offer.id){setOffer(current);return null}
   owned.current=current.id;setOffer(null);setRetained(true);setUnavailable(false)
   return current.inputs
  }catch{setUnavailable(true);return null}
 }
 function discardOffer(){
  if(!key||!offer)return
  try{remove(offer.id);setOffer(read(key));setUnavailable(false)}catch{setUnavailable(true)}
 }
 return {offer,stash,clear,take,discardOffer,unavailable,retained}
}
