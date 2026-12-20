# Roof AI model decision and Roboflow pilot (17 Dec 2026)

Hosted first trial: SAM 3 concept segmentation via Roboflow's documented fixed endpoint. Independent baseline: Grounding DINO (verify checkpoint licence) + Apache-2.0 SAM 2.1. Fine-tuning candidate: RF-DETR instance segmentation, Apache-2.0 core package/checkpoints, not proprietary plus/NAS or semantic variants. No evidence yet that any model wins on Australian metal roofs. COCO benchmarks are not roof benchmarks. Roboflow current free tier advertises 10 monthly credits and private projects; confirm SAM3 credit cost and model/data terms before sending. Disable optional workspace data licensing/training, confirm external processing and retention. No new billing or account created. SAM3 custom Meta licence must be reviewed for this deployment. Source image licence must separately permit commercial AI and third-party processing.

## One-image pilot (no browser API secret)
From a trusted workstation with Node 22.18+, set ROBOFLOW_API_KEY securely in the local environment, never in GitHub/browser/chat. Use the native calibrated PNG and full manifest produced by the existing survey GeoTIFF intake below. Both offline preflight and explicit send require the same verified native package; a hand-written scale-only manifest is no longer sufficient. Verify the actual source rights, workspace sharing settings and explicit send approval first. Only then run:
`node scripts/roboflow-pilot.mjs roof.png manifest.json result.json --send`
The explicit send flag submits one potentially billable request, never retries, writes result only to a new local file. No automatic selection. Import the identical PNG into job image evidence with commercial AI permission checked, paste result JSON in Import Roboflow roof candidates, preview correct candidate and use traced plane. Review and save draft. Exact image hash/dimensions checked, unsupported disconnected masks or invalid geometry rejected, exact collinear simplification only. Large/complex masks may require manual trace. Original response and candidate index retained in measurement revision; operator may edit geometry. No pitch/elevation invented. No automatic hosted inference or address imagery retrieval in the app yet.

## Evaluation
Use 30–50 separately rights-cleared Australian roofs initially, grouped by site; reserve held-out sites (no crop leakage). Include multi-building, shadows, trees, metal reflections, flat/gable/hip and different GSD. Independently verify selected building and ground truth, field measurements where available. Record correct-building rate, mask IoU, boundary error in metres, area error, rejection rate, latency and actual credits. Compare SAM3 against GroundingDINO/SAM2.1 under identical crops and ground truth; select model only after review. Train RF-DETR-Seg if zero-shot misses recurring cases; label building instance and roof planes separately, do not treat perimeter as plane segmentation. Fit planes from authorised DSM/LiDAR/XYZ model; no metric height from RGB alone. The numeric benchmark below exists; real held-out accuracy evidence and approved processing data still do not.

References: https://docs.roboflow.com/models/fr/supported-models/sam3 ; https://roboflow.com/pricing ; https://docs.roboflow.com/platform/billing-and-plans ; https://github.com/roboflow/rf-detr ; https://github.com/facebookresearch/sam3/blob/main/LICENSE ; https://github.com/facebookresearch/sam2 ; https://github.com/IDEA-Research/GroundingDINO .

## MMM-240 and MMM-267 offline evaluation

The pilot above remains on hold. No external transfers, inference or training until the business owner clears source rights, benchmark and approval gates. The offline comparison runs on numeric annotations only. The synthetic unit tests are software checks, not roof accuracy evidence.

Before collecting cases, register site pseudonym, capture date, provider and asset ID, source digest, licence version and evidence, attribution, permission for derived annotations, evaluation, training and external processing separately, expiry, privacy review and reviewer. Quarantine incomplete entries. Do not treat map access as ML permission. Keep originals and site mappings outside Git under controlled access. Split by property before cropping so neighbouring tiles, overlapping captures or later dates of the same property never cross splits. Reserve a blind test set and do not tune on it.

Stratify by Australian residential and commercial construction, roof material and form, resolution, shadows, vegetation, occlusion, multiple buildings and unusable views. Two reviewers should independently mark the intended building, visible roof boundary, planes and observed features. Adjudicate disagreements, retain unknown regions and identify cases requiring abstention. Record crop dimensions and scale. No height labels inferred from RGB.

Run `node scripts/compare-roof-masks.mjs /path/to/approved-numeric-cases.json`. For example, this synthetic comparison deliberately fails because the candidate loses a pixel.

