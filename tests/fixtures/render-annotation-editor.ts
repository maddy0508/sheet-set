import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import type {RoofMeasurementRevision} from '../../packages/jobs/roof-geometry.ts'
import type {RoofAnnotationView} from '../../packages/jobs/roof-annotation-render.ts'

export async function renderAnnotationEditor(roof:RoofMeasurementRevision,view:RoofAnnotationView,historical=false){
 const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false},appType:'custom'})
 try{
  const {RoofPlanEditor}=await server.ssrLoadModule('/apps/web/src/roof-plan-editor.tsx')
  return renderToStaticMarkup(createElement(RoofPlanEditor,{
   rows:(roof.planes??[{vertices:roof.vertices}]).map(p=>p.vertices),selected:0,onSelect:()=>{},onChange:()=>{},
   totals:roof.roofTotals,invalid:false,disabled:false,pitch:'45',onGesture:()=>{},annotations:{roof,view,historical}
  }))
 }finally{await server.close()}
}
