export type LengthInput={runMm:number;runKind:'plan'|'slope';pitchCentidegrees:number|null;overhangMm:number;overhangKind:'along-slope'|'horizontal'}
function mm(value:number,label:string,allowZero=false){if(!Number.isSafeInteger(value)||value<(allowZero?0:1)||value>1000000)throw Error(label+' must be whole millimetres within range.');return value}
export function slopeFactor(pitchCentidegrees:number):number{
 if(!Number.isInteger(pitchCentidegrees)||pitchCentidegrees<0||pitchCentidegrees>=9000)throw Error('Known pitch from 0 to 89.99 degrees required.')
 return 1/Math.cos(pitchCentidegrees*Math.PI/18000)
}
export function sheetLength(input:LengthInput):number{
 const {runKind,overhangKind,pitchCentidegrees}=input
 if(!['plan','slope'].includes(runKind)||!['along-slope','horizontal'].includes(overhangKind))throw Error('Explicit length conventions required.')
 const run=mm(input.runMm,'Run'),overhang=mm(input.overhangMm,'Overhang',true)
 const needsPitch=runKind==='plan'||(overhangKind==='horizontal'&&overhang>0)
 if(needsPitch&&pitchCentidegrees===null)throw Error('Known pitch required for horizontal conversion.')
 const factor=pitchCentidegrees===null?1:slopeFactor(pitchCentidegrees)
 return Math.round(run*(runKind==='plan'?factor:1)+overhang*(overhangKind==='horizontal'?factor:1))
}
export function rectangularTakeoff(input:LengthInput&{widthMm:number;coverWidthMm:number}){
 const sheetCount=Math.ceil(mm(input.widthMm,'Roof width')/mm(input.coverWidthMm,'Effective cover width'))
 const sheetLengthMm=sheetLength(input)
 const totalSheetLengthMm=sheetCount*sheetLengthMm
 if(!Number.isSafeInteger(totalSheetLengthMm))throw Error('Takeoff exceeds safe calculation range.')
 return {sheetCount,sheetLengthMm,totalSheetLengthMm}
}
export function cappingLength(trueLengthsMm:readonly number[],allowanceBasisPoints:number){
 if(trueLengthsMm.length<1||trueLengthsMm.length>1000)throw Error('Enter one or more measured capping runs.')
 if(!Number.isInteger(allowanceBasisPoints)||allowanceBasisPoints<0||allowanceBasisPoints>10000)throw Error('Allowance must be 0–100 percent.')
 const sum=trueLengthsMm.reduce((s,v)=>s+mm(v,'True capping length'),0)
 return Math.round(sum*(10000+allowanceBasisPoints)/10000)
}

// Angles are persisted in centidegrees. Never feed displayed factors back into calculations.
function fromRadians(radians:number){
 const pitch=Math.round(radians*18000/Math.PI)
 slopeFactor(pitch)
 return pitch
}
export function pitchFromRise(riseMm:number,runMm:number){
 return fromRadians(Math.atan2(mm(riseMm,'Rise',true),mm(runMm,'Horizontal run')))
}
export function pitchFromFactor(factor:number){
 if(!Number.isFinite(factor)||factor<1)throw Error('Slope factor must be at least 1.')
 return fromRadians(Math.acos(1/factor))
}
export function pitchMetrics(pitch:number,runMm:number,limits?:{minimum:number;maximum:number}){
 const factor=slopeFactor(pitch)
 if(limits){
  slopeFactor(limits.minimum)
  slopeFactor(limits.maximum)
  if(pitch<limits.minimum||pitch>limits.maximum)throw Error('Pitch is outside the configured profile range.')
 }
 const run=mm(runMm,'Horizontal run')
 return {factor,riseMm:Math.round(run*Math.tan(pitch*Math.PI/18000)),lengthMm:Math.round(run*factor)}
}
