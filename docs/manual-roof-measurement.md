# Manual roof geometry — initial vertical slice
Job-linked, local IndexedDB revision history for a single roof plane. Numeric input uses local Cartesian integer millimetres, at most 100 vertices and coordinates bounded to ±1 km. The engine closes the polygon implicitly, rejects repeated vertices, crossings/touches and backtracking. Shoelace area is exact to half a square millimetre before rounding; display is square metres to 2 decimals. Each projected edge length is rounded to the nearest mm, perimeter sums rounded edges. Single-plane surface area uses the unrounded projected area divided by cos(pitch), rounded to nearest square mm; blank pitch leaves surface unknown. Pitch is integer hundredths of a degree. Cross-runtime floating-point equivalence for slope/edge rounding is not yet qualified; this is draft estimating math, not manufacturing release. No map distance, imagery, overhang, capping, sheet layout, overlapping plane aggregation or manufacturing acceptance is inferred. Local history is append-only with optimistic revision check. Backend sync for roof measurements is not yet implemented. No new dependencies. Numeric fallback stays available independently of imagery licensing and AI availability.

## Touch-first multi-plane correction (MMM-244 / MMM-266 / MMM-279)

The current roof workspace edits the same local-mm plane inputs as numeric entry; it does not create a second geometry engine. Select a plane using its numbered button or the plan, then drag a vertex. The touch editor uses 100 mm placement/movement increments; the coordinate textarea still accepts exact whole millimetres. Choose a vertex (or None to append), tap Add vertex by tapping, then tap the plan. During initial placement the frame stays fixed until three vertices are entered. Remove selected vertex, Undo roof edit (last 50 draft changes), Discard measurement edits and Fit plan are available. The zoom is centred and deliberately has no pan gesture; fit or zoom out to recover off-screen vertices.

The source imagery remains in its original calibrated-image panel. The plan uses a separate editable polygon overlay; a gold dashed outline shows the original imported/AI geometry when available. Source restoration is a draft operation, not approval. If a wrong building/frame was selected, start a new manual frame or restore a previous saved revision. Saved source references and original image evidence are not deleted. Restoring a previously saved revision and saving creates a new revision. A new revision records the current canonical geometry with the existing optimistic concurrency check; self-crossing, overlapping or otherwise invalid planes cannot replace the saved roof. A touch gesture in progress also blocks conflicting saves and app restart. No automatic release of AI/image-linked geometry: a separate manual field measurement and the existing local review remain required.

Area and selected plane edge comparisons use the canonical calculation. Review changes in pitch, vertices, plan/sloped areas and prior takeoff/estimate revision warnings; existing quotes are immutable. A new takeoff remains restricted to supported geometry and existing draft rules. This slice does not implement plane split/merge, feature annotations beyond existing edge lengths, scaled print/export, full pan, or a physical Android/hosted acceptance test.

Synthetic browser regression: `tests/touch-roof-editor.spec.ts` uses a 390 CSS-pixel touchscreen Chromium context, two adjoining 10 m × 5 m planes, independently calculated 128.45 m² at 30°/45° and 110.94 m² at 30°/20°. It tests invalid draft rejection, undo, offline recovery, a CDP touchscreen vertex drag producing a 37.50 m² trapezoid plus the unchanged 50 m² plane, add/remove and prior revision restoration. `tests/ai-outline.spec.ts` checks raw AI proposal, image bytes and prior quote/estimate/takeoff snapshots across correction, wrong-frame undo and proposal restoration. Neither browser test is physical-device or manufacturing evidence.

### Saved topology corrections and draft plan export

