"""Synthetic GDAL fixture exercises the published browser fit, not real roof accuracy."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from osgeo import gdal
from prepare_roof_pilot_crop import sha, spatial_reference
from prepare_roof_surface_samples import prepare


class SurfaceSamples(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.png, self.capture, self.dsm, self.rights, self.plane, self.out = [
            self.root / name for name in ('roof.png', 'capture.json', 'surface.tif', 'rights.json', 'plane.json', 'out.json')]
        plain = gdal.GetDriverByName('MEM').Create('', 100, 60, 1, gdal.GDT_Byte)
        gdal.GetDriverByName('PNG').CreateCopy(str(self.png), plain)
        self.m = dict(imageSha256=sha(self.png), widthPx=100, heightPx=60, micrometresPerPixel=100000,
                      capturedOn='2025-07-08', nativeCrop=dict(epsg=7855,
                      cropTransform=[300030, .1, 0, 5900040, 0, -.1]))
        self.capture.write_text(json.dumps(self.m))
        self.vertices = [dict(x=200, y=-200), dict(x=9800, y=-200),
                         dict(x=9800, y=-5800), dict(x=200, y=-5800)]
        self.plane.write_text(json.dumps(dict(schemaVersion=1, kind='roof-surface-samples',
            jobId='fixture-job', planeNumber=1, frame='local-mm', units=['mm']*3, planeVertices=self.vertices,
            cropSha256=sha(self.png),cropMicrometresPerPixel=100000)))
        self.r = dict(sourceName='Synthetic DSM', sourceId='fixture-dsm', modelVersion='fixture-v1',
                      commercialMeasurementAllowed=True, permissionValidUntil='2099-01-01',
                      capturedAt='2025-07-08T12:00:00Z', verticalUncertaintyMm=10,
                      verticalDatum='AHD', surface='roof', sameBuildingAndPlaneConfirmed=True,
                      imageSha256=sha(self.png), permissionReference='Synthetic fixture only')
        self.make_dsm()

    def make_dsm(self, epsg=7855, unit='m', invalid=False, offset=0):
        ds = gdal.GetDriverByName('GTiff').Create(str(self.dsm), 24, 16, 1, gdal.GDT_Float32)
        ds.SetGeoTransform([300029 + offset,.5,0,5900041,0,-.5])
        ds.SetSpatialRef(spatial_reference(epsg))
        band = ds.GetRasterBand(1)
        band.SetUnitType(unit)
        band.SetNoDataValue(-9999)
        import struct
        zs = [100 + (5900041-(row+.5)*.5-5900040)/2 for row in range(16) for _ in range(24)]
        if invalid:
            zs[6*24+8] = -9999
        band.WriteRaster(0,0,24,16,struct.pack('384f', *zs),buf_type=gdal.GDT_Float32)
        band = ds = None
        self.r['sourceSha256'] = sha(self.dsm)
        self.rights.write_text(json.dumps(self.r))

    def run_tool(self):
        return prepare(self.dsm, self.rights, self.png, self.capture, self.plane, self.out)

    def test_mga_centres_convert_to_crop_frame_and_existing_fit(self):
        self.run_tool()
        result = json.loads(self.out.read_text())
        self.assertEqual(result['cropSha256'], sha(self.png))
        self.assertEqual(result['surfaceSha256'], sha(self.dsm))
        self.assertIn([1250,-1250,99375], result['samples'])
        run = subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict';
        import {readFileSync} from 'node:fs';
        import {fitSampledRoofPitch} from './packages/jobs/sampled-roof-pitch.ts';
        const raw=readFileSync(process.argv[1],'utf8'), d=JSON.parse(raw);
        const fit=fitSampledRoofPitch(raw,'fixture-job',1,d.planeVertices,{sha256:d.cropSha256,micrometresPerPixel:100000});
        assert.equal(fit.pitchCentidegrees,2657);
        assert.equal(fit.residualMm,0);
        """,str(self.out)],cwd=Path(__file__).resolve().parents[1],capture_output=True,text=True)
        self.assertEqual(run.returncode,0,run.stderr)
        old = self.out.read_bytes()
        with self.assertRaises(FileExistsError):
            self.run_tool()
        self.assertEqual(self.out.read_bytes(),old)

    def test_refuses_mismatched_zone_units_window_and_nodata(self):
        for kwargs in ({'epsg':7854},{'unit':'ft'},{'offset':100},{'invalid':True}):
            with self.subTest(kwargs=kwargs):
                self.make_dsm(**kwargs)
                with self.assertRaises(ValueError):
                    self.run_tool()
                self.assertFalse(self.out.exists())

    def test_refuses_terrain_and_wrong_crop(self):
        for changes in (dict(surface='terrain'),dict(imageSha256='0'*64),dict(sameBuildingAndPlaneConfirmed=False),
                        dict(permissionValidUntil='2000-01-01'),dict(commercialMeasurementAllowed=False)):
            with self.subTest(changes=changes):
                self.rights.write_text(json.dumps(self.r|changes))
                with self.assertRaises(ValueError):
                    self.run_tool()
                self.assertFalse(self.out.exists())
