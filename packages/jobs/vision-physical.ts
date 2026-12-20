// Squared Euclidean distance to raster boundary pixel centres, not a
// continuous boundary, pitch estimate or manufacturing measurement.
export const MAX_EVALUATED_PIXELS=4_194_304
export type PhysicalMaskError = {
 boundaryPixelHausdorffMm:number
 signedAreaErrorMm2:number
 absoluteRelativeAreaError:number
}
export function validatePhysicalGrid(width:number,height:number,gsdMm:number){
 const area=width*height, pixelArea=gsdMm*gsdMm
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>8192||height>8192||
    !Number.isSafeInteger(area)||area>MAX_EVALUATED_PIXELS||
    !Number.isSafeInteger(gsdMm)||gsdMm<1||!Number.isSafeInteger(area*pixelArea))
  throw Error('Invalid or unsupported physical benchmark raster grid and ground scale.')
}
function boundary(pixels:readonly number[],width:number,height:number){
 const mask=new Set(pixels)
 if(!mask.size||mask.size!==pixels.length||pixels.some(p=>!Number.isSafeInteger(p)||p<0||p>=width*height))
  throw Error('Invalid physical benchmark mask.')
 return pixels.filter(p=>p%width===0||p%width===width-1||p<width||p>=width*(height-1)||
  !mask.has(p-1)||!mask.has(p+1)||!mask.has(p-width)||!mask.has(p+width))
}
export function physicalMaskError(truth:readonly number[],predicted:readonly number[],width:number,height:number,gsdMm:number):PhysicalMaskError {
 validatePhysicalGrid(width,height,gsdMm)
 const a=boundary(truth,width,height),b=boundary(predicted,width,height)
 const field=new Float64Array(width*height)
 const n=Math.max(width,height)
 // Avoid huge one-dimensional allocation on a very narrow image. Bound each
 // axis as well as total area before allocating the scanline buffers.
 const locations=new Int32Array(n)
 const cuts=new Float64Array(n+1)
 const costs=new Float64Array(n)
 function sweep(start:number,stride:number,count:number){
  let last=-1
  // Lower envelope of the finite squared-distance parabolas in this scanline.
  for(let i=0;i<count;i++){
   const value=field[start+i*stride]!
   if(!Number.isFinite(value))continue
   let cut=-Infinity
   while(last>=0){
    const p=locations[last]!
    cut=(value-costs[last]!+(i-p)*(i+p))/(2*(i-p))
    if(cut>cuts[last]!)break
    last--
   }
   last++;locations[last]=i;costs[last]=value;cuts[last]=last===0?-Infinity:cut;cuts[last+1]=Infinity
  }
  if(last<0)return
  let seg=0
  for(let i=0;i<count;i++){
   while(cuts[seg+1]!<i)seg++
   const distance=i-locations[seg]!
   field[start+i*stride]=costs[seg]!+distance*distance
  }
 }
 function directed(from:number[],to:number[]){
  field.fill(Infinity)
  for(const p of to)field[p]=0
  for(let y=0;y<height;y++)sweep(y*width,1,width)
  for(let x=0;x<width;x++)sweep(x,width,height)
  let max=0
  for(const p of from)max=Math.max(max,field[p]!)
  return max
 }
 return {
  boundaryPixelHausdorffMm:Math.sqrt(Math.max(directed(a,b),directed(b,a)))*gsdMm,
  signedAreaErrorMm2:(predicted.length-truth.length)*gsdMm*gsdMm,
  absoluteRelativeAreaError:Math.abs(predicted.length-truth.length)/truth.length,
 }
}