```json
{
  "sites":[{"id":"demo","condition":"shadow","width":3,"height":2,"truth":{"building":"A","pixels":[0,1,3]}}],
  "baseline":{"model":"fixture-v1","predictions":[{"id":"demo","building":"A","pixels":[0,1,3]}]},
  "candidate":{"model":"fixture-v2","predictions":[{"id":"demo","building":"A","pixels":[0,1]}]}
}
```

Use zero-based row-major indices on identical crops. Replace truth with null when abstention is required and replace building and pixels with a nonempty reason for abstentions. Freeze dataset and model versions before comparison. Each case reports building selection, abstention and mask intersection over union. A lost correct selection, lost correct abstention, decreased IoU or change from missed to wrong building fails the comparison. Review regressions individually. This relative check establishes no absolute acceptance threshold. Plane and feature scoring, boundary distance, calibration and device benchmarking remain outstanding.

### Operator check before applying the outline

Preview a candidate on the source image and explicitly confirm that it is the correct building for the job. The model score is not a building match or an accuracy claim. Switching candidates, editing the trace or replacing the result requires a fresh confirmation. If the result JSON changes, its earlier AI trace cannot be used as manual geometry: reselect a valid candidate or reject the trace and start clean. The original image and AI response remain linked when the reviewed draft is saved. Fixture-only verification does not qualify local aerial rights or model accuracy.

### Offline regression and dataset preflight (MMM-304)

The eight numeric cases in `fixtures/roof-ai/selection-benchmark-synthetic.json` are constructed annotations/predictions, not model runs: adjacent roofs, tree occlusion, deep shadow, metal glare, no match, uncertain anchor, overlapping candidates and crop edge. Run the existing comparator:

```sh
node scripts/compare-roof-masks.mjs fixtures/roof-ai/selection-benchmark-synthetic.json
node scripts/validate-roof-ai-dataset.mjs fixtures/roof-ai/synthetic-dataset-manifest.json
npm test
```

Wrong-building and false-positive rows have no outline IoU. Report correct/wrong/missed counts over expected buildings, total abstentions (including missed targets), correct abstentions and unsafe proposals over required abstentions, then IoU only over correct-building outlines with its denominator. A safe rejection on an existing target is still a missed proposal, not necessarily an unsafe decision. The synthetic fixture and intentionally regressed CLI run test the evaluator, not performance or model selection.

The dataset validator requires explicit synthetic/real mode, unique asset IDs, SHA-256 declarations, split assignments and group IDs for site, geographic block, capture and overlap. It rejects cross-split group/hash reuse and missing train/valid/test/blind splits. Real entries require exact source asset ID, capture date, CRS, positive GSD (mm/pixel), written terms reference, rights reviewer, review date and expiry (null only for confirmed no expiry). All rights must be explicitly true: commercial display, crop, original storage, cache, inference, evaluation, Roboflow upload, training, label retention and commercial derived geometry. Evaluation split entries require independently reviewed truth references. Unknown/denied rights block preflight.

The preflight checks declared metadata only: it does not authenticate terms, read original imagery, verify hashes against bytes, establish geographic groups, validate calibration or approve external transfers. Review grouping and rights against the actual assets; keep site mappings, imagery and real manifests outside Git. A single approved pilot capture is not a four-split dataset. No model or cloud service is selected by these checks; separate explicit approval is still required to send or train. Pitch remains unknown without independent field or suitable 3D evidence. Manual tracing is fallback, not completion of the aerial/AI track.

### Offline intake for one survey GeoTIFF

Run these on a trusted workstation with Python 3.11+ and GDAL's Python bindings (for example, Ubuntu's system Python with `python3-gdal`). This is separate from the four-split training dataset. Keep the original GeoTIFF, declaration, native crop and receipt outside Git. The declaration records asset-specific permission; it is not a substitute for reviewing actual terms or confirming operator authority before any send.

The local declaration requires `sourceSha256` (exact GeoTIFF bytes), `sourceName`, `licence`, `providerImageId`, `capturedOn` (YYYY-MM-DD), `horizontalAccuracyMm` (reported by the supplier), `permissionReference`, and `permissionValidUntil` (review-by date, YYYY-MM-DD, not later than any licence expiry). Explicitly confirm `displayAndMeasureAllowed`, `commercialAiAllowed`, and `cloudUploadAllowed`. Inference permission does not imply training rights.