In the roof editor, save a valid geometry revision first. With explicit pitch, fall
direction and first-vertex elevation on the selected plane, **Split or merge
planes** offers a bounded diagonal split between two existing non-adjacent
boundary vertices of a convex plane. For a merge, choose a different plane:
the two planes must share exactly one matching full edge, have identical pitch
and fall, agree on elevation datum within half a millimetre of anchor rounding,
and have a convex combined outline. Unsupported input is rejected without
replacing the saved measurement. These operations preserve exact projected area;
new vertex anchors are rounded to the existing whole-mm contract. Both operations
are undoable. Save independent vertex or pitch changes separately from topology operations; the operation chain is replayed against the saved source to validate the new revision. Save records the operations and the source revision, without
altering previous measurements or the original image/AI proposal. An imported
or AI-linked proposal remains draft-only. Existing review and release gates
still apply. Complex cuts, holes, multi-edge unions and arbitrary splitting
are not supported by these controls.

**Saved roof plan PDF** offers the latest saved measurement or an explicit
historical revision. The A4 draft contains a metric vector plan, physical
scale bar, plane references, pitch, horizontal boundary dimensions, source
and revision identifiers. It excludes unsaved edits and is marked **NOT FOR
MANUFACTURE**, even for previously reviewed geometry. It can be generated
offline from saved local records. Print at actual size (100%); check the
scale bar if printer settings resize it. This is not a released sheet-cut
schedule, capping schedule or manufacturing drawing.

Synthetic browser regression (390 × 844 Chromium touch emulation):
a 10,000 × 5,000 mm plane at 45° produces 14 sheets / 99,708 mm of draft stock
and a $1,246.35 quote at $12.50/m (no tax). Moving its third vertex to
(5,000, 5,000) gives 37.50 m² plan area and, from independent strip-envelope
lengths, 14 sheets / 79,909 mm / $998.86. The earlier estimate and quote
remain unchanged. Recalculate from the new reviewed revision before quoting;
a subsequent concave draft is saved but automatic stock/capping and quoting
remain blocked. Split/merge and historical PDF download are also exercised
offline. This is browser evidence, not physical Android or hosted validation.

### Saved field checks

Open **Check plane … against field measurements**, choose the horizontal edge, enter the field length and your tolerance in whole millimetres, and record the evidence reference. **Save field check** keeps the comparison with that saved measurement revision and edge on this device. A saved discrepancy blocks local measurement sign-off until that edge is rechecked within the entered tolerance. It never prevents editing or saving a roof draft. Save geometry edits first and run new comparisons against that revision; checks are not copied to different geometry. The latest recorded check per edge is used for the next sign-off. Previously signed snapshots retain the comparisons used at the time.

Checks are included in encrypted device backups and are not synchronised to other devices. Sign-off is for estimating only, not manufacture. No default tolerance or measurement accuracy is inferred.

A pitch-only edit does not clear a pending field discrepancy. The sign-off panel identifies the earlier revision and the exact edge that needs a new field check. It matches only a unique horizontal edge on an unchanged plan boundary in the same source frame, regardless of where vertex numbering starts. A later in-tolerance recheck of that same edge resolves the earlier block. If the match is not unique or the boundary changed, the panel flags the earlier comparison for manual review rather than carrying its values to different geometry.

### Enter one measured rectangular plane without plotting points

For a new job with an empty roof, open **Quick rectangular roof plane**. Enter the width along the eave, the horizontal plan run (not the slope length) and measured pitch, if known. **Use rectangle** fills the normal draft editor using a local frame aligned to the fall and an arbitrary zero at the eave. The inputs are not a surveyed height or compass bearing. Review the outline, **Save measurement draft**, then use the existing draft takeoff and pricing controls. This does not modify a saved revision, invent pitch, or sign anything off. Use the regular roof editor for more than one plane or an irregular boundary.

### Draft roof feature annotations

Under **Roof feature annotations**, save a skylight marker inside one saved plane, the separately observed width/length and an evidence reference. This is an annotation, not a cutout. For a valley, explicitly select a shared edge between two planes and describe your evidence; the edge length shown is projected, not an approved capping length. Annotations do not affect materials, estimates, plan PDFs or manufacture.

