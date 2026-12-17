import {test} from 'node:test'
import assert from 'node:assert/strict'
import {searchVicmapWithRetry} from './vicmap.ts'
test('only transient failures retry with bounded exponential delays',async()=>{
 let calls=0;const delays:number[]=[]
 const fetcher:typeof fetch=async()=>{calls++;return calls<3?new Response('',{status:503}):Response.json({spatialReference:{wkid:4326},features:[]})}
 assert.deepEqual(await searchVicmapWithRetry('125 High Street Heathcote',fetcher,async ms=>{delays.push(ms)}),{candidates:[],truncated:false})
 assert.equal(calls,3);assert.deepEqual(delays,[500,1000])
})
test('invalid queries and permanent HTTP failures do not retry',async()=>{
 let calls=0
 const request:typeof fetch=async()=>{calls++;return new Response('',{status:400})}
 await assert.rejects(searchVicmapWithRetry('bad',request));assert.equal(calls,0)
 await assert.rejects(searchVicmapWithRetry('125 High Street Heathcote',request));assert.equal(calls,1)
})
