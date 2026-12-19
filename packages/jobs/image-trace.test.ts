import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateImageCalibration,traceToLocalPlane} from './image-trace.ts'
const calibration={widthPx:1000,heightPx:800,micrometresPerPixel:50000,sourceName:'Operator orthophoto',licence:'Written permission',displayAndMeasureAllowed:true,aiAllowed:false}
test('calibrated raster pixels become local integer mm with upward-positive Y',()=>{
 const points=traceToLocalPlane(calibration,[{x:100,y:200},{x:300,y:200},{x:300,y:400},{x:100,y:400}])
 assert.deepEqual(points,[{x:5000,y:-10000},{x:15000,y:-10000},{x:15000,y:-20000},{x:5000,y:-20000}])
})
test('no commercial measurement permission, invalid scale or excessive dimensions rejected',()=>{
 for(const c of [{...calibration,displayAndMeasureAllowed:false},{...calibration,micrometresPerPixel:0},{...calibration,sourceName:''},{...calibration,widthPx:1000000},{...calibration,micrometresPerPixel:100000000}])assert.throws(()=>validateImageCalibration(c))
})
test('out of image bounds and invalid projected geometry rejected',()=>{
 assert.throws(()=>traceToLocalPlane(calibration,[{x:100,y:100},{x:1200,y:100},{x:100,y:200}]))
 assert.throws(()=>traceToLocalPlane(calibration,[{x:10,y:10},{x:50,y:50},{x:50,y:10},{x:10,y:50}]))
})