Every save appends a snapshot bound to the exact roof revision. Changing the roof leaves the earlier snapshots in history and makes those annotations review-required, even when an edge's endpoints look the same. Review an earlier feature against the new roof and record new evidence; the valley requires a fresh edge selection. A removed annotation is omitted from the new snapshot, not erased from older snapshots. These records are device-only, can reopen offline and are carried in the encrypted backup. Other feature types and an AI feature import are not part of this annotation workflow.

### Mixed-pitch quote continuity fixture

The phone-width `tests/mixed-roof-quote-history.spec.ts` combines adjoining 45° and 30° planes on one observed ridge. At the fixture's 1,000 mm cover width and 50 mm draft stock allowance, the original geometry uses 47,164 mm of stock across eight blanks and prices at $631.55 with its explicit fixture rates and no GST. This is a draft test, not a product rule or manufacturing quantity.

When the operator corrects the second plane but leaves its pitch unknown, the plan revision can be saved while automatic takeoff, estimating and new quote creation are blocked. The earlier draft and archived PDF remain unchanged. After the operator provides pitch and explicitly reviews the new revision, the fixture recalculates 42,548 mm of stock and a $573.85 draft; quote history and the original PDF remain intact after offline reopen. No customer communications, issued documents, payments, inference or hosted/device validation are involved.

If the automatic takeoff is blocked by incomplete 3D inputs, the takeoff identifies each affected saved plane and the values missing from it. Use the button beside a plane to open its first missing input in the roof editor. This never supplies a default pitch or changes a saved measurement; the operator must enter evidence and save it before recalculating.

When an existing quote no longer matches the current job inputs, the new-quote panel identifies the first thing to fix. It can lead to the affected roof measurements, the takeoff form or the recalculated estimate. These buttons only move focus; they never save revised prices, change the entered quote scope or overwrite previously saved documents.

### Unfinished manual roof recovery

The browser can keep unfinished typed manual roof vertices, pitch, fall direction and first-vertex elevation on this device. The recovery offer belongs to the exact job, workspace and saved base roof revision. It does not modify saved data when the job reopens. Review and explicitly restore the unfinished text, then save it as a normal measurement draft. If another tab saved a newer roof, the older unfinished copy cannot be applied. An already open tab does not replace a newer recovery copy belonging to another tab.

This recovery does not transfer AI proposals, images, topology histories, sign-off, or licensed evidence, and is not a sync or backup. If it cannot keep the draft, the editor reports that limitation. Unsaved field changes should still be saved before deliberately closing the app.

### Saved feature marks on the plan

Saved skylights appear as symbolic markers, not openings or inferred cutouts. A reviewed valley appears along its exact saved shared edge. Labels identify the roof and feature revision; the legend distinguishes draft marks and marks needing review when the outline is edited. Changing to a new saved roof does not carry previous marks forward. Re-review features for that roof from the existing feature history.

Saved roof plan PDF has an optional draft-feature layer. It reads the existing annotation history for the selected roof revision only, including offline. It never reads from the current unsaved drawing or a newer roof. Measurements, takeoff and commercial records are not affected. Physical print scale still needs a ruler check at actual size.

Removing a saved skylight or valley requires a short reason. It removes only that mark from the current plan and draft feature labels. The previous annotation and the reason remain in saved history and encrypted backups. Measurements, material quantities and PDFs for other saved roof revisions are unaffected.

### AI roof selection from a confirmed property

In Maps, confirm the property and attach a permitted, calibrated image with its matching survey footprint. Mark a point inside the correct roof on that image (or enter image-pixel coordinates). A match must contain that point uniquely and not on a boundary. A higher model score cannot override a mismatch. If there is no clear match, adjust the mark or trace manually. The selected outline and any edited version must still contain the mark before the operator can confirm it. Imported-image work started outside Maps retains its separate image-review workflow.

Reviewed AI outlines remain draft measurements. Independently enter the needed pitch and other 3D inputs before calculating a draft takeoff or quote. The imagery, address and model score cannot supply pitch or manufacturing sign-off. The connected browser fixture verifies this workflow with mock results and exact quote arithmetic; it does not validate live supplier coverage or AI accuracy.

