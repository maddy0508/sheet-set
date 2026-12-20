import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {r1,r2,v1,v2} from './fixtures/roof-annotation-render'
import {renderAnnotationEditor} from './fixtures/render-annotation-editor'

// Read-only component fixture. No store, saved revision actions or live network.
// This checks actual editor markup + CSS, not Wisconsin's offline persistence workflow.
let original:string,corrected:string,css:string
test.beforeAll(async()=>{
 original=await renderAnnotationEditor(r1,v1,true)
 corrected=await renderAnnotationEditor(r2,v2)
 css=await readFile(new URL('../apps/web/src/styles.css',import.meta.url),'utf8')
})
for(const width of [320,390])test('annotation projection fits phone width '+width+' and keyboard focus is preserved',async({page,context})=>{
 await page.setViewportSize({width,height:844})
 await context.route('**/*',route=>route.abort())
 await context.setOffline(true)
 const show=(markup:string)=>page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style><main><section class="panel detail">'+markup+'</section></main>')
 await show(corrected)
 await expect(page.getByRole('img',{name:/Corrected skylight 1000 mm; Current/})).toBeVisible()
 await expect(page.getByRole('img',{name:/Valley requires fresh review; Review required/})).toBeVisible()
 await expect(page.getByRole('region',{name:'Annotation legend'})).toContainText('Rejected reflection (not plotted)')
 await expect(page.getByRole('img',{name:/Rejected reflection/})).toHaveCount(0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
 await page.keyboard.press('Tab')
 const add=page.getByRole('button',{name:'Add vertex by tapping'})
 await expect(add).toBeFocused()
 expect(await add.evaluate(el=>getComputedStyle(el).outlineStyle)).not.toBe('none')
 await page.keyboard.press('Tab')
 await expect(page.getByRole('button',{name:'Zoom in roof plan'})).toBeFocused()
 // Historical projection alone: does not query, modify or sign off on records.
 await show(original)
 await expect(page.getByRole('img',{name:/Original skylight 1200 mm; Historical/})).toBeVisible()
 await expect(page.getByRole('img',{name:/Corrected skylight/})).toHaveCount(0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
})
