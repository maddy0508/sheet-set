import {handleRoofOutline} from './handler.ts'
import {runSam3Pilot} from '../../../packages/jobs/ai-outline.ts'
Deno.serve(req=>handleRoofOutline(req,{projectUrl:Deno.env.get('SUPABASE_URL')??'',anonKey:Deno.env.get('SUPABASE_ANON_KEY')??'',apiKey:Deno.env.get('ROBOFLOW_API_KEY')??'',request:fetch,infer:runSam3Pilot}))
