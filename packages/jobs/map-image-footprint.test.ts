import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readMapImageFootprint,type MapCorner} from './map-image-footprint.ts'
const point:MapCorner=[144.28,-36.76],sha='a'.repeat(64)
const corners:MapCorner[]=[[144.2798,-36.7598],[144.2802,-36.7598],[144.2802,-36.7602],[144.2798,-36.7602]]
const fixture={schemaVersion:1,cornerOrder:['NW','NE','SE','SW'],imageSha256:sha,displayOnly:{epsg:4326,corners}}
test('display overlay requires the same image, explicit WGS84 corners and the confirmed point inside',()=>{
 assert.deepEqual(readMapImageFootprint(fixture,sha,point),corners)
 assert.throws(()=>readMapImageFootprint(fixture,'b'.repeat(64),point),/exact saved image/)
 assert.throws(()=>readMapImageFootprint({...fixture,displayOnly:{epsg:7844,corners}},sha,point),/WGS84/)
 assert.throws(()=>readMapImageFootprint(fixture,sha,corners[0]!),/must be inside/)
 assert.throws(()=>readMapImageFootprint(fixture,sha,[147,-36.76]),/must be inside/)
 assert.throws(()=>readMapImageFootprint({...fixture,displayOnly:{epsg:4326,corners:[corners[0],corners[2],corners[1],corners[3]]}},sha,point),/non-crossing/)
})
