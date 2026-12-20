import {expect,test} from '@playwright/test'

test('app reachability is credential-free, and an old online result cannot clear a disconnect',async({page,context,baseURL})=>{
 const probes:{cookie:string|undefined,referrer:string|undefined}[]=[]
 let release:()=>void=()=>{}
 const pending=new Promise<void>(done=>{release=done})
 await context.addCookies([{name:'fixture-session',value:'private-fixture',url:baseURL!}])
 await page.route('**/index.html',async route=>{
  if(route.request().method()!=='HEAD'){await route.continue();return}
  const headers=await route.request().allHeaders()
  probes.push({cookie:headers.cookie,referrer:headers.referer})
  if(probes.length===1)await pending
  await route.fulfill({status:probes.length===1?200:401,body:''}).catch(()=>{/* The disconnect cancels the first probe. */})
 })
 await page.goto('/')
 await expect.poll(()=>probes.length).toBe(1)
 await expect(page.getByText('Checking connection…',{exact:true})).toBeVisible()
 expect(probes[0]).toEqual({cookie:undefined,referrer:undefined})
 await page.evaluate(()=>window.dispatchEvent(new Event('offline')))
 await expect(page.getByText('Offline',{exact:true})).toBeVisible()
 release()
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await expect(page.getByText('Offline',{exact:true})).toBeVisible()
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(page.getByText('Online',{exact:true})).toBeVisible()
 expect(probes).toHaveLength(2)
})
