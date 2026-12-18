type Change = {path:string;local:string;remote:string}

function preview(value:unknown){
 if(value===undefined)return 'Missing'
 const text=JSON.stringify(value)
 return text.length>180?text.slice(0,180)+'…':text
}

// Presentation only. Sync decisions always use the complete source records.
export function compareSnapshots(local:unknown,remote:unknown){
 const changes:Change[]=[]
 let truncated=false
 function walk(left:unknown,right:unknown,path:string,depth:number){
  if(left===right||truncated)return
  if(depth<20&&left&&right&&typeof left==='object'&&typeof right==='object'&&Array.isArray(left)===Array.isArray(right)){
   const keys=[...new Set([...Object.keys(left),...Object.keys(right)])]
   if(!Array.isArray(left))keys.sort()
   for(const key of keys){
    const field=Array.isArray(left)?path+'['+key+']':path?path+'.'+key:key
    walk(Object.hasOwn(left,key)?Reflect.get(left,key):undefined,Object.hasOwn(right,key)?Reflect.get(right,key):undefined,field,depth+1)
    if(truncated)break
   }
   return
  }
  if(changes.length===25){truncated=true;return}
  changes.push({path:path||'Record',local:preview(left),remote:preview(right)})
 }
 walk(local,remote,'',0)
 return {changes,truncated}
}