```sh
# Example native window: zero-based column 120, row 80, width 400, height 200.
python3 scripts/prepare_roof_pilot_crop.py original.tif rights.json 120 80 400 200 pilot-intake
node scripts/roboflow-pilot.mjs --preflight pilot-intake/roof.png pilot-intake/manifest.json pilot-intake/receipt.json
```

Select a crop covering the target and adjacent roof. Intake only supports 8-bit RGB north-up square-pixel MGA zone 54/55 orthophotos (GDA94 or GDA2020) with complete pixels in the crop, no warp or resampling. The adapter checks every output band against its native input window and writes a plain PNG without source georeferencing; the separate sidecar retains native offsets, both affines, reported accuracy, and both file hashes. See [GDAL's affine reference](https://gdal.org/en/stable/tutorials/geotransforms_tut.html). The offline receipt rechecks the PNG bytes and internally consistent metadata without a key, upload, or inference; it does not reopen the GeoTIFF or authenticate the declaration. Keep the package together; rerun preparation from the original if provenance is unclear. Only the PNG is eligible to send after separate approval, never the sidecar or receipt.

Use the PNG and declared scale in the existing image editor and compare the reviewed outline against independently measured plan lengths and area, not a trace from the same raster. The 10 × 5 m fixture describes projected grid extent, not proof of roof accuracy or surveyed ground distance. Do not infer pitch or release manufacturing inputs from the crop.


### Review a native pilot in the existing editor

This review is entirely local. It reuses the native intake and CLI preflight checks; it does not crop, resample, infer, authenticate a licence or replace the eight-case evaluator.

1. Save the exact native PNG as job image evidence in Calibrated image tracing. Copy source name, licence, ground scale (manifest micrometresPerPixel divided by 1000 in mm/pixel), provider image ID, capture date and reported horizontal accuracy from the manifest. Confirm rights only after checking them.
2. Enable **Verify native survey pilot against independent field measurements**. Paste the full native manifest and an independent reference record. Keep the actual dated survey/field sketch and original raster separately outside Git. The example below is synthetic; replace every field with the real record. The reference must identify the same roof independently of the prediction, not by measuring the same raster.
3. After verification, import the result envelope from the separately approved run. Preview candidates. A unique interior target pixel must identify the independently known roof: a wrong, ambiguous, absent or crop-clipped proposal cannot pass the pilot gate. A rejected mask makes the candidate set incomplete. Confirm the correct building and that the field dimensions correspond to the selected candidate's numbered vertices. Edit the trace and reconfirm. If the corner count changes, this pilot requires a fresh mapping rather than guessing correspondences.
4. Compare original and edited horizontal lengths and projected-grid plan areas against the separately measured values. Account for source accuracy, grid-to-ground scale differences, and field uncertainties before any accuracy judgment; there is no automatic tolerance pass. Download the comparison JSON locally after confirmation and retain it beside the intake and original result. It is not automatically synchronised as part of the measurement revision.
5. Use the traced plane and save the reviewed **draft**. Original response and candidate index remain linked through the existing provenance path. A new AI candidate clears any previously entered pitch/3D inputs. Pitch and surface area remain unknown without separate verified evidence; this report cannot authorise manufacturing.

Example independent reference record (integer pixel and millimetre units, 1-based vertex numbers; synthetic values only):

```json
{
  "schemaVersion": 1,
  "imageSha256": "<exact native PNG SHA-256>",
  "providerImageId": "<exact capture asset ID>",
  "independent": true,
  "method": "field",
  "measuredOn": "2026-12-20",
  "referenceId": "<dated independent field sketch ID>",
  "buildingReference": "<independently identified intended building>",
  "targetPixel": {"x": 20, "y": 20},
  "planAreaMm2": 26910000,
  "areaUncertaintyMm2": 200000,
  "checks": [
    {"label": "eave", "fromVertex": 1, "toVertex": 2, "lengthMm": 6900, "uncertaintyMm": 20},
    {"label": "run", "fromVertex": 2, "toVertex": 3, "lengthMm": 3900, "uncertaintyMm": 20}
  ]
}
```

The target pixel is an independently identified interior point on the intended building; use the source image and field/site identification, not the model's confidence. Lengths and area are horizontal projected-plan equivalents with documented uncertainty, not sloping sheet lengths. The first real comparison is an individual pilot, not a model benchmark.

```sh
npm test
npm run build
python3 -B -m unittest discover -s scripts -p test_roof_pilot_crop.py
npx playwright test tests/native-roof-pilot.spec.ts tests/ai-outline.spec.ts
```

In the editor, choose the roof PNG first, then **Fill capture details from manifest (optional)** to verify the exact bytes and fill editable calibration and source fields. Verify the actual rights yourself; the permission checkboxes stay unchecked. Open the manifest, field reference and Roboflow result files directly in the comparison, or paste JSON when needed. Files are read on-device; none of these controls runs inference or sends imagery.

#### Check a native crop's map placement without sending coordinates

Preparation also writes a private `footprint.json`, bound to the exact GeoTIFF and PNG digests. Each corner is a pixel **outer boundary**, ordered NW, NE, SE, SW. Native MGA metres, transformed GDA2020 longitude/latitude (EPSG:7844), and separately transformed WGS84 display coordinates (EPSG:4326) are distinct. The geographic coordinates are for placement, never measuring lengths or area. See the [GDAL spatial-reference tutorial](https://gdal.org/en/stable/tutorials/osr_api_tut.html).

An optional `sourceEpsg` in the rights declaration must match the file's CRS. For a known, independently located GDA2020 reference point on a GDA2020/MGA crop, pass `--target private-target.json`. The record contains `epsg: 7844` plus numeric `longitude` and `latitude`. Do not relabel WGS84 points as GDA2020. A target outside the native crop is refused without producing a package. A point inside means the crop contains that point, **not** that a candidate mask is the correct roof. Without a target, placement remains unverified. PNG and calibration remain usable for permitted manual tracing independently of map placement.

Keep `footprint.json`, the original raster and the private target local. The PNG used for an explicitly authorised pilot still contains no georeferencing. This is offline verification, not live imagery retrieval, an in-app overlay or a survey sign-off.

### Synthetic capture and selection handoff

The seven `fixtures/roof-ai/continuation-*.json` files are the exact shared fictional fixture bundle. The selection tests use the existing evaluator and anchor fixture path. The other files provide expected results, not a production data schema or proof that every described behaviour ships.

```sh
node scripts/compare-roof-masks.mjs fixtures/roof-ai/continuation-selection.json  # exit 0
node scripts/compare-roof-masks.mjs fixtures/roof-ai/continuation-regression.json # exit 1, intentional
node --test packages/jobs/vision-evaluation.test.ts
```

The baseline chooses a shed instead of the requested house. The reviewed fixture has one correct roof, one safe miss, one required abstention and no wrong or unsafe selections. The deliberately regressed fixture fails all three cases. The address pin identifies neither roof; a separate explicit target can suggest either before review. In the synthetic replacement fixture, applying the old pixel polygon to the new capture would report 15 m² instead of 60 m². The fixture proves the transform arithmetic, not the continuity of a real roof over time.

### Ground-calibrated mask errors

Add optional positive integer `groundSampleDistanceMm` to an offline benchmark case **only** for a validated, square-pixel ground-calibrated grid. Legacy inputs remain unchanged. Do not apply the size from a street map, an unverified PNG or a resampled archive display tile. For the correct building, the same comparator adds symmetric maximum distance between discrete boundary pixel centres, signed plan-area error (mm²) and absolute relative area error. Wrong buildings and abstentions get no physical score. Deterioration in either absolute area error or boundary distance flags a regression even when IoU is unchanged. No real-roof tolerance or sloped area is implied.

The distance transform evaluates bounded rasters up to 4,194,304 pixels, with both axes at most 8,192. Invalid grids or scales are rejected. The synthetic benchmark tests compare against known dimensions and an independent small-mask brute-force oracle, and include a larger case beyond a pairwise workload budget.

`importOfflineMask` adapts normalized synthetic SAM 3 or RF-DETR envelopes for the existing evaluator. It checks an independently established capture and crop identity, exact dimensions and identity pixel transform, and preserves model/version provenance. This is not a native provider parser, does not authenticate a claim about the model, and does not upload, infer or approve geometry.

```sh
node --test packages/jobs/vision-{evaluation,physical,import}.test.ts
```
