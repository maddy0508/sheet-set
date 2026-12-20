import {createContext,useContext,useRef,useState} from 'react'
import type {Workspace} from '../../../packages/jobs/sync.ts'

// Undefined is not an unlocked workspace; null is the explicitly unlocked device-only mode.
export const UnfinishedWorkspace=createContext<Workspace|null|undefined>(undefined)
type Kind='job-notes'|'quote-scope'
type Row={text:string;writeId:string}

function stored(key:string,limit:number):Row|null{
 const raw=localStorage.getItem(key)
 if(!raw)return null
 const row=JSON.parse(raw) as Partial<Row>|null
 return row&&typeof row.text==='string'&&row.text.length<=limit&&typeof row.writeId==='string'
  ? {text:row.text,writeId:row.writeId}:null
}

export function useUnfinishedInput(jobId:string,kind:Kind,initial:string,limit:number){
 const workspace=useContext(UnfinishedWorkspace)
 const key=workspace===undefined?null:'sheet-set:unfinished:v1:'+JSON.stringify([
  workspace?['hosted',workspace.origin,workspace.ownerId]:['device-only'],jobId,kind])
 const [original]=useState(()=>{
  try{return key?stored(key,limit):null}catch{return null}
 })
 const own=useRef(original)
 const [text,setText]=useState(original?.text??initial)
 const [pending,setPending]=useState(!!original)
 const [recovered,setRecovered]=useState(!!original)
 const [unavailable,setUnavailable]=useState(false)
 function clear(){
  try{
   // An older tab must not erase content a newer tab wrote.
   if(key&&own.current&&stored(key,limit)?.writeId===own.current.writeId)localStorage.removeItem(key)
   own.current=null;setPending(false);setRecovered(false);setUnavailable(false)
  }catch{setUnavailable(true)}
 }
 function change(next:string){
  setText(next)
  if(next===initial){clear();return}
  try{
   if(!key||next.length>limit)throw Error('Recovery unavailable for this input.')
   const row={text:next,writeId:crypto.randomUUID()}
   localStorage.setItem(key,JSON.stringify(row));own.current=row;setPending(true);setUnavailable(false)
  }catch{setUnavailable(true)}
 }
 function discard(){clear();setText(initial)}
 return {text,change,discard,clear,pending,recovered,unavailable}
}
