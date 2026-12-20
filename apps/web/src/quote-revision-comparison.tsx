import type {QuoteSnapshot} from '../../../packages/jobs/commercial.ts'
import type {EstimateLine,EstimateRevision} from '../../../packages/jobs/estimate.ts'
import {compareQuoteDraft} from '../../../packages/jobs/quote-comparison.ts'

const money=(cents:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100)
function describe(line:EstimateLine|null){
 if(!line)return 'Not included'
 const quantity=line.unit==='m'?(line.quantityMm!/1000).toFixed(3):line.quantity
 return `${quantity} ${line.unit} × ${money(line.unitRateCents)} = ${money(line.amountCents)}`
}
export function QuoteRevisionComparison({previous,current,scope,blocked=false,locked=false}:{previous:QuoteSnapshot;current?:EstimateRevision;scope:string;blocked?:boolean;locked?:boolean}){
 if(!current)return null
 const change=compareQuoteDraft(previous,current,locked?previous.scope:scope)
 const delta=change.totalDeltaCents
 return <section className="panel detail" aria-label="Quote revision comparison">
  <h4>Compare with last quote</h4>
  <p>Quote revision {previous.revision} → saved draft estimate revision {current.revision}. This comparison does not change any quote, acceptance or invoice.</p>
  {locked?<p>Acceptance is already recorded. This is a read-only estimate comparison; a new quote cannot be issued here.</p>:blocked?<p>Estimate inputs have unsaved changes or need recalculating. Save the updated estimate to compare those changes before quoting.</p>:null}
  <p>Total: {money(previous.estimate.totalCents)} → {money(current.totalCents)} · {delta===0?'No total change':(delta>0?'+':'−')+money(Math.abs(delta))}</p>
  {previous.estimate.taxCents!==current.taxCents&&<p>Tax: {money(previous.estimate.taxCents)} → {money(current.taxCents)}</p>}
  {!locked&&<><p>{change.scopeChanged?(scope.trim()?'Scope changed':'Draft scope not entered'):'Scope unchanged'}</p>
  {change.scopeChanged&&<details><summary>Compare scope text</summary>
   <dl style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><dt>Last quote scope</dt><dd>{previous.scope}</dd><dt>New draft scope</dt><dd>{scope.trim()||'Not entered'}</dd></dl>
  </details>}</>}
  {change.lines.length===0?<p>No quantity or rate changes.</p>:<ul>{change.lines.map(({before,after},i)=><li key={i} style={{overflowWrap:'anywhere'}}>
   <strong>{(after??before)!.description}</strong> · {before?(after?'Changed':'Removed'):'Added'}<br/>
   Previous: {describe(before)}<br/>Draft: {describe(after)}
  </li>)}</ul>}
 </section>
}
