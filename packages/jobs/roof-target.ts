import type {PointMm} from './roof-geometry.ts'

// Inputs are whole image pixels, not projected distances or a geocoded roof.
export function classifyRoofTarget(point:PointMm,candidates:readonly {pixels:readonly PointMm[]}[]):
 {kind:'match';index:number}|{kind:'none'|'ambiguous'}{
 let match:number|undefined
 for(const [i,{pixels}] of candidates.entries()){
  let inside=false
  for(let j=0;j<pixels.length;j++){
   const a=pixels[j]!,b=pixels[(j+1)%pixels.length]!
   const cross=(b.x-a.x)*(point.y-a.y)-(b.y-a.y)*(point.x-a.x)
   if(cross===0&&point.x>=Math.min(a.x,b.x)&&point.x<=Math.max(a.x,b.x)&&
    point.y>=Math.min(a.y,b.y)&&point.y<=Math.max(a.y,b.y))return {kind:'ambiguous'}
   if((a.y>point.y)!==(b.y>point.y)&&point.x<a.x+(b.x-a.x)*(point.y-a.y)/(b.y-a.y))inside=!inside
  }
  if(inside){
   if(match!==undefined)return {kind:'ambiguous'}
   match=i
  }
 }
 return match===undefined?{kind:'none'}:{kind:'match',index:match}
}
