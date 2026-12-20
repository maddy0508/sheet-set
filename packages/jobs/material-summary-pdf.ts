import {PDFDocument,PageSizes,StandardFonts,rgb} from 'pdf-lib'
import {materialSummary} from './material-summary.ts'
import {wrapPdfLine} from './pdf-wrap.ts'
import type {RoofMeasurementRevision} from './roof-geometry.ts'
import type {TakeoffRevision} from './roof-takeoff.ts'

// The only source of printable quantities is the existing reproducible saved summary.
export async function renderMaterialSummaryPdf(roof:RoofMeasurementRevision,draft:TakeoffRevision):Promise<Uint8Array>{
 const [, ...summary]=materialSummary(roof,draft).trimEnd().split('\n')
 const pdf=await PDFDocument.create()
 pdf.setTitle('Sheet Set draft material summary r'+draft.revision)
 pdf.setSubject('Takeoff '+draft.id+' | Measurement '+roof.id+' | Not for manufacture')
 pdf.setCreationDate(new Date(draft.createdAt));pdf.setModificationDate(new Date(draft.createdAt))
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold)
 const ink=rgb(.09,.17,.21),notice=rgb(.43,.19,.10),margin=36,size=10,leading=14
 const [width,height]=PageSizes.A4
 let number=0
 function newPage(){
  const page=pdf.addPage(PageSizes.A4)
  page.drawText('DRAFT MATERIAL SUMMARY - NOT FOR MANUFACTURE',{x:margin,y:height-42,size:14,font:bold,color:notice})
  page.drawText('Takeoff r'+draft.revision+' / measurement r'+roof.revision+' - stock blanks only',{x:margin,y:height-61,size:10,font:regular,color:ink})
  page.drawText('Sheet Set | Draft only | Page '+(++number),{x:margin,y:25,size:9,font:regular,color:ink})
  return page
 }
 let page=newPage(),cursor=height-86
 for(const line of summary){
  const heading=/^(Whole job|Plane [0-9]+) ·/.test(line),font=heading?bold:regular
  const wrapped=wrapPdfLine(line,width-2*margin,value=>font.widthOfTextAtSize(value,size))
  // Keep a short section title beside its following data rather than at the foot.
  if(heading&&cursor-leading*(wrapped.length+1)<47){page=newPage();cursor=height-86}
  for(const item of wrapped){
   if(cursor<47){page=newPage();cursor=height-86}
   if(item)page.drawText(item,{x:margin,y:cursor,size,font,color:ink})
   cursor-=leading
  }
 }
 return pdf.save()
}
