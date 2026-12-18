# Incoming job synchronisation
Explicit Sync jobs uploads queued changes then pulls owner-gated pages from read_job_page. A database change sequence allocated while holding the operator row lock gives total commit order without timestamp precision or equal-timestamp page ambiguity. IndexedDB commits accepted rows, cursor, held remote candidates, revision baselines and conflict snapshots together. An interrupted upload does not prevent a job pull; authentication rejection does. An empty later page reconsiders held candidates behind the cursor. Missing records never delete local jobs.

The dashboard conflict review shows retained local/server snapshots; explicit "Use server job version" requires the current local identity and displayed snapshot to match and archives all superseded local commands. A later pull rechecks the held revision. Complex roof, setting, estimate and commercial histories use existing append/CAS rules and retain both competing snapshots for review; no automatic merge or arbitrary destructive history reconciliation. Reopening a detail refreshes records. A migration is required on a backend before this new build can use read_job_page; no hosted change was made here.

## MMM-294 review rules

| Records | Automatic decision | When versions diverge |
| --- | --- | --- |
| Job | Apply safe newer revisions with the cursor | Hold behind pending edits. Only explicit selection of the displayed server revision supersedes local commands. |
| Business settings and profiles | Compare each side with the common baseline and use conditional writes | Hold concurrent differences, including a changed write precondition. |
| Roof, location, takeoff and estimate histories | Append a validated extension of the common history with matching sources | Hold conflicting revisions or missing evidence. Never combine geometry by field. |
| Quotes, invoice and payments | Replay the validated history and append only an exact extension | Hold divergent receipts even if the balance would match. Never sum competing payments. |

In Dashboard → Sync conflicts → Retained conflict history, expand an entry to compare saved field values. Amounts ending in Cents are integer cents. The preview is bounded to 25 differences and abbreviated values. Expand each full snapshot for the complete record. A snapshot is historical evidence, not a live resolution status. For competing critical histories, stop issuing documents or manufacturing from the affected job, preserve the encrypted backup and reconcile against source evidence. Automated selection of a winning financial or roof history is unavailable.