### Provisional AI pitch

An AI-derived 3D face can suggest pitch for a matching roof plane. For an imported roof, the original 3D proposal is retained; only its plan outline is copied into the editable roof. The approximate angle, source and model version are shown separately. Estimated pitch, fall and elevation are never copied into measurement fields, including when restoring the original proposal as a new draft. A separate AI pitch JSON file can also be compared against a plane already traced in the same local coordinates. That comparison file is not a saved measurement record.

A flat overhead outline does not provide elevation. Only use roof-surface XYZ (not bare-earth terrain) for a 3D surface comparison. Independently enter and review measured pitch and 3D inputs before stock or quote calculations. No live service is generating these 3D pitch suggestions in the current candidate.

If a saved roof cannot produce a complete takeoff, quantity verification shows any individually supported plane stock as a labelled partial subtotal and lists unavailable quantities. No partial takeoff or estimate is saved. In Estimate history, inspect an individual line to replay the exact older measurement, takeoff settings and rate rather than looking them up from current settings.

### Provisional pitch from prepared roof-surface samples

Under **AI pitch suggestion**, download the JSON template for the current job
and plane. A trusted preparer must supply the capture date, source and model
version, applicable rights, stated vertical uncertainty, and 6–5,000 distinct
interior roof-only XYZ samples in the same local millimetre frame. Reopen the
populated JSON in that section. Do not supply bare-earth, raw LAS/LAZ or
overhead image pixels; there is no automatic elevation retrieval in this tool.

The fit rejects an incorrect job or plane, mismatched geometry, edge or
outside points, clustered and near-collinear samples, and residuals beyond
the supplied vertical uncertainty. These are input screens, not validated
field tolerances. The result is temporary and never writes the measured pitch,
surface area, takeoff, quote or release. Review independent evidence separately
to set pitch. A small fit residual is not proof of roof accuracy.

#### Prepare the sample file from a DSM

Start from the exact calibrated PNG and manifest produced by
`prepare_roof_pilot_crop.py`, and download the template while editing a plane
traced against that saved image. A manually drawn plane without that image
binding cannot use this preparer.

On a trusted workstation with Python GDAL, run:

```sh
python3 scripts/prepare_roof_surface_samples.py \
  roof-dsm.tif surface-rights.json roof.png manifest.json roof-surface-samples.json sampled-pitch.json
```

The preparer's private JSON declaration needs `sourceSha256` (DSM),
`imageSha256` (PNG), `sourceName`, `sourceId`, `modelVersion` (provider or product
version), offset-qualified ISO `capturedAt`, `verticalDatum`, documented
`verticalUncertaintyMm`, `permissionReference`, `permissionValidUntil`,
`surface: "roof"`, and explicit `commercialMeasurementAllowed: true` and
`sameBuildingAndPlaneConfirmed: true`. An operator must independently confirm
the imagery and DSM depict the same roof plane, particularly if they were
captured at different times. No attestations are inferred from a filename.

The DSM must be single-band, north-up and unscaled in metres, in the same
GDA2020 MGA 54/55 zone as the PNG's native crop. There is no warp,
resampling, LAS/LAZ conversion or elevation retrieval. Native cell centres
are mapped to whole millimetres east and north of the PNG's top-left
origin. Border cells are excluded; interior nodata prevents output.
Originals are not modified; paths or sample files must not be uploaded to a
provider. Open `sampled-pitch.json` under **AI pitch suggestion**. Its angles
and fit residual remain provisional and do not alter measured inputs.

### Saved plane reviews

Record a reviewed or rejected decision with evidence on a saved plane. Notes
are append-only and device-local; encrypted backup retains the history.
An unchanged plane retains its source review only if its source and adjacent
plane context stayed the same through every revision. Editing a shared
neighbour requires a fresh review. Revisiting prior coordinates does not
silently restore an invalidated review. Notes do not supply dimensions,
release quantities or authorise manufacture.
