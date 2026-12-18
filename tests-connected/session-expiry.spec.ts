import {expect,test} from '@playwright/test'

test('offline expiry locks saved work until the same operator signs in again',async({page,context})=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await page.clock.install()
 await page.route('https://**/*',route=>{
  const request=route.request()
  const {pathname}=new URL(request.url())
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}})
  if(pathname==='/rest/v1/rpc/current_sheet_set_operator')return route.fulfill({headers,json:'00000000-0000-4000-8000-000000000001'})
  return route.abort()
 })
 async function login(){
  await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
  await page.getByLabel('Password',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
 }
 await page.goto('/')
 await login()
 await page.getByRole('button',{name:'Link device'}).click()
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Expiry fixture')
 await page.getByLabel('Property address',{exact:true}).fill('4 Offline Lane')
 await page.getByRole('button',{name:'Save job'}).click()
 await expect(page.getByRole('heading',{name:'4 Offline Lane'})).toBeVisible()
 await context.setOffline(true)
 await page.clock.fastForward(3600000)
 await expect(page.getByText(/Session expired/)).toBeVisible()
 await expect(page.getByText('4 Offline Lane')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeDisabled()
 await context.setOffline(false)
 await login()
 await expect(page.getByRole('button',{name:/4 Offline Lane/})).toBeVisible()
 await expect(page.getByText(/1 pending change/)).toBeVisible()
})
