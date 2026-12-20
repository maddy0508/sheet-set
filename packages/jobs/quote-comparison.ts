import type {QuoteSnapshot} from './commercial.ts'
import type {EstimateLine,EstimateRevision} from './estimate.ts'

type LineChange={before:EstimateLine|null;after:EstimateLine|null}
function lineKey(line:EstimateLine){
 return JSON.stringify([line.source,line.chargeKind,line.unit,line.description])
}
function sameAmounts(a:EstimateLine,b:EstimateLine){
 return a.quantityMm===b.quantityMm&&a.quantity===b.quantity&&a.unitRateCents===b.unitRateCents&&a.amountCents===b.amountCents
}

export function compareQuoteDraft(previous:QuoteSnapshot,current:EstimateRevision,scope:string){
 const groups=new Map<string,{before:EstimateLine[];after:EstimateLine[]}>()
 for(const side of ['before','after'] as const){
  for(const line of (side==='before'?previous.estimate:current).lines){
   const key=lineKey(line), group=groups.get(key)??{before:[],after:[]}
   group[side].push(line);groups.set(key,group)
  }
 }
 const lines:LineChange[]=[]
 for(const {before,after} of groups.values()){
  const remaining=[...after],unmatched:EstimateLine[]=[]
  for(const line of before){
   const index=remaining.findIndex(next=>sameAmounts(line,next))
   if(index<0)unmatched.push(line)
   else remaining.splice(index,1)
  }
  // Repeated labels have no stable row ID. Do not guess which repeated line changed.
  if(unmatched.length===1&&remaining.length===1)lines.push({before:unmatched[0]!,after:remaining[0]!})
  else {
   for(const line of unmatched)lines.push({before:line,after:null})
   for(const line of remaining)lines.push({before:null,after:line})
  }
 }
 return {lines,scopeChanged:previous.scope!==scope.trim(),totalDeltaCents:current.totalCents-previous.estimate.totalCents}
}
