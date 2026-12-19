export function comparePlanLength(planMm:number,fieldMm:number,toleranceMm:number){
 if(![planMm,fieldMm,toleranceMm].every(Number.isSafeInteger)||planMm<=0||fieldMm<=0||toleranceMm<0){
  throw Error('Use positive whole millimetres and a non-negative tolerance.')
 }
 const differenceMm=fieldMm-planMm
 return {differenceMm,exceeds:Math.abs(differenceMm)>toleranceMm}
}
