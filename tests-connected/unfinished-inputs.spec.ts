import {expect,test} from '@playwright/test'

const origin='https://sxilbcwzcfjodulqcury.supabase.co'
const owner='00000000-0000-4000-8000-000000000001'
const other='00000000-0000-4000-8000-000000000002'

test('only the linked operator can recover unfinished notes; another job has no copy',async({page})=>{
 let account=owner,mutations=0
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'}
 await page.route('https://**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(url.origin!==origin)return route.abort()
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
  if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'fixture-access',expires_in:3600}})
  if(url.pathname==='/rest/v1/rpc/current_sheet_set_operator')return route.fulfill({headers,json:account})
  if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers})
  mutations++
  return route.fulfill({status:404,headers})
 })
 const button=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'})
 const label=(name:string)=>page.getByLabel(name,{exact:true})
 async function login(){
  await label('Email').fill('fixture@example.test')
  await label('Password').fill('fixture-password')
  await button('Sign in').click()
 }
 async function create(name:string,address:string){
  await button('New job').click()
  await label('Customer name').fill(name)
  await label('Property address').fill(address)
  await button('Save job').click()
  await expect(page.getByRole('heading',{name:address,exact:true})).toBeVisible()
 }
 await page.goto('/')
 await login()
 await button('Link device').click()
 await create('Recovery A','91 Synthetic Road')
 await label('Edit notes').fill('Only visible to the linked operator')
 await button('← Jobs').click()
 await create('Recovery B','92 Synthetic Road')
 await expect(label('Edit notes')).toHaveValue('')
 page.once('dialog',d=>d.accept())
 await button('Sign out').click()
 await expect(page.getByText('Signed out.',{exact:true})).toBeVisible()
 await page.reload()
 account=other
 await login()
 await expect(page.getByText(/Sign-in not completed/)).toBeVisible()
 await expect(page.getByText('Only visible to the linked operator',{exact:true})).toHaveCount(0)
 await expect(label('Edit notes')).toHaveCount(0)
 account=owner
 await login()
 await button(/91 Synthetic Road/).click()
 await expect(label('Edit notes')).toHaveValue('Only visible to the linked operator')
 await expect(page.getByText('Recovered unsaved job notes. Review before saving.')).toBeVisible()
 await expect(page.getByRole('definition').filter({hasText:'Only visible to the linked operator'})).toHaveCount(0)
 await button('Save changes').click()
 await expect(page.getByRole('definition').filter({hasText:'Only visible to the linked operator'})).toBeVisible()
 await expect(page.getByText('Recovered unsaved job notes. Review before saving.')).toHaveCount(0)
 expect(mutations).toBe(0)
})
