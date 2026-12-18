import {applyCommercial,emptyCommercial} from '../packages/jobs/commercial.ts'
import type {EstimateRevision} from '../packages/jobs/estimate.ts'
import {deriveRoofTakeoff} from '../packages/jobs/roof-takeoff.ts'
import {buildEstimate} from '../packages/jobs/estimate.ts'
import type {TakeoffRevision} from '../packages/jobs/roof-takeoff.ts'
import {measureRoof} from '../packages/jobs/roof-model.ts'
import {expect,test} from '@playwright/test'
const origin='https://sxilbcwzcfjodulqcury.supabase.co'
const owner='00000000-0000-4000-8000-000000000001'
const other='00000000-0000-4000-8000-000000000002'
test('connected build gates records, binds the verified owner and transfers only explicitly queued jobs',async({page},testInfo)=>{
 const mutations:any[]=[]
 let account=owner
 const shared:any[]=[{kind:'business',id:'business',value:{id:'business',revision:1,details:{businessName:'Server roofing fixture',abn:'',address:'',email:'',phone:'',paymentDetails:'',invoiceTerms:''}}}]
 const remote={job:{id:'40000000-0000-4000-8000-000000000009',customerId:'20000000-0000-4000-8000-000000000009',propertyId:'30000000-0000-4000-8000-000000000009',revision:2,status:'active',notes:'',createdAt:'2026-12-17T00:00:00Z',activity:[]},customer:{id:'20000000-0000-4000-8000-000000000009',name:'Remote fixture'},property:{id:'30000000-0000-4000-8000-000000000009',address:'9 Remote Road'}}
 const plane={vertices:[{x:0,y:0},{x:10000,y:0},{x:10000,y:5000},{x:0,y:5000}],pitchCentidegrees:3000,fallAzimuthCentidegrees:18000,anchorHeightMm:0}
 const totals=measureRoof([plane])
 const imageId='a0000000-0000-4000-8000-000000000009'
 const originalImage='iVBORw0KGgoAAAANSUhEUgAAAGQAAAAyCAIAAAAlV+npAAAAa0lEQVR4nO3QUQkAIBTAwBffClYwpRX8G8LBAoybtY8em/zgo2DBgpUHCxasPFiwYOXBggUrDxYsWHmwYMHKgwULVh4sWLDyYMGClQcLFqw8WLBg5cGCBSsPFixYebBgwcqDBQtWHixYsPIuV8sG5hJY1IAAAAAASUVORK5CYII='
 const imageMeta={id:imageId,jobId:remote.job.id,createdAt:'2026-12-17T00:00:00Z',filename:'fixture.png',widthPx:100,heightPx:50,micrometresPerPixel:100000,sourceName:'Owned fixture',licence:'Test fixture',displayAndMeasureAllowed:true,aiAllowed:false,sha256:'c384c980fce2c5467e7b3b5ab7a08f966a06b53cd22e2ae3d5272c56cc99a370',sizeBytes:164,mimeType:'image/png'}
 let imageReads=0
 const capture=[{kind:'roof',jobId:remote.job.id,rows:[{id:'50000000-0000-4000-8000-000000000009',jobId:remote.job.id,revision:1,createdAt:'2026-12-17T00:00:00Z',source:'calibrated-image',imageEvidenceId:imageId,frame:'local-mm',status:'draft',vertices:plane.vertices,pitchCentidegrees:plane.pitchCentidegrees,measurement:totals.measurements[0],planes:[plane],roofTotals:totals}]}]
 const profile={id:'70000000-0000-4000-8000-000000000009',revision:1,name:'Imported profile',coverWidthMm:762,sheetRateCents:1250,cappingRateCents:null}
 shared.push({kind:'profile',id:profile.id,value:profile})
 const settings={coverWidthMm:762,blankAllowanceMm:50,cappingAllowanceBasisPoints:500}
 const takeoff:TakeoffRevision={id:'60000000-0000-4000-8000-000000000009',jobId:remote.job.id,measurementId:capture[0].rows[0].id,measurementRevision:1,revision:1,createdAt:'2026-12-17T00:00:00Z',status:'draft',algorithm:'convex-strip-v1',settings,result:deriveRoofTakeoff([plane],settings)!}
 const charges=[{description:'Fixture labour',quantity:2,unitRateCents:10000}]
 const estimate:EstimateRevision={...buildEstimate(takeoff,profile,charges,'none'),id:'80000000-0000-4000-8000-000000000009',jobId:remote.job.id,revision:1,createdAt:takeoff.createdAt,status:'draft',manualCharges:charges}
 // JSONB does not preserve input key order.
 const reorder=(value:any):any=>Array.isArray(value)?value.map(reorder):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,reorder(value[k])])):value
 const derived=[reorder({jobId:remote.job.id,takeoffs:[takeoff],estimates:[estimate]})]
 const commercialContext={estimate,customerName:remote.customer.name,address:remote.property.address,business:shared[0].value.details,sourceCurrent:true}
 const stamp='2026-12-18T00:00:00Z'
 let ledger=applyCommercial(emptyCommercial(remote.job.id),{type:'quote',estimateId:estimate.id,scope:'Fixture scope',reviewed:true},{id:'90000000-0000-4000-8000-000000000001',at:stamp,context:commercialContext})
 ledger=applyCommercial(ledger,{type:'accept',quoteId:ledger.quotes[0]!.id,reference:'Fixture acceptance'},{id:'90000000-0000-4000-8000-000000000002',at:stamp,context:commercialContext})
 ledger=applyCommercial(ledger,{type:'invoice'},{id:'90000000-0000-4000-8000-000000000003',at:stamp,context:commercialContext})
 ledger=applyCommercial(ledger,{type:'record-issued',number:'FIXTURE-SYNC-1'},{id:'90000000-0000-4000-8000-000000000004',at:stamp,context:commercialContext})
 const commercial=[reorder(ledger)]
 let lostCommercialAck=false,commercialWrites=0
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await page.route(origin+'/**',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(request.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
  if(url.pathname==='/auth/v1/token'){await route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}});return}
  if(url.pathname==='/rest/v1/rpc/current_sheet_set_operator'){await route.fulfill({headers,json:account});return}
  if(url.pathname==='/rest/v1/rpc/apply_job_mutation'){mutations.push(request.postDataJSON().p_mutation);await route.fulfill({headers,json:{status:'applied',revision:0}});return}
  if(url.pathname==='/rest/v1/rpc/read_job_page'){const rows=[remote,...mutations.map(m=>({job:{...m.job,revision:m.job.revision??0,activity:m.job.activity??[]},customer:m.customer,property:m.property}))];await route.fulfill({headers,json:rows.map((record,i)=>({cursor:String(i+1),record})).filter(r=>BigInt(r.cursor)>BigInt(request.postDataJSON().p_after))});return}
  if(url.pathname==='/rest/v1/rpc/read_shared_records'){await route.fulfill({headers,json:shared});return}
  if(url.pathname==='/rest/v1/rpc/put_shared_record'){const {p_record,p_expected}=request.postDataJSON();const i=shared.findIndex(r=>r.id===p_record.id&&r.kind===p_record.kind);if(i>=0&&JSON.stringify(shared[i])!==JSON.stringify(p_expected)){await route.fulfill({headers,json:{status:'conflict'}});return}if(i>=0)shared[i]=p_record;else shared.push(p_record);await route.fulfill({headers,json:{status:'applied',record:p_record}});return}
  if(url.pathname==='/rest/v1/rpc/read_image_evidence_manifest'){await route.fulfill({headers,json:[imageMeta]});return}
  if(url.pathname==='/rest/v1/rpc/read_image_evidence_chunk'){expect(request.postDataJSON()).toEqual({p_id:imageId,p_index:0});imageReads++;await route.fulfill({headers,json:originalImage});return}
  if(url.pathname==='/rest/v1/rpc/read_capture_histories'){await route.fulfill({headers,json:capture});return}
  if(url.pathname==='/rest/v1/rpc/read_derived_histories'){await route.fulfill({headers,json:derived});return}
  if(url.pathname==='/rest/v1/rpc/put_derived_history'){const {p_history,p_expected}=request.postDataJSON();expect(reorder(p_expected)).toEqual(derived[0]);derived[0]=reorder(p_history);await route.fulfill({headers,json:{status:'applied'}});return}
  if(url.pathname==='/rest/v1/rpc/read_invoice_template'){await route.fulfill({headers,json:null});return}
  if(url.pathname==='/rest/v1/rpc/read_commercial_histories'){await route.fulfill({headers,json:commercial});return}
  if(url.pathname==='/rest/v1/rpc/put_commercial_history'){const {p_history,p_expected}=request.postDataJSON();expect(reorder(p_expected)).toEqual(commercial[0]);commercial[0]=reorder(p_history);commercialWrites++;if(!lostCommercialAck){lostCommercialAck=true;await route.fulfill({status:503,headers,json:{}});return}await route.fulfill({headers,json:{status:'applied'}});return}
  if(url.pathname==='/auth/v1/logout'){await route.fulfill({status:204,headers});return}
  await route.fulfill({status:404,headers})
 })
 // Never let test credentials reach any external endpoint.
 await page.route('https://**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.fallback();return route.abort()})
 const login=async()=>{
  await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
  await page.getByLabel('Password',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
 }
 await page.goto('/')
 await expect(page.getByRole('heading',{name:'Operator sign-in'})).toBeVisible()
 await expect(page.getByRole('navigation')).toHaveCount(0)
 await page.screenshot({path:testInfo.outputPath('operator-sign-in.png'),fullPage:true})
 await login()
 await expect(page.getByRole('heading',{name:'Link this device'})).toBeVisible()
 expect(mutations).toHaveLength(0)
 await page.getByRole('button',{name:'Link device'}).click()
 await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible()
 await page.setViewportSize({width:390,height:844})
 const brand=await page.getByRole('img',{name:'Sheet Set'}).boundingBox(),sync=await page.getByRole('region',{name:'Server connection'}).boundingBox()
 expect(sync!.x).toBeGreaterThanOrEqual(brand!.x+brand!.width-2)
 await expect(page.locator('header').getByRole('button',{name:'Sync jobs',exact:true})).toBeVisible()
 await expect(page.locator('main').getByRole('button',{name:'Sync jobs',exact:true})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible()
 await page.screenshot({path:testInfo.outputPath('connected-mobile-header.png'),fullPage:true})
 await page.setViewportSize({width:1440,height:900})
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Connected fixture')
 await page.getByLabel('Property address',{exact:true}).fill('15 Fixture Road')
 await page.getByRole('button',{name:'Save job',exact:true}).click()
 await expect(page.getByRole('heading',{name:'15 Fixture Road'})).toBeVisible()
 expect(mutations).toHaveLength(0)
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 expect(imageReads).toBe(1)
 await expect(page.getByText(/Image evidence: 1 checked, 0 held/)).toBeVisible()
 expect(mutations).toHaveLength(1)
 expect(mutations[0].type).toBe('job.create')
 expect(mutations[0].customer.name).toBe('Connected fixture')
 await expect(page.getByText('Local job changes acknowledged',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 expect(mutations).toHaveLength(1)
 expect(imageReads).toBe(1)
 page.once('dialog',dialog=>dialog.accept())
 await page.getByRole('button',{name:'Sign out',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Operator sign-in'})).toBeVisible()
 await expect(page.getByText('Signed out.',{exact:true})).toBeVisible()
 await page.reload()
 await expect(page.getByRole('heading',{name:'Operator sign-in'})).toBeVisible()
 account=other
 await login()
 await expect(page.getByText(/Sign-in not completed/)).toBeVisible()
 await expect(page.getByRole('navigation')).toHaveCount(0)
 account=owner
 await login()
 await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible()
 await expect(page.getByText(/0 pending changes/)).toBeVisible()
 await expect(page.getByRole('button',{name:/15 Fixture Road/})).toBeVisible()
 expect(mutations).toHaveLength(1)
 await expect(page.getByRole('button',{name:/9 Remote Road/})).toBeVisible()
 await page.getByRole('button',{name:'Settings',exact:true}).click()
 await expect(page.getByLabel('Business name',{exact:true})).toHaveValue('Server roofing fixture')
 await page.getByLabel('Business name',{exact:true}).fill('Updated roofing fixture')
 await page.getByRole('button',{name:'Save settings',exact:true}).click()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 expect(shared[0].value.details.businessName).toBe('Updated roofing fixture')
 await page.getByRole('button',{name:'Dashboard',exact:true}).click()
 await page.getByRole('button',{name:/9 Remote Road/}).click()
 await expect(page.getByLabel('Pitch (degrees)',{exact:true})).toHaveValue('30')
 await expect(page.getByText('50.00 m²',{exact:true})).toBeVisible()
 await page.getByText('Automatic roof takeoff',{exact:true}).click()
 await expect(page.getByText('14 sheets',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Save takeoff draft',exact:true})).toBeDisabled()
 await page.getByText('Draft estimate',{exact:true}).click()
 await expect(page.getByText('Saved estimate revision 1',{exact:true})).toBeVisible()
 await expect(page.getByLabel('Estimate material profile',{exact:true})).toHaveValue(profile.id)
 await expect(page.getByRole('button',{name:'Save estimate draft',exact:true})).toBeDisabled()
 await page.getByLabel('Item 1 quantity',{exact:true}).fill('3')
 await page.getByRole('button',{name:'Save estimate draft',exact:true}).click()
 await expect(page.getByText('Estimate revision 2 saved',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Job sync complete/)).toBeVisible()
 expect(derived[0].estimates).toHaveLength(2)
 expect(derived[0].estimates[1].totalCents).toBe(estimate.totalCents+10000)
 await page.getByText('Quotes, invoices & payments',{exact:true}).click()
 await expect(page.getByText('Recorded invoice FIXTURE-SYNC-1',{exact:true})).toBeVisible()
 await page.getByLabel('Payment received ($)',{exact:true}).fill('100')
 await page.getByLabel('Payment reference',{exact:true}).fill('Fixture receipt')
 await page.getByLabel('Received date',{exact:true}).fill('2026-12-18')
 await page.getByRole('button',{name:'Record payment',exact:true}).click()
 await expect(page.getByText('Payment recorded',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText('Sync unavailable. Saved changes retained.',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
 await expect(page.getByText(/Quotes\/invoices\/payments: 1 checked, 0 held/)).toBeVisible()
 expect(commercialWrites).toBe(1)
 expect(commercial[0].payments).toHaveLength(1)
 expect(commercial[0].payments[0].amountCents).toBe(10000)
 expect(commercial[0].invoice.quote.estimate.totalCents).toBe(estimate.totalCents)

 // A competing receipt at the same revision must never replace the local ledger.
 commercial[0].payments[0].amountCents=15000
 commercial[0].payments[0].reference='Server receipt'
 for(let i=0;i<2;i++){
  await page.getByRole('button',{name:'Sync jobs',exact:true}).click()
  await expect(page.getByText(/Quotes\/invoices\/payments: 0 checked, 1 held/)).toBeVisible()
 }
 expect(commercialWrites).toBe(1)
 await page.getByRole('button',{name:'← Jobs',exact:true}).click()
 await page.getByRole('button',{name:'Dashboard',exact:true}).click()
 await page.getByText(/Retained conflict history/).click()
 const entry=page.locator('summary').filter({hasText:/^commercial ·/})
 await expect(entry).toHaveCount(1)
 await entry.click()
 const amount=page.getByRole('listitem').filter({hasText:'payments[0].amountCents'})
 await expect(amount).toContainText('Local: 10000')
 await expect(amount).toContainText('Server: 15000')
})
