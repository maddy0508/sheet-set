import {expect,test} from '@playwright/test'
const origin='https://sxilbcwzcfjodulqcury.supabase.co',owner='00000000-0000-4000-8000-000000000001'
test('held remote revision survives durable cursor advance, retry, explicit resolution and another empty pull',async({page,context})=>{
 let record:any,sequence=0,mode:'normal'|'retry'|'conflict'='normal',writes=0
 const cursors:string[]=[]
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await page.route('https://**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==origin)return route.abort()
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}})
  const rpc=url.pathname.split('/').at(-1)
  if(rpc==='current_sheet_set_operator')return route.fulfill({headers,json:owner})
  if(rpc==='apply_job_mutation'){
   const m=req.postDataJSON().p_mutation;writes++
   if(mode==='retry')return route.fulfill({status:503,headers,json:{}})
   if(mode==='conflict')return route.fulfill({headers,json:{status:'conflict',revision:2}})
   record={job:{...m.job,revision:0,activity:[]},customer:m.customer,property:m.property};sequence++
   return route.fulfill({headers,json:{status:'applied',revision:0}})
  }
  if(rpc==='read_job_page'){const after=req.postDataJSON().p_after;cursors.push(after);return route.fulfill({headers,json:record&&sequence>Number(after)?[{cursor:String(sequence),record}]:[]})}
  if(rpc==='read_invoice_template')return route.fulfill({headers,json:null})
  if(rpc?.startsWith('read_'))return route.fulfill({headers,json:[]})
  return route.fulfill({status:404,headers})
 })
 await page.goto('/')
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
 await page.getByLabel('Password',{exact:true}).fill('fixture-password')
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
 await page.getByRole('button',{name:'Link device'}).click()
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Cursor fixture')
 await page.getByLabel('Property address',{exact:true}).fill('1 Cursor Road')
 await page.getByRole('button',{name:'Save job',exact:true}).click()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 await context.setOffline(true)
 await page.getByRole('textbox',{name:'Edit notes'}).fill('Unsent local edit')
 await page.getByRole('button',{name:'Save changes'}).click()
 await expect(page.getByText('Unsent local edit',{exact:true}).first()).toBeVisible()
 record={...record,job:{...record.job,notes:'Newer server edit',revision:2}}
 sequence=2;mode='retry'
 await context.setOffline(false)
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Sync interrupted/)).toBeVisible()
 await page.getByRole('button',{name:'← Jobs',exact:true}).click()
 await page.getByRole('button',{name:'Dashboard',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Sync conflicts'})).toBeVisible()
 await page.getByText('1 Cursor Road · server revision 2',{exact:true}).click()
 await expect(page.getByText('Unsent local edit',{exact:true}).first()).toBeVisible()
 await expect(page.getByText('Newer server edit',{exact:true}).first()).toBeVisible()
 expect(cursors).toContain('1')
 // Wait beyond the durable retry deadline. The next request cannot obtain the earlier row from the server.
 mode='conflict';await page.waitForTimeout(1200)
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/1 held for review/)).toBeVisible()
 expect(cursors.at(-1)).toBe('2')
 page.once('dialog',d=>d.accept())
 await page.getByRole('button',{name:'Use server job version'}).click()
 await expect(page.getByText(/Server version selected/)).toBeVisible()
 const before=writes
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/0 held for review/)).toBeVisible()
 expect(cursors.at(-1)).toBe('2');expect(writes).toBe(before)
 await page.getByRole('button',{name:/1 Cursor Road/}).click()
 await expect(page.getByText('Newer server edit',{exact:true}).first()).toBeVisible()
})

test('a transient outage keeps the session open but rejected evidence access locks the device',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 let status=503
 await page.route('https://**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin!==origin)return route.abort()
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}})
  const rpc=url.pathname.split('/').at(-1)
  if(rpc==='current_sheet_set_operator')return route.fulfill({headers,json:owner})
  if(rpc==='read_image_evidence_manifest')return route.fulfill({headers,status,json:{}})
  if(rpc==='read_invoice_template')return route.fulfill({headers,json:null})
  return route.fulfill({headers,json:[]})
 })
 await page.goto('/')
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
 await page.getByLabel('Password',{exact:true}).fill('fixture-password')
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
 await page.getByRole('button',{name:'Link device'}).click()
 const sync=page.getByRole('button',{name:'Sync jobs',exact:true})
 await sync.click()
 await expect(page.getByText(/Image evidence: unavailable/)).toBeVisible()
 status=403
 await sync.click()
 await expect(page.getByText('Session rejected. Sign in again.')).toBeVisible()
 await expect(sync).toHaveCount(0)
})
