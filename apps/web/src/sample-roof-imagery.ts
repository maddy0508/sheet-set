/** Local synthetic raster provider. No transport, property coordinates or inference. */
export const sampleIds=['a','b'] as const
export type SampleId=typeof sampleIds[number]
export async function loadSampleRoof(id:SampleId):Promise<File>{
 const canvas=document.createElement('canvas')
 canvas.width=200;canvas.height=100
 const ctx=canvas.getContext('2d')
 if(!ctx)throw Error('Sample raster renderer unavailable.')
 ctx.fillStyle=id==='a'?'#364856':'#423c4c';ctx.fillRect(0,0,200,100)
 ctx.strokeStyle='#93aab8'
 for(let x=5;x<200;x+=10){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,100);ctx.stroke()}
 ctx.strokeStyle='#ead6a2';ctx.strokeRect(1,1,198,98)
 ctx.beginPath();ctx.moveTo(0,50);ctx.lineTo(200,50);ctx.stroke()
 ctx.fillStyle='#fff';ctx.font='10px sans-serif';ctx.fillText('SYNTHETIC ROOF '+id.toUpperCase(),8,18)
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(Error('Sample raster unavailable.')),'image/png'))
 return new File([blob],'synthetic-roof-'+id+'-v1.png',{type:'image/png'})
}
