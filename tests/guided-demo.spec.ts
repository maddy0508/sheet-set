import {expect,test} from '@playwright/test'
import type {Page} from '@playwright/test'

async function counts(page:Page){
 return page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open('sheet-set')
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  })
  const names=Array.from(db.objectStoreNames).sort()
  const storage={...localStorage}
  try{
   const tx=db.transaction(names)
   return {storage,counts:await Promise.all(names.map(name=>new Promise<[string,number]>((resolve,reject)=>{
    const req=tx.objectStore(name).count()
    req.onsuccess=()=>resolve([name,req.result]);req.onerror=()=>reject(req.error)
   })))}
  }finally{db.close()}
 })
}

test('offline fictional practice uses working roof, quote and invoice calculations without touching jobs',async({page,context},info)=>{
 await page.setViewportSize({width:390,height:844})
 await page.goto('/')
 await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible()
 await expect(page.getByText('Offline startup ready',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Existing workflow fixture')
 await page.getByLabel('Property address',{exact:true}).fill('Existing fixture roof, no real address')
 await page.getByRole('button',{name:'Save job',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Existing fixture roof, no real address',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'← Jobs',exact:true}).click()
 await page.getByRole('button',{name:'Dashboard',exact:true}).click()
 const before=await counts(page)
 await context.setOffline(true)
 await page.getByRole('button',{name:'Try a fictional job',exact:true}).click()
 const demo=page.getByRole('region',{name:'Fictional practice workspace'})
 await expect(demo.getByRole('heading',{name:'Roof measurement',exact:true})).toBeFocused()
 await expect(demo.getByText('50.00 m²',{exact:true})).toBeVisible()
 await expect(demo.getByText('70.71 m²',{exact:true})).toBeVisible()
 await demo.getByLabel('Practice roof pitch').selectOption('30')
 await expect(demo.getByText('57.74 m²',{exact:true})).toBeVisible()
 await demo.getByLabel('Practice roof pitch').selectOption('45')
 await demo.getByRole('button',{name:'Use this practice measurement'}).click()
 await expect(demo.getByText('99.708 m',{exact:true})).toBeVisible()
 await expect(demo.getByText('$1,246.35',{exact:true})).toBeVisible()
 await demo.getByRole('button',{name:'Create fictional quote draft'}).click()
 await expect(demo.getByText(/PRACTICE-Q1.*\$1,246.35/)).toBeVisible()
 await demo.getByRole('button',{name:'Show fictional document'}).click()
 await expect(demo.frameLocator('iframe').getByRole('heading',{name:'FICTIONAL DEMO · QUOTE DRAFT',exact:true}).first()).toBeVisible()
 await demo.getByRole('button',{name:'Simulate acceptance and draft invoice'}).click()
 await expect(demo.getByText('Not issued. No payment is due.',{exact:true})).toBeVisible()
 await demo.getByRole('button',{name:'Show fictional document'}).click()
 await expect(demo.frameLocator('iframe').getByRole('heading',{name:'FICTIONAL DEMO · INVOICE DRAFT · NO ARTWORK',exact:true}).first()).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
 await page.screenshot({path:info.outputPath('fictional-demo-invoice-phone.png')})
 expect(await counts(page)).toEqual(before)
 await demo.getByRole('button',{name:'Exit fictional practice'}).click()
 await page.getByRole('button',{name:'Try a fictional job',exact:true}).click()
 await expect(demo.getByRole('heading',{name:'Roof measurement',exact:true})).toBeVisible()
 await demo.getByRole('button',{name:'Exit fictional practice'}).click()
 await page.getByRole('button',{name:'Jobs',exact:true}).click()
 await expect(page.getByRole('button',{name:/Existing fixture roof/})).toHaveCount(1)
 await expect(page.getByText('Fictional demo customer',{exact:true})).toHaveCount(0)
 expect(await counts(page)).toEqual(before)
})
