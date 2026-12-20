// Run from a trusted operator workstation, not the browser or public CI.
import {readFile,writeFile,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {parseImageCaptureMetadata,validateImageCalibration} from '../packages/jobs/image-trace.ts'
import {runSam3Pilot,parseRoofOutlineRun} from '../packages/jobs/ai-outline.ts'
async function main(){
 const [a,b,c,d,...extra]=process.argv.slice(2)
 const offline=a==='--preflight'
 const [imagePath,manifestPath,outputPath]=offline?[b,c,d]:[a,b,c]
 if(!imagePath||!manifestPath||!outputPath||extra.length||(!offline&&d!=='--send'))throw Error('Use --preflight image.png manifest.json receipt.json, or image.png manifest.json result.json --send.')
 if((await stat(imagePath)).size>10000000||(await stat(manifestPath)).size>10000)throw Error('Input exceeds pilot limit.')
 const image=await readFile(imagePath),manifest=JSON.parse(await readFile(manifestPath,'utf8'))
 if(image.length<24||image.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||image.toString('ascii',12,16)!=='IHDR')throw Error('Use an original calibrated PNG for this pilot.')
 const widthPx=image.readUInt32BE(16),heightPx=image.readUInt32BE(20)
 const imageSha256=createHash('sha256').update(image).digest('hex')
 if(widthPx<1||heightPx<1||widthPx>4096||heightPx>4096||widthPx*heightPx>16000000||manifest.imageSha256!==imageSha256||manifest.commercialAiAllowed!==true||manifest.cloudUploadAllowed!==true||typeof manifest.sourceName!=='string'||!manifest.sourceName.trim()||typeof manifest.licence!=='string'||!manifest.licence.trim())throw Error('Image identity, dimensions, source or permissions invalid.')
 const calibration={...manifest,sha256:imageSha256,widthPx,heightPx,aiAllowed:true}
 validateImageCalibration(calibration)
 const crop=manifest.nativeCrop
 if(crop!==undefined||offline){
  const {sourceSha256,permissionReference,permissionValidUntil}=manifest
  const today=new Date().toISOString().slice(0,10)
  const capture=parseImageCaptureMetadata({capturedOn:manifest.capturedOn,providerImageId:manifest.providerImageId,horizontalAccuracyMm:manifest.horizontalAccuracyMm})
  if(!crop||!(/^[a-f0-9]{64}$/).test(sourceSha256)||typeof permissionReference!=='string'||!permissionReference.trim()||
     capture.capturedOn>today||typeof permissionValidUntil!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(permissionValidUntil)||
     !Number.isFinite(Date.parse(permissionValidUntil))||new Date(permissionValidUntil).toISOString().slice(0,10)!==permissionValidUntil||
     permissionValidUntil<today)throw Error('Missing or expired crop provenance or permission.')
  const {epsg,x,y,sourceWidthPx,sourceHeightPx,sourceTransform:s,cropTransform:t}=crop
  const m=calibration.micrometresPerPixel/1000000
  const transform=(a)=>Array.isArray(a)&&a.length===6&&a.every(Number.isFinite)&&Math.abs(a[1]-m)<=1e-12&&a[2]===0&&a[4]===0&&Math.abs(a[5]+m)<=1e-12
  if(![7854,7855,28354,28355].includes(epsg)||![x,y,sourceWidthPx,sourceHeightPx].every(Number.isSafeInteger)||
     x<0||y<0||x+widthPx>sourceWidthPx||y+heightPx>sourceHeightPx||
     manifest.widthPx!==widthPx||manifest.heightPx!==heightPx||!transform(s)||!transform(t)||
     Math.abs(t[0]-(s[0]+x*s[1]))>1e-8||Math.abs(t[3]-(s[3]+y*s[5]))>1e-8)throw Error('Crop dimensions, native scale or offset do not match.')
  if(offline){
   const receipt={schemaVersion:1,status:'checked-local-package-only',imageSha256,sourceSha256,widthPx,heightPx,
    micrometresPerPixel:calibration.micrometresPerPixel,nativeCrop:crop,capture,permissionReference,permissionValidUntil}
   await writeFile(outputPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600})
   console.log('Offline preflight saved. No upload or inference.')
   return
  }
 }
 // Refuse overwrite before making a potentially billable request.
 try{await stat(outputPath);throw Error('Output already exists. Choose a new filename.')}catch(e){if(e.code!=='ENOENT')throw e}
 const response=await runSam3Pilot({imageBase64:image.toString('base64'),apiKey:process.env.ROBOFLOW_API_KEY??'',commercialAiAllowed:true,cloudUploadAllowed:true})
 const envelope={schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',imageSha256,widthPx,heightPx,createdAt:new Date().toISOString(),response}
 const raw=JSON.stringify(envelope)
 const result=parseRoofOutlineRun(raw,calibration)
 await writeFile(outputPath,raw,{flag:'wx',mode:0o600})
 console.log('Saved pilot result: '+result.candidates.length+' valid candidates; '+result.rejected+' rejected. Review in Sheet Set.')
}
main().catch(e=>{console.error('Pilot failed: '+(e instanceof Error?e.message:'Unknown error'));process.exitCode=1})
