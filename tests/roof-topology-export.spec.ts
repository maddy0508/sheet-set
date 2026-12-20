import {test,expect} from '@playwright/test'
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib'
import {readFile} from 'node:fs/promises'

test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
test('split, undo, reject incompatible merge and export selected saved A4 revision offline',async({page,context})=>{
 test.setTimeout(90000)
 await page.goto('/')
 await expect(page.getByText('Offline startup ready',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'New job',exact:true}).click()
 await page.getByLabel('Customer name',{exact:true}).fill('Topology fixture')
 await page.getByLabel('Property address',{exact:true}).fill('26 Synthetic Road')
 await page.getByRole('button',{name:'Save job',exact:true}).click()
 const vertices=page.getByLabel('Plane vertices (mm)',{exact:true}),anchor=page.getByLabel('First vertex elevation (mm)',{exact:true})
 const save=page.getByRole('button',{name:'Save measurement draft'}),undo=page.getByRole('button',{name:'Undo roof edit'})
 const selectPlane=(n:number)=>page.getByRole('button',{name:'Plane '+n,exact:true}).click()
 const splitButton=page.getByRole('button',{name:'Split selected plane'})
 const mergeSelect=page.getByLabel('Merge with plane')
 const openTopology=async()=>{if(!await splitButton.isVisible())await page.getByText('Split or merge planes',{exact:true}).tap()}
 const open3d=async()=>{if(!await anchor.isVisible())await page.getByText('Optional 3D plane inputs',{exact:true}).tap()}
 const read=()=>page.evaluate(async()=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('sheet-set');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
  try{return await new Promise<any[]>((resolve,reject)=>{const r=db.transaction('roofMeasurements').objectStore('roofMeasurements').getAll();r.onsuccess=()=>resolve(r.result.sort((a,b)=>a.revision-b.revision));r.onerror=()=>reject(r.error)})}finally{db.close()}
 })
 const original='0,0\n10000,0\n10000,5000\n0,5000'
 await vertices.fill(original)
 await page.getByLabel('Pitch (degrees)',{exact:true}).fill('45')
 await open3d();await page.getByLabel('Fall direction (degrees)',{exact:true}).fill('180');await anchor.fill('0')
 await save.tap();await expect(page.getByText('Measurement revision 1 saved on this device',{exact:true})).toBeVisible()
 const [r1]=await read()
 await openTopology();await splitButton.tap()
 await expect(page.getByRole('button',{name:'Plane 2',exact:true})).toBeVisible()
 await undo.tap();await expect(vertices).toHaveValue(original);await expect(save).toBeDisabled()
 await openTopology();await splitButton.tap()
 // A separate manual edit cannot be misrepresented as a replayed topology operation.
 await open3d();await anchor.fill('1')
 await expect(save).toBeDisabled()
 await undo.tap()
 await save.tap()
 await expect(page.getByText('Measurement revision 2 saved on this device',{exact:true})).toBeVisible()
 const [r1Again,r2]=await read()
 expect(r1Again).toEqual(r1)
 expect(r2.roofTotals.planAreaMm2).toBe(50000000)
 expect(r2.planes).toHaveLength(2)
 expect(r2.topologyEdit).toEqual({sourceRevisionId:r1.id,sourceRevision:1,operations:[{kind:'split',plane:1,vertices:[1,3]}]})
 await selectPlane(2);await open3d();const correctAnchor=Number(await anchor.inputValue());await anchor.fill(String(correctAnchor+1))
 await openTopology();await mergeSelect.selectOption('0');await page.getByRole('button',{name:'Merge selected planes'}).tap()
 await expect(page.getByText(/Merge requires the same elevation datum/)).toBeVisible()
 expect(await read()).toEqual([r1,r2])
 await undo.tap();await selectPlane(1)
 const merge=async()=>{await openTopology();await mergeSelect.selectOption('1');await page.getByRole('button',{name:'Merge selected planes'}).tap()}
 await merge();await expect(vertices).toHaveValue(original)
 await undo.tap();await expect(page.getByRole('button',{name:'Plane 2',exact:true})).toBeVisible()
 await merge();await save.tap()
 await expect(page.getByText('Measurement revision 3 saved on this device',{exact:true})).toBeVisible()
 const [saved1,saved2,r3]=await read()
 expect(saved1).toEqual(r1);expect(saved2).toEqual(r2)
 expect(r3.planes).toEqual(r1.planes);expect(r3.roofTotals).toEqual(r1.roofTotals)
 expect(r3.topologyEdit).toEqual({sourceRevisionId:r2.id,sourceRevision:2,operations:[{kind:'merge',planes:[1,2]}]})
 const exportButton=page.getByRole('button',{name:'Download draft roof plan (A4)'})
 const openExport=async()=>{if(!await exportButton.isVisible())await page.getByText('Saved roof plan PDF',{exact:true}).tap()}
 const downloadText=async()=>{
  const event=page.waitForEvent('download');await exportButton.tap();const download=await event
  const pdf=await PDFDocument.load(await readFile((await download.path())!))
  for(const p of pdf.getPages()){expect(p.getWidth()).toBeCloseTo(210/25.4*72,1);expect(p.getHeight()).toBeCloseTo(297/25.4*72,1)}
  return pdf.getPages().flatMap(p=>(p.node.Contents() as PDFArray).asArray().flatMap(ref=>Array.from(new TextDecoder().decode(decodePDFRawStream(pdf.context.lookup(ref,PDFRawStream)).decode()).matchAll(/<([0-9A-F]+)> Tj/gi),m=>Buffer.from(m[1]!,'hex').toString('latin1')))).join('\n')
 }
 await openExport();await page.getByLabel('Saved plan revision').selectOption(r2.id)
 const historic=await downloadText()
 for(const value of ['Revision 2',r2.id,'50.00 m2','P2 E1','Scale 1:100','NOT FOR MANUFACTURE','manual-field'])expect(historic).toContain(value)
 await vertices.fill('0,0\n9000,0\n10000,5000\n0,5000')
 expect(await downloadText()).toEqual(historic)
 await page.getByRole('button',{name:'Discard measurement edits'}).tap()
 await context.setOffline(true);await page.reload()
 await page.getByRole('searchbox').fill('Topology fixture')
 await page.locator('form.search').getByRole('button',{name:/26 Synthetic Road/}).tap()
 await expect(vertices).toHaveValue(original)
 await openExport();await page.getByLabel('Saved plan revision').selectOption(r2.id)
 expect(await downloadText()).toEqual(historic)
 await page.getByLabel('Saved plan revision').selectOption('')
 const latest=await downloadText();expect(latest).toContain('Revision 3');expect(latest).toContain(r3.id);expect(latest).not.toContain('P2 E1')
 expect(await read()).toEqual([r1,r2,r3])
})
