# Calibrated image evidence and manual tracing

This is a local-only lawful-input bridge, not a licensed aerial provider or an AI model. Operator supplies a JPEG/PNG/WebP orthorectified image, documented source and licence, known ground scale (mm/pixel), and explicitly attests commercial display/storage/manual measurement rights. Separate optional AI permission is recorded but never authorises a network inference request by itself. No image upload to external services. Blob and SHA-256 are stored with the job in IndexedDB; source, dimensions, scale and permission fields are immutable evidence. 10 MB and 16 MP/4096 px limits; no automatic image rights or calibration verification.

Pixels are in the image-local frame: x increases right, y increases down, transformed to integer millimetres with upward-positive Y. No assumption of true north, WGS84 or GSD accuracy. Geometry validates bounds, polygon simplicity and multi-plane topology; source evidence ID is saved on the roof revision. Using another image starts a new local frame with explicit confirmation if a draft exists. Numeric edits remain possible; do not mix frames. Trace editing is temporary until Use traced plane then Save measurement draft. Existing manual records are preserved.

Next AI integration requires approved image rights, a real model runtime, benchmark and structured proposal acceptance. Existing Linear baseline: GroundingDINO and SAM 2.1 candidate pipeline; no inference performed here. No manufacture-grade measurement, uncalibrated screenshot scale, pitch inference, server evidence sync or backup guarantee.

## Map-first capture and synthetic trial
Open a job's **Locate property on map**, then **Trace manually** or **Trace from imagery**. The street basemap is context only. No live aerial source is configured. In image mode, **Load sample roof image** generates a local, synthetic 200 × 100 px raster with a known 50 mm/px scale (no geolocation). Trace `0,0 / 200,0 / 200,100 / 0,100` as four lines, then use the traced plane. Expected horizontal extent is 10,000 × 5,000 mm and area 50.00 m². Pitch is unknown until entered independently. Save the draft, select Synthetic B, then reopen the original revision offline. The A4 export retains the exact evidence ID and source; neither the new raster nor unsaved geometry replaces the reference.

Provider image ID, capture date, reported horizontal accuracy and limitations are optional immutable metadata. Missing values are shown as unknown. The existing UUID, byte fingerprint, licence attestation and image-local scale remain authoritative for the evidence record. Import is allowed only when commercial display, storage and manual measurement are attested. Unknown or invalid scale cannot create an image-derived measurement; manual field entry is unaffected. Source replacement warns before discarding uncommitted pixel edits. No cloud provider calls or synthetic AI runs are required.

The optional capture manifest is preserved in encrypted backup and the connected evidence RPC. Apply the additive provenance migration before qualifying connected rollout of this client; old evidence records remain valid. Do not mix older connected clients that reject extended manifests with new writers until compatibility is verified. This pass does not validate PostGIS/PROJ or GDA2020/MGA accuracy, live capture rights, native gestures, or physical Android. MMM-303 stays open.

### Replacement captures and permission deadlines

Pixel traces and operator confirmation are tied to the selected evidence ID, exact
image digest, dimensions and ground scale. An imported outline still has to match
the original digest. Switching to a different crop clears the working trace and
its review/undo state, not the previous saved measurement and evidence. Re-trace
or import and review a new outline; the app does not remap old pixels between crops.

An operator may record separate external AI and local imagery permission deadlines
as UTC dates (exclusive). External AI expiry blocks new hosted requests, not locally
permitted review of prior material. Local imagery expiry withholds the raster in
the editor and blocks new image-linked measurements, backup exports containing it,
and restoration of backup copies containing it. Existing historical measurements
are unchanged; independent manual measurements remain available. Deadline-bearing
imagery is device-only until the connected store enforces the same restrictions.
These controls do not delete stored bytes or prove prior processor deletion. Where
the terms require actual deletion and not just access restriction, do not admit that
asset under this workflow.
