import assert from 'node:assert/strict'
import {test} from 'node:test'
import {classifyRoofTarget} from './roof-target.ts'
const box=(x:number,y:number,w:number,h:number)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
test('a marked roof chooses by geometry, not by the neighbours model score',()=>{
 const candidates=[{pixels:box(0,0,100,40),confidence:0.99},{pixels:box(0,45,100,50),confidence:0.75}]
 assert.deepEqual(classifyRoofTarget({x:50,y:60},candidates),{kind:'match',index:1})
 assert.deepEqual(classifyRoofTarget({x:50,y:42},candidates),{kind:'none'})
 assert.deepEqual(classifyRoofTarget({x:50,y:45},candidates),{kind:'ambiguous'})
 assert.deepEqual(classifyRoofTarget({x:50,y:60},[...candidates,{pixels:box(30,50,60,20)}]),{kind:'ambiguous'})
})
