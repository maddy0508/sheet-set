import type {PointMm} from '../../../packages/jobs/roof-geometry.ts'
import type {annotationMarksForRoof} from '../../../packages/jobs/roof-annotation-render.ts'
type Marks=ReturnType<typeof annotationMarksForRoof>

// Same screen transform as the editable plan. No pointer handlers or quantity changes.
export function RoofAnnotationOverlay({marks,screen}:{marks:Marks;screen:(p:PointMm)=>PointMm}){
 return <g role="group" aria-label="Draft feature annotations" pointerEvents="none">
  {marks.filter(mark=>mark.plot).map(mark=>{
   const points=mark.points.map(screen),a=points[0]!
   const label=mark.ref+' '+mark.code+' r'+mark.source.revision
   const props={points:points.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#fff',strokeWidth:2,strokeDasharray:mark.dash.length?mark.dash.join(' '):undefined}
   return <g key={mark.ref} role="img" aria-label={mark.label+'; '+mark.text+'; source revision '+mark.source.revision}>
    <title>{mark.label+' · '+mark.text+' · source revision '+mark.source.revision}</title>
    {mark.kind==='skylight'?(points.length===1?<circle cx={a.x} cy={a.y} r={4} fill={props.fill} stroke={props.stroke} strokeWidth={props.strokeWidth} strokeDasharray={props.strokeDasharray}/>:<polygon {...props}/>):<polyline {...props}/>}
    <text x={a.x+(a.x>220?-3:3)} y={a.y-5} textAnchor={a.x>220?'end':'start'} fill="#fff" stroke="#102028" strokeWidth="2" paintOrder="stroke" fontSize="10">{label}</text>
   </g>
  })}
 </g>
}
export function RoofAnnotationLegend({marks}:{marks:Marks}){
 return <section aria-label="Annotation legend">
  <p className="muted">Draft annotations only. Not measurement or manufacturing approval.</p>
  <ul className="annotation-legend">{marks.map(mark=><li key={mark.ref}>
   <strong>{mark.ref} · {mark.kind} · {mark.text}</strong> — source revision {mark.source.revision}: {mark.label}{!mark.plot?' (not plotted)':''}
  </li>)}</ul>
 </section>
}
