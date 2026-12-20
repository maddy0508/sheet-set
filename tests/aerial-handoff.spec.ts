import {test,expect,type Page} from '@playwright/test'
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"})
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const text=(p:Page,value:string)=>p.getByText(value,{exact:true})
async function makeJob(p:Page,address:string){
 await button(p,'New job').click()
 await p.getByLabel('Customer name',{exact:true}).fill(address)
 await p.getByLabel('Property address',{exact:true}).fill(address)
 await button(p,'Save job').click()
}
async function pin(p:Page,lng:string,lat:string){
 await p.getByLabel('Longitude',{exact:true}).fill(lng)
 await p.getByLabel('Latitude',{exact:true}).fill(lat)
 await button(p,'Use manual coordinates').click()
 await button(p,'Confirm property location').click()
 await expect(text(p,'Location revision 1 saved on this device')).toBeVisible()
}
async function tiles(p:Page){
 await p.route('https://**/*',route=>route.request().url().startsWith('https://tiles.openfreemap.org/')?
  route.fulfill({json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#102028'}}]}}):route.abort())
}
test('a delayed archive for property A cannot appear on property B, and A can retry',async({page})=>{
 await tiles(page)
 await page.goto('/')
 await makeJob(page,'Fixture A')
 await button(page,'← Jobs').click()
 await makeJob(page,'Fixture B')
 await button(page,'Locate property on map').click()
 await pin(page,'144.28','-36.76')
 await page.getByLabel('Map job').selectOption({label:'Fixture A · Fixture A'})
 await pin(page,'144.7492431202','-36.1237462458')
 let start!:()=>void,release!:()=>void,drained!:()=>void
 const started=new Promise<void>(r=>{start=r})
 const held=new Promise<void>(r=>{release=r})
 const done=new Promise<void>(r=>{drained=r})
 let calls=0
 // Chromium routes requests made by the page, but not requests intercepted by the
 // service worker. Disable its control for this route-only test below.
 await page.route('**/aerial/echuca-library-2015.png',async route=>{
  const n=++calls
  if(n===1){start();await held;try{await route.continue()}catch{}finally{drained()}}
  else if(n===2)await route.fulfill({status:503,body:'synthetic fixture outage'})
  else await route.continue()
 })
 await text(page,'Optional historic aerial').click()
 await button(page,'Load 2015 archive aerial').click()
 await started
 await expect(text(page,'Checking the 2015 archive…')).toBeVisible()
 await page.getByLabel('Map job').selectOption({label:'Fixture B · Fixture B'})
 release()
 await done
 await expect(text(page,'Roof capture · Fixture B')).toBeVisible()
 await expect(text(page,'Archive aerial · October 2015 · display only')).toHaveCount(0)
 await expect(text(page,'Aerial imagery is not available for this property.')).toBeVisible()
 await page.getByLabel('Map job').selectOption({label:'Fixture A · Fixture A'})
 await expect(text(page,'Optional historic aerial')).toBeVisible()
 await expect(text(page,'Checking the 2015 archive…')).toHaveCount(0)
 await text(page,'Optional historic aerial').click()
 await button(page,'Load 2015 archive aerial').click()
 await expect(text(page,'The archive image could not be displayed. Manual capture remains available.')).toBeVisible()
 await expect(button(page,'Load 2015 archive aerial')).toBeEnabled()
 await button(page,'Load 2015 archive aerial').click()
 await expect(text(page,'Archive aerial · October 2015 · display only')).toBeVisible()
 expect(calls).toBe(3)
})

test('opt-in archive differentiates an unavailable provider from no imagery without changing the job',async({page})=>{
 test.skip(process.env.TEST_MDBA_ARCHIVE_LOOKUP!=='true','Requires the opt-in archive build; all calls are mocked.')
 await tiles(page)
 let hits=0
 await page.route('https://gis.mdba.gov.au/**/identify?*',route=>{
  hits++
  return hits===1?route.fulfill({status:503,body:'Synthetic provider outage'}):route.fulfill({json:{value:'NoData'}})
 })
 await page.goto('/')
 await makeJob(page,'Fixture near Echuca')
 await button(page,'Locate property on map').click()
 await pin(page,'144.76','-36.13')
 await text(page,'Optional historic aerial').click()
 await button(page,'Load 2015 archive aerial').click()
 await expect(text(page,'The archive service is unavailable. Import a calibrated image or trace manually.')).toBeVisible()
 await button(page,'Load 2015 archive aerial').click()
 await expect(text(page,'No archive imagery at this property point.')).toBeVisible()
 await expect(text(page,'Roof capture · Fixture near Echuca')).toBeVisible()
 await expect(text(page,'Archive aerial · October 2015 · display only')).toHaveCount(0)
 expect(hits).toBe(2)
 await button(page,'Trace manually').click()
 await expect(page.getByRole('heading',{name:'Fixture near Echuca',exact:true})).toBeVisible()
})
