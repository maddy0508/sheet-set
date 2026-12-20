import assert from 'node:assert/strict'
import {test} from 'node:test'
import {r1,r2} from '../../tests/fixtures/roof-annotation-render.ts'
import {roofFeaturesRevision} from './roof-features.ts'
import {roofFeatureView} from './roof-feature-view.ts'
test('annotation view selects the exact saved roof, not newest project annotations',()=>{
 const a=roofFeaturesRevision(r1,1,'2026-12-20T00:00:00Z',[{kind:'skylight',id:'a',plane:1,xMm:1500,yMm:1300,widthMm:510,lengthMm:820,source:'field A'}])
 const b=roofFeaturesRevision(r1,2,'2026-12-20T00:01:00Z',[{...a.features[0]!,id:'b',source:'field B'}])
 const removed=roofFeaturesRevision(r1,3,'2026-12-20T00:02:00Z',[])
 assert.equal(roofFeatureView(r1,[a,b]).marks.length,1)
 assert.deepEqual(roofFeatureView(r1,[a,b]).marks[0]!.points,[{x:1500,y:1300}])
 assert.match(roofFeatureView(r1,[a,b]).marks[0]!.label,/Feature r2/)
 assert.deepEqual(roofFeatureView(r2,[a,b]).marks,[])
 assert.deepEqual(roofFeatureView(r1,[a,b,removed]).marks,[])
})
