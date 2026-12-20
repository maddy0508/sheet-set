"""Run locally: /usr/bin/python3 -m unittest discover -s scripts -p test_roof_pilot_crop.py."""
import json
import os
from datetime import date, timedelta
from pathlib import Path
import subprocess
import tempfile
import unittest

from osgeo import gdal, osr

from prepare_roof_pilot_crop import prepare, sha

ROOT = Path(__file__).resolve().parents[1]


class PilotCrop(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source, self.rights, self.out = [self.root / name for name in ("source.tif", "rights.json", "out")]
        self.declarations = dict(
            sourceName="Synthetic", licence="Fixture only", providerImageId="fixture", permissionReference="local fixture",
            capturedOn="2025-01-01", horizontalAccuracyMm=45,
            permissionValidUntil=(date.today() + timedelta(days=2)).isoformat(),
            displayAndMeasureAllowed=True, commercialAiAllowed=True, cloudUploadAllowed=True,
        )

    def create(self, epsg=7855, transform=(300000, .025, 0, 5900000, 0, -.025), nodata=False, size=(540, 310)):
        ds = gdal.GetDriverByName("GTiff").Create(
            str(self.source), *size, 3, gdal.GDT_Byte, options=["PHOTOMETRIC=RGB"]
        )
        crs = osr.SpatialReference()
        crs.ImportFromEPSG(epsg)
        ds.SetSpatialRef(crs)
        ds.SetGeoTransform(transform)
        for i in range(1, 4):
            b = ds.GetRasterBand(i)
            b.WriteRaster(0, 0, *size, bytes((x + 3*y + 17*i) % 256 for y in range(size[1]) for x in range(size[0])))
            if nodata:
                b.SetNoDataValue(0)
        ds = None
        self.declarations["sourceSha256"] = sha(self.source)
        self.rights.write_text(json.dumps(self.declarations))

    def crop(self, width=400):
        prepare(self.source, self.rights, 120, 80, width, 200, self.out)

    def preflight(self):
        env = {k: v for k, v in os.environ.items() if k != "ROBOFLOW_API_KEY"}
        # Fail if this code path ever tries to call fetch, even if a key check is later bypassed.
        forbid = self.root / "forbid-fetch.mjs"
        forbid.write_text("globalThis.fetch = () => { throw Error('Network prohibited in test'); };")
        return subprocess.run(
            ["node", "--import", str(forbid), str(ROOT / "scripts/roboflow-pilot.mjs"),
             "--preflight", str(self.out / "roof.png"), str(self.out / "manifest.json"), str(self.root / "receipt.json")],
            capture_output=True, text=True, env=env,
        )

    def test_native_window_and_offline_receipt(self):
        self.create()
        self.crop()
        png = gdal.Open(str(self.out / "roof.png"))
        self.assertEqual((png.RasterXSize, png.RasterYSize), (400, 200))
        for i in range(1, 4):
            self.assertEqual(png.GetRasterBand(i).ReadRaster(),
                             bytes((x + 3*y + 17*i) % 256 for y in range(80, 280) for x in range(120, 520)))
        self.assertIsNone(png.GetSpatialRef())
        self.assertIsNone(png.GetGeoTransform(can_return_null=True))
        p = self.preflight()
        self.assertEqual(p.returncode, 0, p.stderr)
        receipt = json.loads((self.root / "receipt.json").read_text())
        self.assertEqual(receipt["nativeCrop"]["cropTransform"], [300003, .025, 0, 5899998, 0, -.025])
        self.assertEqual(receipt["imageSha256"], sha(self.out / "roof.png"))
        self.assertEqual(receipt["sourceSha256"], sha(self.source))
        self.assertEqual(receipt["micrometresPerPixel"], 25000)
        self.assertAlmostEqual(receipt["widthPx"] * receipt["heightPx"] * (.025 ** 2), 50)
        app = subprocess.run(["node", "--input-type=module", "-e", """
          import assert from 'node:assert/strict'
          import {readFileSync} from 'node:fs'
          import {traceToLocalPlane} from './packages/jobs/image-trace.ts'
          import {measurePlane} from './packages/jobs/roof-geometry.ts'
          const m=JSON.parse(readFileSync(process.argv[1]))
          const outline=traceToLocalPlane({...m,aiAllowed:true},[
            {x:0,y:0},{x:400,y:0},{x:400,y:200},{x:0,y:200}
          ])
          const roof=measurePlane(outline,null)
          assert.deepEqual(roof.edgeLengthsMm,[10000,5000,10000,5000])
          assert.equal(roof.planAreaMm2,50_000_000)
          assert.equal(roof.surfaceAreaMm2,null)
        """, str(self.out / "manifest.json")], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(app.returncode, 0, app.stderr)
        self.assertNotEqual(self.preflight().returncode, 0)  # never overwrite a receipt

    def test_png_identity(self):
        self.create()
        self.crop()
        png = self.out / "roof.png"
        png.write_bytes(png.read_bytes() + b"altered")
        self.assertIn("Image identity", self.preflight().stderr)

    def test_wrong_offset(self):
        self.create()
        self.crop()
        path = self.out / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["nativeCrop"]["x"] += 1
        path.write_text(json.dumps(manifest))
        self.assertIn("offset do not match", self.preflight().stderr)

    def test_invalid_source_geometry(self):
        cases = [
            (4326, (142, .025, 0, -36, 0, -.025), "MGA"),
            (3857, (0, .025, 0, 0, 0, -.025), "MGA"),
            (7855, (300000, .025, 0, 5900000, .001, -.025), "north-up"),
            (7855, (300000, .025, 0, 5900000, 0, -.051), "square-pixel"),
        ]
        for epsg, transform, error in cases:
            with self.subTest(epsg=epsg, transform=transform):
                self.create(epsg, transform)
                with self.assertRaisesRegex(ValueError, error):
                    self.crop()

    def test_invalid_bounds_and_nodata(self):
        self.create(nodata=True)
        with self.assertRaisesRegex(ValueError, "bounds"):
            self.crop(width=500)
        with self.assertRaisesRegex(ValueError, "nodata"):
            self.crop()

    def test_identical_mga_crops_map_to_different_zones(self):
        expected = [(141.00002223, -36.14474515), (141.00008893, -36.14474515),
                    (141.00008893, -36.14478121), (141.00002223, -36.14478121)]
        target = self.root / "target.json"
        for epsg, offset in ((7854, 0), (7855, 6)):
            with self.subTest(epsg=epsg):
                self.create(epsg, (500000, .1, 0, 6000000, 0, -.1), size=(100, 100))
                target.write_text(json.dumps({"epsg": 7844, "longitude": 141.00005558 + offset, "latitude": -36.14476318}))
                directory = self.root / str(epsg)
                prepare(self.source, self.rights, 20, 30, 60, 40, directory, target)
                footprint = json.loads((directory / "footprint.json").read_text())
                self.assertEqual(footprint["native"], {"epsg": epsg, "corners": [
                    [500002, 5999997], [500008, 5999997], [500008, 5999993], [500002, 5999993]
                ]})
                self.assertEqual(footprint["placement"], "target-inside-crop-not-roof-verified")
                self.assertEqual(footprint["imageSha256"], sha(directory / "roof.png"))
                self.assertEqual(footprint["sourceSha256"], sha(self.source))
                self.assertEqual(footprint["displayOnly"]["epsg"], 4326)
                self.assertEqual(footprint["gda2020"]["epsg"], 7844)
                for actual, (lon, lat) in zip(footprint["gda2020"]["corners"], expected, strict=True):
                    self.assertAlmostEqual(actual[0], lon + offset, places=7)
                    self.assertAlmostEqual(actual[1], lat, places=7)

    def test_wrong_zone_target_and_conflicting_crs_leave_no_crop(self):
        self.create(7854, (500000, .1, 0, 6000000, 0, -.1), size=(100, 100))
        target = self.root / "target.json"
        target.write_text(json.dumps({"epsg": 7844, "longitude": 147.00005558, "latitude": -36.14476318}))
        with self.assertRaisesRegex(ValueError, "outside the native crop"):
            prepare(self.source, self.rights, 20, 30, 60, 40, self.out, target)
        self.assertFalse(self.out.exists())
        target.write_text(json.dumps({"epsg": 4326, "longitude": 141.00005558, "latitude": -36.14476318}))
        with self.assertRaisesRegex(ValueError, "requires explicit GDA2020"):
            prepare(self.source, self.rights, 20, 30, 60, 40, self.out, target)
        self.assertFalse(self.out.exists())
        self.rights.write_text(json.dumps({**self.declarations, "sourceEpsg": 7855}))
        with self.assertRaisesRegex(ValueError, "Declared source CRS does not match"):
            prepare(self.source, self.rights, 20, 30, 60, 40, self.out)
        self.assertFalse(self.out.exists())

    def test_preparation_cli_writes_bound_footprint_with_unknown_target(self):
        self.create()
        command = ["/usr/bin/python3", str(ROOT / "scripts/prepare_roof_pilot_crop.py"),
                   str(self.source), str(self.rights), "120", "80", "400", "200", str(self.out)]
        run = subprocess.run(command, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        footprint = json.loads((self.out / "footprint.json").read_text())
        self.assertEqual(footprint["placement"], "target-not-checked")
        self.assertEqual(footprint["imageSha256"], sha(self.out / "roof.png"))

    def test_invalid_capture_declarations(self):
        for key, value, error in [
            ("sourceSha256", "bad", "does not match"),
            ("commercialAiAllowed", False, "permission must be declared"),
            ("permissionValidUntil", "2025-01-01", "expired"),
        ]:
            with self.subTest(key=key):
                self.create()
                self.rights.write_text(json.dumps({**self.declarations, key: value}))
                with self.assertRaisesRegex(ValueError, error):
                    self.crop()


if __name__ == "__main__":
    unittest.main()
