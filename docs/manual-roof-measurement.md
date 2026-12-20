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
