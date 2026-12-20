import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summarizeJobSync} from './sync-dashboard.ts'
import type {OutboxEntry} from './sync.ts'

test('sync status keeps another job queued when one needs review',()=>{
 const row=(id:string,job:string,state:OutboxEntry['state'],attempts?:number)=>({id,state,attempts,mutation:{job:{id:job}}} as OutboxEntry)
 const result=summarizeJobSync([
  row('1','a','conflict'),row('2','a','failed'),row('3','a','pending'),
  row('4','b','pending'),row('5','b','pending',1),row('6','b','applied'),row('7','c','superseded')
 ],['a','d'])
 assert.deepEqual([...result.values()],[
  {jobId:'a',queued:1,retry:0,conflict:1,failed:1,held:true},
  {jobId:'b',queued:1,retry:1,conflict:0,failed:0,held:false},
  {jobId:'d',queued:0,retry:0,conflict:0,failed:0,held:true},
 ])
})
