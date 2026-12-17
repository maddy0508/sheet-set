import {useState} from 'react'
import {parsePitch} from '../../../packages/jobs/roof-geometry.ts'
import {rectangularTakeoff,cappingLength} from '../../../packages/jobs/roof-rules.ts'
import type {LengthInput} from '../../../packages/jobs/roof-rules.ts'
export function DraftTakeoff(){
 const [width,setWidth]=useState(''),[cover,setCover]=useState(''),[run,setRun]=useState(''),[pitch,setPitch]=useState(''),[overhang,setOverhang]=useState('50')
 const [runKind,setRunKind]=useState<LengthInput['runKind']>('plan'),[overhangKind,setOverhangKind]=useState<LengthInput['overhangKind']>('along-slope')
 const [runs,setRuns]=useState(''),[allowance,setAllowance]=useState('5')
 let estimate:ReturnType<typeof rectangularTakeoff>|null=null,cap:number|null=null,error='',capError=''
 try{if(width&&cover&&run&&overhang)estimate=rectangularTakeoff({widthMm:Number(width),coverWidthMm:Number(cover),runMm:Number(run),runKind,pitchCentidegrees:parsePitch(pitch),overhangMm:Number(overhang),overhangKind})}catch(e){error=e instanceof Error?e.message:'Invalid dimensions'}
 try{if(runs.trim()&&allowance.trim()){if(!/^\d+(?:\s*,\s*\d+)*$/.test(runs.trim())||!/^\d+(?:\.\d{1,2})?$/.test(allowance.trim()))throw Error('Enter comma-separated true lengths and a percentage with up to two decimals.');cap=cappingLength(runs.split(',').map(Number),Math.round(Number(allowance)*100))}}catch(e){capError=e instanceof Error?e.message:'Invalid capping inputs'}
 return <details className="draft-takeoff"><summary>Draft rectangular sheet takeoff & capping</summary>
  <p>Independent calculator for a rectangular plane only. Values are not saved, not linked to the roof geometry, and not for manufacture. Confirm actual effective cover width, pitch and overhang before using results.</p>
  <div className="field"><label htmlFor="takeoff-width">Width across sheets (mm)</label><input id="takeoff-width" inputMode="numeric" value={width} onChange={e=>setWidth(e.target.value)}/></div>
  <div className="field"><label htmlFor="takeoff-cover">Effective cover width (mm)</label><input id="takeoff-cover" inputMode="numeric" value={cover} onChange={e=>setCover(e.target.value)}/></div>
  <div className="field"><label htmlFor="takeoff-run">Ridge-to-fascia run (mm)</label><input id="takeoff-run" inputMode="numeric" value={run} onChange={e=>setRun(e.target.value)}/></div>
  <label htmlFor="run-kind">Run type</label><select id="run-kind" value={runKind} onChange={e=>setRunKind(e.target.value as LengthInput['runKind'])}><option value="plan">Horizontal plan run</option><option value="slope">Measured slope length</option></select>
  <div className="field"><label htmlFor="takeoff-pitch">Takeoff pitch (degrees)</label><input id="takeoff-pitch" value={pitch} inputMode="decimal" onChange={e=>setPitch(e.target.value)}/></div>
  <div className="field"><label htmlFor="takeoff-overhang">Overhang (mm)</label><input id="takeoff-overhang" value={overhang} inputMode="numeric" onChange={e=>setOverhang(e.target.value)}/></div>
  <label htmlFor="overhang-kind">Overhang direction</label><select id="overhang-kind" value={overhangKind} onChange={e=>setOverhangKind(e.target.value as LengthInput['overhangKind'])}><option value="along-slope">Along slope (cheat-sheet convention)</option><option value="horizontal">Horizontal projection</option></select>
  {error&&<p role="alert">{error}</p>}{estimate&&<dl><div><dt>Sheets</dt><dd>{estimate.sheetCount}</dd></div><div><dt>Sheet length</dt><dd>{estimate.sheetLengthMm} mm</dd></div><div><dt>Total sheet length</dt><dd>{estimate.totalSheetLengthMm} mm</dd></div></dl>}
  <h3>Capping measured true runs</h3><div className="field"><label htmlFor="cap-runs">True run lengths (mm, comma-separated)</label><input id="cap-runs" value={runs} onChange={e=>setRuns(e.target.value)}/></div><div className="field"><label htmlFor="cap-allowance">Lap allowance (%)</label><input id="cap-allowance" value={allowance} inputMode="decimal" onChange={e=>setAllowance(e.target.value)}/></div>
  {capError&&<p role="alert">{capError}</p>}{cap!==null&&<p>Total allowance-adjusted capping: {cap} mm</p>}
 </details>
}
