// Offline manifest preflight only. Declared rights/metadata are not a licence
// verification, proof of physical grouping or permission to send any imagery.
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

const permissions=['display','crop','storeOriginal','cache','commercialInference','evaluation',
 'uploadToRoboflow','train','retainLabels','commercialDerivedGeometry']
const groupFields=['siteId','blockId','captureGroupId','overlapGroupId','sha256']
const nonempty=value=>typeof value==='string'&&value.trim().length>0
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value

export function validateRoofAiManifest(data,asOf=new Date().toISOString().slice(0,10)){
 const issues=[],splitCounts={train:0,valid:0,test:0,blind:0}
 const syntheticOnly=data?.syntheticOnly===true
 const report=()=>({ok:issues.length===0,syntheticOnly,issues,splitCounts})
 if(!validDate(asOf))throw Error('Invalid review date.')
 if(typeof data?.syntheticOnly!=='boolean'||!Array.isArray(data.assets)||!data.assets.length){
  issues.push('Manifest requires explicit syntheticOnly and nonempty assets.')
  return report()
 }
 const seenIds=new Set(),membership=new Map()
 for(const [index,a] of data.assets.entries()){
  const label='asset['+index+']'
  if(!a||typeof a!=='object'||Array.isArray(a)){issues.push(label+' is not an object.');continue}
  if(!nonempty(a.id)||seenIds.has(a.id.trim()))issues.push(label+' id missing or duplicated.')
  else seenIds.add(a.id.trim())
  if(typeof a.sha256!=='string'||!/^[a-f0-9]{64}$/.test(a.sha256))issues.push(label+' SHA-256 missing or invalid.')
  const validSplit=typeof a.split==='string'&&Object.hasOwn(splitCounts,a.split)
  if(!validSplit)issues.push(label+' invalid split.')
  else splitCounts[a.split]++
  if(![a.source,a.termsReference,a.rightsReviewer].every(nonempty))
   issues.push(label+' missing provenance/terms/reviewer.')
  if((a.source==='synthetic-original')!==syntheticOnly)issues.push(label+' synthetic/real mode mismatch.')
  if(!syntheticOnly){
   if(!nonempty(a.sourceAssetId)||!validDate(a.capturedOn)||a.capturedOn>asOf||
      !nonempty(a.crs)||!Number.isFinite(a.gsdMm)||a.gsdMm<=0)
    issues.push(label+' missing or invalid exact asset ID, capture date, CRS or GSD.')
   if(!validDate(a.rightsReviewedOn)||a.rightsReviewedOn>asOf||
      (a.rightsExpiresOn!==null&&(!validDate(a.rightsExpiresOn)||a.rightsExpiresOn<asOf||
        a.rightsExpiresOn<a.rightsReviewedOn)))
    issues.push(label+' missing or invalid rights review/expiry date, or rights expired.')
  }
  for(const permission of permissions){
   if(a.rights?.[permission]!==true)issues.push(label+' '+permission+' NOT CLEARED (unknown/denied).')
  }
  for(const field of groupFields){
   if(!nonempty(a[field])){issues.push(label+' missing '+field+'.');continue}
   if(!validSplit)continue
   const key=field+':'+a[field].trim()
   if(membership.has(key)&&membership.get(key)!==a.split)
    issues.push(label+' '+field+' crosses split '+membership.get(key)+' -> '+a.split+'.')
   else membership.set(key,a.split)
  }
  if(['valid','test','blind'].includes(a.split)&&!nonempty(a.independentTruthReference))
   issues.push(label+' missing independently reviewed evaluation truth reference.')
 }
 for(const [split,count] of Object.entries(splitCounts)){
  if(!count)issues.push('Missing '+split+' split.')
 }
 return report()
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=process.argv[2]
 if(!file)throw Error('Usage: node scripts/validate-roof-ai-dataset.mjs <manifest.json>')
 const result=validateRoofAiManifest(JSON.parse(await readFile(file,'utf8')))
 console.log(JSON.stringify(result,null,2))
 if(!result.ok)process.exitCode=1
}
