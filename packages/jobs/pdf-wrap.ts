// Wrap a single logical line at word boundaries. Split only tokens that cannot
// fit a whole line, using code points rather than splitting surrogate pairs.
export function wrapPdfLine(line:string,maxWidth:number,measure:(value:string)=>number):string[]{
 const result:string[]=[]
 let part=''
 for(const word of line.trim().split(/\s+/u).filter(Boolean)){
  const joined=part?part+' '+word:word
  if(measure(joined)<=maxWidth){part=joined;continue}
  if(part){result.push(part);part=''}
  if(measure(word)<=maxWidth){part=word;continue}
  for(const ch of word){
   if(part&&measure(part+ch)>maxWidth){result.push(part);part=''}
   part+=ch
  }
 }
 if(part||!result.length)result.push(part)
 return result
}
