// Run from a trusted operator workstation, not the browser or public CI.
import {readFile,writeFile,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {validateImageCalibration} from '../packages/jobs/image-trace.ts'
import {runSam3Pilot,parseRoofOutlineRun} from '../packages/jobs/ai-outline.ts'
async function main(){
 const [imagePath,manifestPath,outputPath,send]=process.argv.slice(2)
 if(!imagePath||!manifestPath||!outputPath||send!=='--send')throw Error('Usage: node scripts/roboflow-pilot.mjs image.png manifest.json result.json --send')
 if((await stat(imagePath)).size>10000000||(await stat(manifestPath)).size>10000)throw Error('Input exceeds pilot limit.')
 const image=await readFile(imagePath),manifest=JSON.parse(await readFile(manifestPath,'utf8'))
 if(image.length<24||image.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||image.toString('ascii',12,16)!=='IHDR')throw Error('Use an original calibrated PNG for this pilot.')
 const widthPx=image.readUInt32BE(16),heightPx=image.readUInt32BE(20)
 const imageSha256=createHash('sha256').update(image).digest('hex')
 if(widthPx<1||heightPx<1||widthPx>4096||heightPx>4096||widthPx*heightPx>16000000||manifest.imageSha256!==imageSha256||manifest.commercialAiAllowed!==true||manifest.cloudUploadAllowed!==true||typeof manifest.sourceName!=='string'||!manifest.sourceName.trim()||typeof manifest.licence!=='string'||!manifest.licence.trim())throw Error('Image identity, dimensions, source or permissions invalid.')
 const calibration={...manifest,sha256:imageSha256,widthPx,heightPx,aiAllowed:true}
 validateImageCalibration(calibration)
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
