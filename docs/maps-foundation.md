# Map and property locator foundation
MapLibre displays OpenFreeMap general map context. No live aerial provider or roof measurements from basemap pixels are enabled. Address search uses Open Land Fabric's national G-NAF locator, with explicitly requested WGS84, a bounded list, exact-vs-review markers, no API key or automatic bulk requests. Searches send the address only; chosen locations require job-linked confirmation. Approximate matches require explicit review. G-NAF is for job locating, not mail validation or roof geometry. Original legacy location revisions are preserved with their source but the legacy provider is no longer queried.
Sources: https://openlandfabric.org/services ; https://openlandfabric.org/promise ; https://openlandfabric.org/licence ; https://openlandfabric.org/arcgis/rest/services/OpenLandFabric/GeocodeServer ; https://openfreemap.org/quick_start/
Maps is viewport-sized with floating search and property tools; manual numeric capture and confirmed records remain available offline. The provider probes use a published council address, not customer information.

### Fictional map handoff (device-only practice)

After saving the current G-NAF locator for a job, Maps can open a clearly labelled fictional raster in the editor. The fixture has an explicit 50 mm/pixel native scale in its own local frame; it is not imagery of the selected property. A changed job address or superseding locator blocks ingestion. Practice traces cannot become job measurements or drive quotes, and the regular local-image and manual capture paths remain available. This is not live aerial coverage, a map tile crop, or an AI result.

### One map for property search and roof capture

The web app (including the browser-installed app on phones) keeps one map canvas mounted while opening the current job's roof capture panel. Search and location confirmation, local imagery and manual measurement share the selected job. Closing capture leaves the same map and point in place; it warns before discarding unsaved work. Materials, quotes and invoices stay in the full job. Native Android and iOS implementations are not verified by this browser workflow.

With a confirmed property point, save a permitted calibrated PNG in **Trace from imagery** and open its matching **Survey map footprint (JSON)** from the existing offline GeoTIFF tool. The app binds the WGS84 display corners to the saved image hash and checks that the confirmed point is inside the crop. The located image is drawn as a local layer on the same map, not downloaded from the map provider. It is temporary, never uploads, and is removed when closed, replaced or withheld. The original image editor remains the measurement source; display point, roof identity and pitch are not interchangeable. Missing or mismatched placement does not block local tracing or manual coordinates.

Live address-to-aerial coverage, fit for regional roofing measurements and rights for commercial processing must be verified before enabling any aerial provider. Do not represent the fictional sample as coverage.

The Echuca Library-area archive now has a local, attributed 2015 footprint. See [aerial source decision](aerial-source-decision.md) for its exact boundary, use limits and the current supplier gate. It does not supply current imagery elsewhere.
