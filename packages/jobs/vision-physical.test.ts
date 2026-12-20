import {test} from 'node:test'
import assert from 'node:assert/strict'
import {physicalMaskError} from './vision-physical.ts'
const rect=(l:number,t:number,r:number,b:number,width=240)=>
 Array.from({length:(r-l)*(b-t)},(_,i)=>(t+Math.floor(i/(r-l)))*width+l+i%(r-l))
const truth=rect(20,20,220,140)
for(const [name,mask,mm,area,relative] of [
 ['exact',truth,0,0,0],
 ['shift',rect(22,20,222,140),100,0,0],
 ['oversize',rect(20,20,224,140),200,1_200_000,.02],
 ['undersize',rect(20,20,216,140),200,-1_200_000,.02],
] as const)test('shared physical error oracle: '+name,()=>assert.deepEqual(physicalMaskError(truth,mask,240,160,50),{
 boundaryPixelHausdorffMm:mm,signedAreaErrorMm2:area,absoluteRelativeAreaError:relative,
}))
test('physical evaluation refuses invalid scale, repeated/invalid pixels or a grid larger than its memory budget',()=>{
 assert.throws(()=>physicalMaskError(truth,truth,240,160,0),/ground scale/)
 assert.throws(()=>physicalMaskError([0],[0,0],240,160,50),/mask/)
 assert.throws(()=>physicalMaskError([0],[38400],240,160,50),/mask/)
 assert.throws(()=>physicalMaskError([0],[0],3000,3000,50),/grid/)
})
test('relative accuracy does not disappear on a large outline above the pairwise cap',()=>{
 const width=1200,height=800
 const a=rect(20,20,1120,720,width),b=rect(23,20,1123,720,width)
 assert.deepEqual(physicalMaskError(a,b,width,height,50),{
  boundaryPixelHausdorffMm:150,signedAreaErrorMm2:0,absoluteRelativeAreaError:0,
 })
})
test('scanline distance agrees with an independent brute-force boundary oracle on irregular masks',()=>{
 let seed=9
 const width=9,height=8
 function mask(){
  return Array.from({length:width*height},(_,i)=>i).filter(()=>{
   seed=(seed*16807)%2147483647
   return seed%6<3
  })
 }
 function edges(pixels:number[]){
  const have=(x:number,y:number)=>x>=0&&x<width&&y>=0&&y<height&&pixels.includes(y*width+x)
  return pixels.map(p=>[p%width,Math.floor(p/width)] as const)
   .filter(([x,y])=>!have(x-1,y)||!have(x+1,y)||!have(x,y-1)||!have(x,y+1))
 }
 function worst(a:ReturnType<typeof edges>,b:ReturnType<typeof edges>){
  return Math.max(...a.map(([x,y])=>Math.min(...b.map(([u,v])=>(x-u)**2+(y-v)**2))))
 }
 for(let k=0;k<20;k++){
  const a=mask(),b=mask(),x=edges(a),y=edges(b)
  assert.equal(physicalMaskError(a,b,width,height,50).boundaryPixelHausdorffMm,Math.sqrt(Math.max(worst(x,y),worst(y,x)))*50)
 }
})
