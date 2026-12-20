// Run from a trusted operator workstation, not the browser or public CI.
import {readFile,writeFile,stat} from 'node:fs/promises'
import {verifyNativeRoofCapture} from '../packages/jobs/native-roof-pilot.ts'
import {runSam3Pilot,parseRoofOutlineRun} from '../packages/jobs/ai-outline.ts'
async function main(){
 const [a,b,c,d,...extra]=process.argv.slice(2)
 const offline=a==='--preflight'
 const [imagePath,manifestPath,outputPath]=offline?[b,c,d]:[a,b,c]
 if(!imagePath||!manifestPath||!outputPath||extra.length||(!offline&&d!=='--send'))throw Error('Use --preflight image.png manifest.json receipt.json, or image.png manifest.json result.json --send.')
 if((await stat(imagePath)).size>10000000||(await stat(manifestPath)).size>10000)throw Error('Input exceeds pilot limit.')
 const image=await readFile(imagePath),manifest=JSON.parse(await readFile(manifestPath,'utf8'))
 const receipt=await verifyNativeRoofCapture(Uint8Array.from(image).buffer,manifest)
 const {imageSha256,widthPx,heightPx,calibration}=receipt
 if(offline){
  await writeFile(outputPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600})
  console.log('Offline preflight saved. No upload or inference.')
  return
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
