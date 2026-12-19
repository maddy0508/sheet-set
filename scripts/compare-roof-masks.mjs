import {readFile} from 'node:fs/promises'
import {evaluatePair} from '../packages/jobs/vision-evaluation.ts'
const {sites,baseline,candidate}=JSON.parse(await readFile(process.argv[2],'utf8'))
const result=evaluatePair(sites,baseline,candidate)
console.log(JSON.stringify(result,null,2))
if(result.regressions.length)process.exitCode=1
