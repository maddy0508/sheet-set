# Record storage and audit boundaries (MMM-176, MMM-250)

Scope is one operator and one business. A connected record belongs to the verified project origin and operator UUID. Read access to a file requires access to its parent record. Do not create public object URLs on a server. Authorize access before returning bytes. Local-only mode depends on trusted access to the browser profile. Browser storage is not an encrypted file vault. Keep the device locked and protect exported copies separately.

| Purpose | Identity and content | Offline and recovery |
| --- | --- | --- |
| Property reference | Job ID, location revision, selected G-NAF result, coordinates, CRS and confirmation time | Retain confirmed records. Do not copy third-party map tiles into job storage. |
| Original evidence | Job and evidence IDs, filename, MIME type, dimensions, scale, source, licence, permissions, creation time and SHA-256 | Preserve original blob. Transfer limit 10,000,000 bytes per image. Only import evidence with storage rights. Restore validates hashes. |
| Drawing or proposal | Job and measurement revision, local frame, vertices, pitch, evidence ID where present, original proposal and operator revision | Render overlays separately. Preserve earlier geometry and linked original. Never flatten edits into the source raster. |
| Business artwork | Workspace original invoice background verified against the approved digest | Store separately from job images. Missing original blocks that preview. Do not create substitutes. |
| Commercial record | Job, quote revision, estimate and identity snapshot, acceptance, invoice reference and receipts | Preserve event order and external issue numbers. A printable preview does not establish a sent or archived PDF. |

For future attachments and archived PDFs require workspace, job ID, purpose, immutable object ID, source revision, MIME type, byte size, SHA-256, creator, timestamp, retention basis and storage permission. Issued artefacts must retain their exact bytes and template version. A correction references its predecessor. Refuse an upload with missing ownership, unsupported content, failed digest or exhausted quota. Keep failed uploads pending until explicitly retried. General file upload and PDF archive are outstanding.

Record job edits and transitions, evidence provenance, proposal identity, superseded revisions, issue and payment events with their source records. Keep personal information out of telemetry. Current workspace ownership alone cannot establish a historical per-event actor. Future signed release events require actor, time, source and destination revision, rule version and review evidence. Never infer approval from a saved draft.

Archive keeps the job and its linked history. No scheduled destruction or legal retention period is configured. Confirm provider expiry, financial retention and deletion requirements with the business before production import. Encrypted exports include history and evidence up to the 128 MiB container limit. Follow [backup and recovery](backup-recovery.md) for rotation and test restores. On quota failure retain the source, avoid clearing site data and verify an export before changing devices.
