import {PDFDocument,PageSizes,StandardFonts,rgb} from 'pdf-lib'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {ImageEvidence} from './image-trace.ts'
import {annotationMarksForRoof} from './roof-annotation-render.ts'
import type {RoofAnnotationView} from './roof-annotation-render.ts'
import {measureRoof} from './roof-model.ts'
const pt=72/25.4
const drawingWidth=480,drawingHeight=270
const metres=(mm2:number)=>(mm2/1e6).toFixed(2)
const ink=rgb(.08,.16,.2),muted=rgb(.28,.34,.38)
export function roofPlanScale(widthMm:number,heightMm:number){
 const required=Math.max(1,widthMm*pt/drawingWidth,heightMm*pt/drawingHeight)
 const magnitude=10**Math.floor(Math.log10(required))
 const denominator=[1,2,5,10].map(n=>n*magnitude).find(n=>n>=required)!
 const pointsPerMm=pt/denominator,maxBar=120/pointsPerMm,barMagnitude=10**Math.floor(Math.log10(maxBar))
 const barMm=[5,2,1,.5].map(n=>n*barMagnitude).find(n=>n<=maxBar)!
 return {denominator,pointsPerMm,barMm}
}
export async function renderDraftRoofPlan(row:RoofMeasurementRevision,image?:Pick<ImageEvidence,'id'|'jobId'|'sourceName'|'capture'|'micrometresPerPixel'>,annotations?:RoofAnnotationView):Promise<Uint8Array>{
 const planes=row.planes??[{vertices:row.vertices,pitchCentidegrees:row.pitchCentidegrees}]
 const marks=annotations?annotationMarksForRoof(row,annotations):[]
 const total=measureRoof(planes)
 const all=planes.flatMap(p=>p.vertices)
 const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x)),minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y))
 const scale=roofPlanScale(maxX-minX,maxY-minY)
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold)
 pdf.setTitle('Sheet Set draft roof plan r'+row.revision)
 pdf.setSubject('Saved measurement '+row.id+' | source '+row.source+' | draft only')
 pdf.setCreationDate(new Date(row.createdAt));pdf.setModificationDate(new Date(row.createdAt))
 let page=pdf.addPage(PageSizes.A4),pageNumber=1
 const text=(value:string,x:number,y:number,size=10,heavy=false)=>page.drawText(value,{x,y,size,font:heavy?bold:font,color:ink})
 function header(){
  text('DRAFT ROOF PLAN - NOT FOR MANUFACTURE',36,802,15,true)
  text('Revision '+row.revision+' | '+row.source+' | local XY millimetres',36,781,11,true)
  text('Measurement '+row.id,36,765,9)
  text('Job '+row.jobId+' | Saved '+row.createdAt,36,751,8)
  if(row.imageEvidenceId)text('Image '+row.imageEvidenceId+(row.aiOutline?' | AI candidate '+(row.aiOutline.candidateIndex+1)+' retained':''),36,738,9)
  else if(row.proposalJson){
   const name='Model source: '+(row.proposalSource??'Original model').replace(/[^ -~]/g,'?').slice(0,500)
   let cut=name.length
   while(cut>0&&font.widthOfTextAtSize(name.slice(0,cut)+(cut<name.length?'...':''),9)>page.getWidth()-72)cut--
   text(name.slice(0,cut)+(cut<name.length?'...':''),36,738,9)
  }
  else text('Source: manual field geometry',36,738,9)
  text('Draft only - no measurement release or manufacturing approval is represented.',36,724,9)
  if(row.imageEvidenceId){
   const source=image?.id===row.imageEvidenceId&&image.jobId===row.jobId
    ?'Source: '+image.sourceName+' | '+(image.capture?.capturedOn??'date unknown')+' | '+image.micrometresPerPixel/1000+' mm/px'
    :'Source image unavailable; evidence reference retained'
   const value=source.replace(/[^ -~]/g,'?')
   let count=value.length
   while(count>0&&font.widthOfTextAtSize(value.slice(0,count)+(count<value.length?'...':''),8)>page.getWidth()-72)count--
   text(value.slice(0,count)+(count<value.length?'...':''),36,713,8)
  }
  text('Sheet Set | Saved revision '+row.revision+' | Page '+pageNumber,36,24,9)
 }
 header()
 text('Plan '+metres(total.planAreaMm2)+' m2 | Sloped '+(total.surfaceAreaMm2===null?'unknown (pitch required)':metres(total.surfaceAreaMm2)+' m2'),36,702,12,true)
 text('Extent '+(maxX-minX)+' x '+(maxY-minY)+' mm | Exterior '+total.exteriorPerimeterMm+' mm | Shared '+total.sharedEdgeLengthMm+' mm',36,686,9)
 // The same metric transform is used on both axes and for the scale bar.
 const x=(v:number)=>(page.getWidth()-(maxX-minX)*scale.pointsPerMm)/2+(v-minX)*scale.pointsPerMm
 const y=(v:number)=>375+(drawingHeight-(maxY-minY)*scale.pointsPerMm)/2+(v-minY)*scale.pointsPerMm
 for(const edge of total.edges)page.drawLine({start:{x:x(edge.a.x),y:y(edge.a.y)},end:{x:x(edge.b.x),y:y(edge.b.y)},thickness:edge.planes.length>1?1:1.5,color:edge.planes.length>1?muted:ink,...(edge.planes.length>1?{dashArray:[4,3]}:{})})
 for(const [i,p] of planes.entries()){
  const centre=p.vertices.reduce((sum,v)=>({x:sum.x+v.x/p.vertices.length,y:sum.y+v.y/p.vertices.length}),{x:0,y:0})
  const label='P'+(i+1)
  text(label,x(centre.x)-bold.widthOfTextAtSize(label,9)/2,y(centre.y),9,true)
 }
 const plotted=new Set<string>()
 for(const mark of marks){
  if(!mark.plot||mark.points.some(p=>p.x<minX||p.x>maxX||p.y<minY||p.y>maxY))continue
  if(mark.kind==='skylight'&&mark.points.length===1){
   const a=mark.points[0]!
   page.drawCircle({x:x(a.x),y:y(a.y),size:2.5,borderColor:muted,borderWidth:1.4})
  }
  const count=mark.kind==='skylight'&&mark.points.length===1?0:mark.kind==='skylight'?mark.points.length:mark.points.length-1
  for(let j=0;j<count;j++){
   const a=mark.points[j]!,b=mark.points[(j+1)%mark.points.length]!
   page.drawLine({start:{x:x(a.x),y:y(a.y)},end:{x:x(b.x),y:y(b.y)},color:muted,thickness:1.4,...(mark.dash.length?{dashArray:[...mark.dash]}:{})})
  }
  const a=mark.points[0]!,label=mark.ref+' '+mark.code+' r'+mark.source.revision
  text(label,Math.min(x(a.x)+3,page.getWidth()-36-font.widthOfTextAtSize(label,8)),y(a.y)+3,8,true)
  plotted.add(mark.ref)
 }
 const barX=36,barY=346,barWidth=scale.barMm*scale.pointsPerMm
 page.drawLine({start:{x:barX,y:barY},end:{x:barX+barWidth,y:barY},thickness:2,color:ink})
 for(const bx of [barX,barX+barWidth])page.drawLine({start:{x:bx,y:barY-4},end:{x:bx,y:barY+4},thickness:1,color:ink})
 text('0',barX,332,9);text(scale.barMm+' mm',barX+barWidth,332,9)
 text('Scale 1:'+scale.denominator+' at actual A4 size (100%). Bar must measure '+scale.barMm/scale.denominator+' mm on paper.',36,315,9)
 text('Solid: exterior | dashed: shared plan edge | P: plane reference',36,301,9)
 let cursor=278
 function line(value:string,heavy=false){
  if(cursor<49){page=pdf.addPage(PageSizes.A4);pageNumber++;header();cursor=700}
  text(value,36,cursor,10,heavy);cursor-=15
 }
 if(annotations){
  line('Draft annotations - selected revision '+row.revision,true)
  if(!marks.length)line('No annotations saved for this revision.')
  for(const mark of marks){
   line(mark.ref+' '+mark.kind+' | '+mark.text+' | Source revision '+mark.source.revision+(plotted.has(mark.ref)?'':' | Not plotted'))
   let label='Label: '+mark.label.replace(/[^ -~]/g,'?')
   while(label.length){
    let end=label.length
    while(end>1&&font.widthOfTextAtSize(label.slice(0,end),10)>page.getWidth()-72)end--
    line(label.slice(0,end));label=label.slice(end)
   }
  }
 }
 line('Horizontal boundary dimensions (mm)',true)
 if(row.topologyEdit)line('Topology edit from revision '+row.topologyEdit.sourceRevision+': '+row.topologyEdit.operations.length+' recorded operation(s)')
 for(const [i,p] of planes.entries()){
  const measurement=total.measurements[i]!
  line('P'+(i+1)+' | '+metres(measurement.planAreaMm2)+' m2 plan | Pitch '+(p.pitchCentidegrees===null?'unknown':p.pitchCentidegrees/100+' deg'),true)
  for(const [j,a] of p.vertices.entries()){
   const b=p.vertices[(j+1)%p.vertices.length]!
   line('P'+(i+1)+' E'+(j+1)+': ('+a.x+', '+a.y+') to ('+b.x+', '+b.y+') = '+measurement.edgeLengthsMm[j]+' mm')
  }
 }
 return pdf.save()
}
