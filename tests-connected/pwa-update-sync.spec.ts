import {expect,test} from '@playwright/test'
import {updateServer} from '../tests/fixtures/update-server'
import type {JobMutation} from '../packages/jobs/sync'
import {mutationRevision} from '../packages/jobs/sync'

test('deliberate offline restart locks a connected workspace and replays saved mutations once after same-operator sign-in',async({page,context})=>{
 test.setTimeout(60000)
 const server=await updateServer()
 const mutations:JobMutation[]=[]
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await context.route('https://**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(!url.hostname.endsWith('.supabase.co'))return route.abort()
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
  const respond=(json:unknown)=>route.fulfill({headers,json})
  if(url.pathname==='/auth/v1/token')return respond({access_token:'fixture-access',expires_in:3600})
  const name=url.pathname.split('/').at(-1)
  if(name==='current_sheet_set_operator')return respond('00000000-0000-4000-8000-000000000001')
  if(name==='apply_job_mutation'){
   const mutation=request.postDataJSON().p_mutation as JobMutation
   mutations.push(mutation)
   return respond({status:'applied',revision:mutationRevision(mutation)})
  }
  if(name==='read_invoice_template')return respond(null)
  if(name==='read_job_page'||['read_shared_records','read_image_evidence_manifest','read_capture_histories','read_derived_histories','read_commercial_histories'].includes(name??''))return respond([])
  return route.fulfill({status:404,headers})
 })
 const login=async()=>{
  await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
  await page.getByLabel('Password',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
 }
 try{
  await page.setViewportSize({width:390,height:844})
  await page.goto(server.url)
  await login()
  await page.getByRole('button',{name:'Link device'}).click()
  await expect(page.getByText('Offline startup ready',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'New job',exact:true}).click()
  await page.getByLabel('Customer name',{exact:true}).fill('Synthetic connected update')
  await page.getByLabel('Property address',{exact:true}).fill('14 Update Road')
  await page.getByRole('button',{name:'Save job',exact:true}).click()
  await expect(page.getByRole('heading',{name:'14 Update Road'})).toBeVisible()
  server.publish()
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration())!.update()})
  await expect(page.getByText('Update ready',{exact:true})).toBeVisible()
  await context.setOffline(true)
  await page.getByLabel('Edit notes').fill('Saved during outage')
  await page.getByRole('button',{name:'Save changes'}).click()
  await expect(page.getByRole('definition').filter({hasText:'Saved during outage'})).toBeVisible()
  page.once('dialog',d=>d.accept())
  await page.getByRole('button',{name:'← Jobs'}).click()
  await page.getByRole('button',{name:'Dashboard',exact:true}).click()
  await expect(page.getByText(/2 pending changes/)).toBeVisible()
  await page.getByRole('button',{name:'Restart to update'}).click()
  await expect(page.locator('meta[name="fixture-build"]')).toHaveAttribute('content','2',{timeout:20000})
  await expect(page.getByRole('heading',{name:'Operator sign-in'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Sign in'})).toBeDisabled()
  await expect(page.getByText('14 Update Road')).toHaveCount(0)
  expect(mutations).toHaveLength(0)
  await context.setOffline(false)
  await login()
  await expect(page.getByText(/2 pending changes/)).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button',{name:/14 Update Road/}).click()
  await expect(page.getByRole('definition').filter({hasText:'Saved during outage'})).toBeVisible()
  await context.setOffline(false)
  for(let i=0;i<2;i++){
   await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
   await expect(page.getByText(/Job sync complete/)).toBeVisible()
   expect(mutations.map(m=>m.type)).toEqual(['job.create','job.update'])
  }
  expect(mutations[1]!.job.notes).toBe('Saved during outage')
  expect(new Set(mutations.map(m=>m.id)).size).toBe(2)
  await expect(page.getByText('Local job changes acknowledged',{exact:true})).toBeVisible()
 }finally{await context.close();await server.close()}
})
