import {expect,test} from '@playwright/test'
const origin='https://sxilbcwzcfjodulqcury.supabase.co'
test('connected operator explicitly sends calibrated image and reviews the returned AI outline',async({page})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 let inferenceCount=0
 await page.route(origin+'/**',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
  if(url.pathname==='/auth/v1/token'){await route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}});return}
  if(url.pathname==='/rest/v1/rpc/current_sheet_set_operator'){await route.fulfill({headers,json:'00000000-0000-4000-8000-000000000001'});return}
  if(url.pathname==='/functions/v1/roof-outline'){
   inferenceCount++
   const body=req.postDataJSON()
   expect(req.headers()['authorization']).toBe('Bearer fixture-access')
   expect(body.cloudUploadAllowed).toBe(true)
   expect(body.commercialAiAllowed).toBe(true)
   expect(Object.keys(body).sort()).toEqual(['cloudUploadAllowed','commercialAiAllowed','heightPx','imageBase64','imageSha256','widthPx'])
   await route.fulfill({headers,json:{schemaVersion:1,provider:'roboflow',model:'sam3/sam3_final',imageSha256:body.imageSha256,widthPx:100,heightPx:100,response:{prompt_results:[{prompt_index:0,predictions:[{format:'polygon',confidence:0.91,masks:[[[0,0],[100,0],[100,50],[0,50]]]}]}]}}});return
  }
  await route.fulfill({status:404,headers})
 })
 await page.route('https://**/*',route=>route.request().url().startsWith(origin+'/')?route.fallback():route.abort())
 await page.goto('/')
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
 await page.getByLabel('Password',{exact:true}).fill('fixture-password')
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
 await page.getByRole('button',{name:'Link device'}).click()
 const encoded=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=100;c.height=100;const ctx=c.getContext('2d')!;ctx.fillStyle='#345';ctx.fillRect(0,0,100,100);return c.toDataURL('image/png').split(',')[1]!})
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Connected AI fixture')
 await page.getByLabel('Property address',{exact:true}).fill('2 Fixture Road')
 await page.getByRole('button',{name:'Save job',exact:true}).click()
 await page.getByText('Calibrated image tracing',{exact:true}).click()
 await page.getByLabel('Roof image file',{exact:true}).setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')})
 await page.getByLabel('Image source',{exact:true}).fill('Synthetic test')
 await page.getByLabel('Image licence or permission',{exact:true}).fill('Synthetic test')
 await page.getByLabel('Ground scale (mm/pixel)',{exact:true}).fill('100')
 await page.getByLabel('I confirm this is a calibrated orthorectified image and commercial display, storage and manual measurement are permitted.',{exact:true}).check()
 await page.getByLabel('The source licence also explicitly permits commercial AI analysis (recorded for proposal imports).',{exact:true}).check()
 await page.getByRole('button',{name:'Save image evidence',exact:true}).click()
 const detect=page.getByRole('button',{name:'Detect roof with AI',exact:true})
 await expect(detect).toBeDisabled()
 expect(inferenceCount).toBe(0)
 await page.getByLabel('I authorise third-party processing of this exact image and confirm the source licence permits it.',{exact:true}).check()
 await detect.click()
 await expect(page.getByText('AI candidates received. Review before using.',{exact:true})).toBeVisible()
 await expect(detect).toBeDisabled()
 expect(inferenceCount).toBe(1)
 await page.getByRole('button',{name:'Preview candidate 1 (91%)',exact:true}).click()
 await expect(page.getByRole('button',{name:'Use traced plane',exact:true})).toBeDisabled()
 await page.getByLabel('I checked that this outline is on the correct building for this job.',{exact:true}).check()
 await page.getByRole('button',{name:'Use traced plane',exact:true}).click()
 await expect(page.getByText('50.00 m²',{exact:true})).toBeVisible()
 await expect(page.getByLabel('Pitch (degrees)',{exact:true})).toHaveValue('')
 await page.getByRole('button',{name:'Save measurement draft'}).click()
 await expect(page.getByText('Measurement revision 1 saved on this device',{exact:true})).toBeVisible()
 expect(inferenceCount).toBe(1)
})
