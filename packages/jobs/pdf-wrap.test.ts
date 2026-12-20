import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {wrapPdfLine} from './pdf-wrap.ts'
const width=(s:string)=>[...s].length
test('archived PDF scope and warnings wrap ordinary words without dropping content',()=>{
 assert.deepEqual(wrapPdfLine('Roof sheet supply, reviewed estimate only',16,width),['Roof sheet','supply, reviewed','estimate only'])
 assert.deepEqual(wrapPdfLine('  Review   clearance  ',12,width),['Review','clearance'])
 assert.deepEqual(wrapPdfLine('',12,width),[''])
})
test('overlong tokens split only as required without splitting surrogate pairs',()=>{
 const lines=wrapPdfLine('Before ABCDEFGHIJKLM after',6,width)
 assert.deepEqual(lines,['Before','ABCDEF','GHIJKL','M','after'])
 assert.deepEqual(wrapPdfLine('😀😀😀😀',2,width),['😀😀','😀😀'])
 assert.ok(lines.every(l=>width(l)<=6))
})
