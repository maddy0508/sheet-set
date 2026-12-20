# Sheet Set evidence and scope register

Based on the 19 December 2026 AEDT export of 108 open issues and the 17 December execution plan. This is a checkpoint for draft PR #1. No Linear status changes are implied. Evidence below is partial. A test of one path does not establish the whole criterion. Where text was cut off, only visible requirements are used.

**Next hosted action — MMM-248.** The isolated Auth settings showed public signup enabled. Have the staging administrator review and disable self-registration for the single operator, then rerun the read-only staging preflight. Obtain an authorised isolated build of the current app and a synthetic operator before repeating MMM-294 and MMM-295. Only a209f20 has prior signed-in hosted evidence. Do not sign into the active preview for these tests.

**Next decision — MMM-305.** Confirm the overhang frame and hip capping convention against an approved worked example and the applicable profile manual (MMM-233). On a 4,000 mm horizontal run at 30°, 50 mm along the slope gives 4,669 mm versus 4,677 mm for a horizontal extension. These are alternative draft results. No manufacturing convention is approved by this table.

## Evidence for Linear

CI run 50369225793 covers the cumulative application through 6608c6f. The later two-tab change links to the draft PR checks. The links to individual commits identify the changes. Browser checks use Chromium with synthetic records. Connected tests simulate Auth and RPCs. The two-session trial uses PostgreSQL 17 with synthetic Auth and an HTTP adapter. No physical target or live model was tested.

| Issue | Exported criterion or scope | Change and CI | Environment and observation | Remaining gap |
| --- | --- | --- | --- | --- |
| [MMM-248](https://linear.app/mmmck/issue/MMM-248) | Every owned table has enforced owner/business scope. | [2066378](https://github.com/maddy0508/sheet-set/commit/2066378ce5474c8d6b30c749ab3a792e515c1227) [232aee8](https://github.com/maddy0508/sheet-set/commit/232aee8e0ab1e58a0fe4b6e54651d2c6bfb61605) [9aa7f35](https://github.com/maddy0508/sheet-set/commit/9aa7f3595d3c55c62a41bd85d007d4b73d901df8) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | PostgreSQL CI, mocked Auth and public GET. Owner access suite and rejected-session lock passed. Staging returned disable_signup=false. | Review public signup with the staging administrator. Retest current SHA with isolated operator. |
| [MMM-294](https://linear.app/mmmck/issue/MMM-294) | Critical conflicts require review and preserve both versions. | [3b0fbbf](https://github.com/maddy0508/sheet-set/commit/3b0fbbf9aa7fb50ace290afc8ca05cb82aa1b1b3) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Mocked Chromium and PostgreSQL trial. Two competing receipts held after repeat sync. One retained pair and no additional ledger write. | Financial and roof reconciliation still require review. Repeat hosted and on physical devices. |
| [MMM-295](https://linear.app/mmmck/issue/MMM-295) | Restore is tested into a safe target before production use. | [d9f0289](https://github.com/maddy0508/sheet-set/commit/d9f0289c96cfe68ea965ccfe932922a59506edc3) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium offline and PostgreSQL trial. Authenticated download verified on populated device. Clean restore matched linked rows, image hash and $1,046.35 balance. | Verify real-device restore and original document links with approved template. |
| [MMM-215](https://linear.app/mmmck/issue/MMM-215) | Prove the complete product works consistently across web, iOS and Android and is operationally ready for an explicitly approved release. | [3f61785](https://github.com/maddy0508/sheet-set/commit/3f61785eb5e29e3f8c018270d55b5e96f6fd120e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium and runbook. 390, 768 and 1440 px navigation, keyboard focus, motion and touch checks passed. Failure screenshots enabled. | Physical Android, iOS, assistive technology, performance qualification, signing and rollback rehearsal outstanding. |
| [MMM-298](https://linear.app/mmmck/issue/MMM-298) | Critical workflows are tested on real/supported target environments. | [3f61785](https://github.com/maddy0508/sheet-set/commit/3f61785eb5e29e3f8c018270d55b5e96f6fd120e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium and runbook. 390, 768 and 1440 px navigation, keyboard focus, motion and touch checks passed. Failure screenshots enabled. | Physical Android, iOS, assistive technology, performance qualification, signing and rollback rehearsal outstanding. |
| [MMM-299](https://linear.app/mmmck/issue/MMM-299) | Touch, keyboard and responsive layouts are usable. | [3f61785](https://github.com/maddy0508/sheet-set/commit/3f61785eb5e29e3f8c018270d55b5e96f6fd120e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium and runbook. 390, 768 and 1440 px navigation, keyboard focus, motion and touch checks passed. Failure screenshots enabled. | Physical Android, iOS, assistive technology, performance qualification, signing and rollback rehearsal outstanding. |
| [MMM-300](https://linear.app/mmmck/issue/MMM-300) | Accessibility checks cover focus, contrast, labels, touch targets and reduced motion. | [3f61785](https://github.com/maddy0508/sheet-set/commit/3f61785eb5e29e3f8c018270d55b5e96f6fd120e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium and runbook. 390, 768 and 1440 px navigation, keyboard focus, motion and touch checks passed. Failure screenshots enabled. | Physical Android, iOS, assistive technology, performance qualification, signing and rollback rehearsal outstanding. |
| [MMM-301](https://linear.app/mmmck/issue/MMM-301) | Web, iOS and Android release checklists are complete. | [3f61785](https://github.com/maddy0508/sheet-set/commit/3f61785eb5e29e3f8c018270d55b5e96f6fd120e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium and runbook. 390, 768 and 1440 px navigation, keyboard focus, motion and touch checks passed. Failure screenshots enabled. | Physical Android, iOS, assistive technology, performance qualification, signing and rollback rehearsal outstanding. |
| [MMM-241](https://linear.app/mmmck/issue/MMM-241) | Primary navigation is Dashboard, Jobs, Maps, Settings. | [df0019c](https://github.com/maddy0508/sheet-set/commit/df0019c6aa4808afd812d3e5aed98ffaa3694af0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Operator journey specification and Chromium. Screen routes, recovery paths and controls documented. Editor validation retains input and focuses the invalid field. | Test remaining forms and capture flows with real users and assistive technology. |
| [MMM-242](https://linear.app/mmmck/issue/MMM-242) | AI unavailable, imagery unavailable, poor imagery, low confidence and offline cases have explicit routes. | [df0019c](https://github.com/maddy0508/sheet-set/commit/df0019c6aa4808afd812d3e5aed98ffaa3694af0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Operator journey specification and Chromium. Screen routes, recovery paths and controls documented. Editor validation retains input and focuses the invalid field. | Test remaining forms and capture flows with real users and assistive technology. |
| [MMM-243](https://linear.app/mmmck/issue/MMM-243) | Related records are connected without duplicating authoritative data. | [df0019c](https://github.com/maddy0508/sheet-set/commit/df0019c6aa4808afd812d3e5aed98ffaa3694af0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Operator journey specification and Chromium. Screen routes, recovery paths and controls documented. Editor validation retains input and focuses the invalid field. | Test remaining forms and capture flows with real users and assistive technology. |
| [MMM-244](https://linear.app/mmmck/issue/MMM-244) | AI selection and manual fallback are equally discoverable. | [df0019c](https://github.com/maddy0508/sheet-set/commit/df0019c6aa4808afd812d3e5aed98ffaa3694af0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Operator journey specification and Chromium. Screen routes, recovery paths and controls documented. Editor validation retains input and focuses the invalid field. | Test remaining forms and capture flows with real users and assistive technology. |
| [MMM-247](https://linear.app/mmmck/issue/MMM-247) | Critical forms expose field-level errors and preserve entered values. | [df0019c](https://github.com/maddy0508/sheet-set/commit/df0019c6aa4808afd812d3e5aed98ffaa3694af0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Operator journey specification and Chromium. Screen routes, recovery paths and controls documented. Editor validation retains input and focuses the invalid field. | Test remaining forms and capture flows with real users and assistive technology. |
| [MMM-252](https://linear.app/mmmck/issue/MMM-252) | Search results identify why they matched and open the correct job. | [0bf9e57](https://github.com/maddy0508/sheet-set/commit/0bf9e572454ec8991868934de61d170113fd20d4) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Node and Chromium. Ranked IDs, customer, address and invoice search. Date filters survive navigation. Archive visibility tested. | Separate contact fields and business-defined job and quote numbers remain outstanding. |
| [MMM-253](https://linear.app/mmmck/issue/MMM-253) | Jobs can be filtered by status and useful dates/attributes. | [0bf9e57](https://github.com/maddy0508/sheet-set/commit/0bf9e572454ec8991868934de61d170113fd20d4) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Node and Chromium. Ranked IDs, customer, address and invoice search. Date filters survive navigation. Archive visibility tested. | Separate contact fields and business-defined job and quote numbers remain outstanding. |
| [MMM-179](https://linear.app/mmmck/issue/MMM-179) | Every related record is reachable from the job. | [294a8f6](https://github.com/maddy0508/sheet-set/commit/294a8f6c67251c1bdb72679f79c4793b19cb676a) [427c80a](https://github.com/maddy0508/sheet-set/commit/427c80a285330348b9fbe6ddc8bb02ebc3855c37) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium. Restored job timeline opens source events and payment details. Archive and reopen retains a single editor. | Per-event actor attribution and manufacturing release history remain outstanding. |
| [MMM-254](https://linear.app/mmmck/issue/MMM-254) | Timeline is derived from audit events, not manually duplicated summaries. | [294a8f6](https://github.com/maddy0508/sheet-set/commit/294a8f6c67251c1bdb72679f79c4793b19cb676a) [427c80a](https://github.com/maddy0508/sheet-set/commit/427c80a285330348b9fbe6ddc8bb02ebc3855c37) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium. Restored job timeline opens source events and payment details. Archive and reopen retains a single editor. | Per-event actor attribution and manufacturing release history remain outstanding. |
| [MMM-292](https://linear.app/mmmck/issue/MMM-292) | Dashboard data links to the underlying job and record. | [add4c44](https://github.com/maddy0508/sheet-set/commit/add4c44c604d01c079f67e0b83dbc3379f050826) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Offline Chromium. Derived follow-up opens the recorded invoice at the saved balance. | Verify cross-device changes and accepted quote follow-up on hardware. |
| [MMM-259](https://linear.app/mmmck/issue/MMM-259) | Snapping, vertex editing and map scale are usable on touch and desktop. | [ac352ac](https://github.com/maddy0508/sheet-set/commit/ac352ac0271778a475b66fa9c572e981aaa60ce9) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium synthetic raster. Point move, delete, undo and redo passed. Optional axis snapping added. | Georeferenced aerial editing, field scale and physical touch verification outstanding. |
| [MMM-272](https://linear.app/mmmck/issue/MMM-272) | 30° factor 1.155 and 45° factor 1.414 are included as supplied reference test cases subject to precision rules. | [2cf9eaf](https://github.com/maddy0508/sheet-set/commit/2cf9eaffba65edda079457df4b7a41701a2faae8) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Node and Chromium. 30° and 45° factors verified. Converted rise and run to a saved angle with explicit rounding. | Profile limits need approved manufacturer configuration. Field rise and run are temporary. |
| [MMM-269](https://linear.app/mmmck/issue/MMM-269) | Validation rules are deterministic and independently tested. | [c03106a](https://github.com/maddy0508/sheet-set/commit/c03106a5c2fde1181a11d43abe9edce4ff041c86) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Node and Chromium. Selected edge comparison checks user-entered tolerance, displays rounding and distinguishes unknown accuracy. | No persisted uncertainty budget or approved release tolerances. |
| [MMM-277](https://linear.app/mmmck/issue/MMM-277) | Measurement uncertainty is not confused with decimal precision. | [c03106a](https://github.com/maddy0508/sheet-set/commit/c03106a5c2fde1181a11d43abe9edce4ff041c86) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Node and Chromium. Selected edge comparison checks user-entered tolerance, displays rounding and distinguishes unknown accuracy. | No persisted uncertainty budget or approved release tolerances. |
| [MMM-240](https://linear.app/mmmck/issue/MMM-240) | Define a rights-cleared Australian roof-imagery benchmark for building selection, roof perimeter, roof-plane segmentation and visible roof features. | [7292aca](https://github.com/maddy0508/sheet-set/commit/7292aca12ab36c6e8c1536e8dab6ed9b1012225e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Offline synthetic indices only. Per-case IoU regression flagged. Handbook defines provenance and site split. | No rights-cleared dataset, model run, feature scoring or threshold calibration. |
| [MMM-267](https://linear.app/mmmck/issue/MMM-267) | Model/version changes are compared against a baseline. | [7292aca](https://github.com/maddy0508/sheet-set/commit/7292aca12ab36c6e8c1536e8dab6ed9b1012225e) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Offline synthetic indices only. Per-case IoU regression flagged. Handbook defines provenance and site split. | No rights-cleared dataset, model run, feature scoring or threshold calibration. |
| [MMM-176](https://linear.app/mmmck/issue/MMM-176) | Audit retention and privacy boundaries are defined. | [c460e70](https://github.com/maddy0508/sheet-set/commit/c460e7010d17f28b157e0e96a9247e48d78302f0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Design review. Storage, provenance, retention and ownership contract recorded. | General attachments, archived PDFs and per-event identity absent. |
| [MMM-250](https://linear.app/mmmck/issue/MMM-250) | Storage limits, backup and retention assumptions are documented. | [c460e70](https://github.com/maddy0508/sheet-set/commit/c460e7010d17f28b157e0e96a9247e48d78302f0) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Design review. Storage, provenance, retention and ownership contract recorded. | General attachments, archived PDFs and per-event identity absent. |
| [MMM-296](https://linear.app/mmmck/issue/MMM-296) | Session expiry/revocation and account recovery are tested. | [f3c6ffd](https://github.com/maddy0508/sheet-set/commit/f3c6ffd00d0b9d0425d5326e4b484dd7924926bf) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Mocked Chromium. Expiry offline locked the workspace. Same operator recovered pending work. | Hosted revocation and account recovery require isolated credentials. |
| [MMM-297](https://linear.app/mmmck/issue/MMM-297) | Failures are diagnosable without exposing customer secrets or unnecessary personal data. | [e6825bd](https://github.com/maddy0508/sheet-set/commit/e6825bd0fc5941deff3d133494d93b3991053ae6) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Chromium offline. 35 synthetic errors produced 30 category-only records. Clearing and redaction passed. | No correlation across backend or inference services. |
| [MMM-283](https://linear.app/mmmck/issue/MMM-283) | Export/print summary retains version and provenance. | [6608c6f](https://github.com/maddy0508/sheet-set/commit/6608c6fb074dbdffe8db067323ceb6625279942c) [CI](https://github.com/maddy0508/sheet-set/actions/runs/50369225793) | Local Chromium. Downloaded 14 blanks totalling 99,708 mm with input vertices, revision, algorithm and settings. Changed cover disabled export. | No manufacturing release, cut optimization or manufacturer support verification. |
| [MMM-278](https://linear.app/mmmck/issue/MMM-278) | No stale derived values remain after edits. | [506e248](https://github.com/maddy0508/sheet-set/commit/506e248fa4c1f155d0f465b617421c173d30a361) [PR checks](https://github.com/maddy0508/sheet-set/pull/1/checks) | Chromium in two tabs. A new pitch revision disabled the stale export and preserved the previous tab’s 45° entry. | Profile and downstream-only edits still need independent invalidation coverage. |

## Scope and decisions (MMM-162, MMM-236)

A job links customer and property records to the work. A property is the site. A roof comprises measured planes in a common frame. A proposal is unverified geometry. A measurement set is a versioned capture. Release means an authorised locked manufacturing snapshot. Saving a draft never grants that authority. A quote revision freezes an estimate and customer-facing terms. An invoice snapshot retains its accepted source. A receipt changes the outstanding balance without changing the invoiced amount.

The 17 December plan makes manual field capture permanent, keeps optional LiDAR and advanced 3D off the critical path, and restricts access to one operator and business. The 19 December handoff specifies G-NAF for address search. Multi-company accounts, crew management, payroll, accounting integrations, supplier systems and customer portals are excluded. The active backend, public deployment, paid services and real imagery transfer require separate decisions.

The following owners are proposed responsibilities, not named assignments. Each milestone gate applies to its open children. The linked source is a review starting point. For items without a row above, there is no new acceptance finding here. Historical implementation may already exist. Confirm live dependencies in Linear before closing issues.

### [MMM-194](https://linear.app/mmmck/issue/MMM-194) · M0 — Product Definition & Source Recovery

Business owner — Approve original sources, manufacturer evidence and length conventions. [Review source](roof-model-and-rules.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-160](https://linear.app/mmmck/issue/MMM-160) | Create authoritative source and asset register | In scope | Truncated |
| [MMM-231](https://linear.app/mmmck/issue/MMM-231) | Reconcile all approved product decisions and chronology | In scope | Truncated |
| [MMM-232](https://linear.app/mmmck/issue/MMM-232) | Recover reusable non-integration work from the former repository | In scope | Truncated |
| [MMM-233](https://linear.app/mmmck/issue/MMM-233) | Validate Stramit cheat-sheet rules against official technical manuals | Decision | Truncated |
| [MMM-234](https://linear.app/mmmck/issue/MMM-234) | Locate and inspect the approved invoice template | Decision | Truncated |
| [MMM-235](https://linear.app/mmmck/issue/MMM-235) | Confirm branding and required source assets | Decision | Truncated |
| [MMM-236](https://linear.app/mmmck/issue/MMM-236) | Define release and scope traceability matrix | In scope | Supplied |
| [MMM-305](https://linear.app/mmmck/issue/MMM-305) | Resolve sheet-length overhang and capping formula conventions | Decision | Truncated |

### [MMM-195](https://linear.app/mmmck/issue/MMM-195) · M1 — Architecture, Codebase & Builder Validation

Technical lead — Verify device and spatial capabilities, data licences and supplier terms. [Review source](maps-foundation.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-164](https://linear.app/mmmck/issue/MMM-164) | Define codebase, application and shared-backend boundaries | In scope | Truncated |
| [MMM-165](https://linear.app/mmmck/issue/MMM-165) | Research aerial imagery and mapping options for Australia | In scope | Truncated |
| [MMM-166](https://linear.app/mmmck/issue/MMM-166) | Benchmark free/self-hosted roof-vision model candidates | Parallel evaluation | Truncated |
| [MMM-167](https://linear.app/mmmck/issue/MMM-167) | Select geospatial and measurement architecture | In scope | Truncated |
| [MMM-223](https://linear.app/mmmck/issue/MMM-223) | Define offline capability, local data and sync contract | In scope | Truncated |
| [MMM-238](https://linear.app/mmmck/issue/MMM-238) | Verify platform-native device capabilities and parity limits | In scope | Truncated |
| [MMM-239](https://linear.app/mmmck/issue/MMM-239) | Assess local AI inference deployment and hardware requirements | Parallel evaluation | Truncated |
| [MMM-240](https://linear.app/mmmck/issue/MMM-240) | Define representative Australian roof-imagery benchmark dataset | Parallel evaluation | Truncated |
| [MMM-302](https://linear.app/mmmck/issue/MMM-302) | Run local AI app-builder proof of concept against the GitHub codebase | In scope | Truncated |
| [MMM-303](https://linear.app/mmmck/issue/MMM-303) | Verify regional Victoria imagery coverage, commercial rights and AI-use licence | Decision | Truncated |
| [MMM-304](https://linear.app/mmmck/issue/MMM-304) | Evaluate Roboflow for roof-vision data, annotation and model workflow | Parallel evaluation | Truncated |

### [MMM-197](https://linear.app/mmmck/issue/MMM-197) · M2 — UX, Navigation & Design System

Product owner — Review journeys, labels and controls on supported devices. [Review source](operator-journeys.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-162](https://linear.app/mmmck/issue/MMM-162) | Establish product glossary, scope register and decision log | In scope | Supplied |
| [MMM-169](https://linear.app/mmmck/issue/MMM-169) | Design Dashboard and universal search experience | In scope | Supplied |
| [MMM-241](https://linear.app/mmmck/issue/MMM-241) | Specify the compact screen inventory and navigation map | In scope | Truncated |
| [MMM-242](https://linear.app/mmmck/issue/MMM-242) | Specify all end-to-end operator journeys and failure paths | In scope | Truncated |
| [MMM-243](https://linear.app/mmmck/issue/MMM-243) | Define Jobs workspace information hierarchy and record sections | In scope | Truncated |
| [MMM-244](https://linear.app/mmmck/issue/MMM-244) | Define map-first capture, edit and review interaction states | In scope | Supplied |
| [MMM-245](https://linear.app/mmmck/issue/MMM-245) | Specify Settings information architecture and editable business fields | In scope | Truncated |
| [MMM-246](https://linear.app/mmmck/issue/MMM-246) | Define design tokens and reusable cross-platform components | In scope | Truncated |
| [MMM-247](https://linear.app/mmmck/issue/MMM-247) | Specify UI component states and accessibility behaviours | In scope | Supplied |

### [MMM-199](https://linear.app/mmmck/issue/MMM-199) · M3 — Identity, Workspace & Core Data

Backend owner — Recheck isolated Auth, schema, owner policies and data recovery before migration. [Review source](access-migration-audit.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-173](https://linear.app/mmmck/issue/MMM-173) | Define single-operator authentication and business access model | In scope | Truncated |
| [MMM-174](https://linear.app/mmmck/issue/MMM-174) | Define canonical domain schema and relationships | In scope | Truncated |
| [MMM-175](https://linear.app/mmmck/issue/MMM-175) | Define shared API contracts and data versioning | In scope | Supplied |
| [MMM-176](https://linear.app/mmmck/issue/MMM-176) | Implement audit trail, provenance and revision foundations | In scope | Supplied |
| [MMM-177](https://linear.app/mmmck/issue/MMM-177) | Build editable business configuration foundation | In scope | Supplied |
| [MMM-248](https://linear.app/mmmck/issue/MMM-248) | Implement single-business migrations and row-level access policies | In scope | Truncated |
| [MMM-249](https://linear.app/mmmck/issue/MMM-249) | Define versioned configuration and reference-data lifecycle | In scope | Truncated |
| [MMM-250](https://linear.app/mmmck/issue/MMM-250) | Define file, image and generated-document storage contracts | In scope | Supplied |
| [MMM-293](https://linear.app/mmmck/issue/MMM-293) | Implement offline local persistence and pending-change queue | In scope | Truncated |

### [MMM-201](https://linear.app/mmmck/issue/MMM-201) · M4 — Jobs Hub & Universal Search

Product owner — Verify linked contacts, identifiers, history and archival across devices. [Review source](operator-journeys.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-178](https://linear.app/mmmck/issue/MMM-178) | Implement job creation and lifecycle management | In scope | Truncated |
| [MMM-179](https://linear.app/mmmck/issue/MMM-179) | Implement integrated job detail workspace | In scope | Supplied |
| [MMM-251](https://linear.app/mmmck/issue/MMM-251) | Implement customer and property records within job creation | In scope | Truncated |
| [MMM-252](https://linear.app/mmmck/issue/MMM-252) | Implement universal search across all job identifiers | In scope | Supplied |
| [MMM-253](https://linear.app/mmmck/issue/MMM-253) | Implement job list filters, sorting and status views | In scope | Supplied |
| [MMM-254](https://linear.app/mmmck/issue/MMM-254) | Implement job activity timeline and linked record navigation | In scope | Supplied |
| [MMM-292](https://linear.app/mmmck/issue/MMM-292) | Implement dashboard operational overview and quick actions | In scope | Supplied |

### [MMM-202](https://linear.app/mmmck/issue/MMM-202) · M5 — Maps, Imagery & Geospatial Foundation

Imagery reviewer — Confirm commercial rights, CRS accuracy and region coverage before measurement. [Review source](calibrated-image-evidence.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-255](https://linear.app/mmmck/issue/MMM-255) | Implement address search and property geocoding workflow | In scope | Truncated |
| [MMM-256](https://linear.app/mmmck/issue/MMM-256) | Implement imagery provider abstraction and aerial map display | In scope | Truncated |
| [MMM-257](https://linear.app/mmmck/issue/MMM-257) | Implement imagery evidence and capture provenance records | In scope | Truncated |
| [MMM-258](https://linear.app/mmmck/issue/MMM-258) | Implement geospatial coordinate transformations and measurement primitives | In scope | Truncated |
| [MMM-259](https://linear.app/mmmck/issue/MMM-259) | Implement roof geometry overlay and manual map measurement tools | In scope | Truncated |
| [MMM-260](https://linear.app/mmmck/issue/MMM-260) | Implement optional LiDAR/AR supplementary capture adapter | Optional | Truncated |

### [MMM-204](https://linear.app/mmmck/issue/MMM-204) · M6 — AI Roof Selection & Outlining

Benchmark reviewer — Clear rights, benchmark and approval gates before imagery transfer or training. [Review source](roof-ai-roboflow-pilot.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-186](https://linear.app/mmmck/issue/MMM-186) | Build representative roof imagery evaluation dataset | Parallel evaluation | Truncated |
| [MMM-191](https://linear.app/mmmck/issue/MMM-191) | Optimise the selected local roof-vision inference pipeline | Parallel evaluation | Truncated |
| [MMM-261](https://linear.app/mmmck/issue/MMM-261) | Build AI Vision Roof Selector for correct-building identification | Parallel evaluation | Truncated |
| [MMM-262](https://linear.app/mmmck/issue/MMM-262) | Build AI Roof Outliner for roof perimeter proposals | Parallel evaluation | Truncated |
| [MMM-263](https://linear.app/mmmck/issue/MMM-263) | Implement roof-plane segmentation and topology proposals | Parallel evaluation | Supplied |
| [MMM-264](https://linear.app/mmmck/issue/MMM-264) | Detect and propose roof edges, ridges, hips, valleys and penetrations | Parallel evaluation | Supplied |
| [MMM-265](https://linear.app/mmmck/issue/MMM-265) | Implement AI proposal confidence and failure classification | Parallel evaluation | Supplied |
| [MMM-266](https://linear.app/mmmck/issue/MMM-266) | Implement operator correction and AI/manual geometry comparison | Parallel evaluation | Truncated |
| [MMM-267](https://linear.app/mmmck/issue/MMM-267) | Build repeatable roof-vision evaluation and regression suite | Parallel evaluation | Supplied |
| [MMM-268](https://linear.app/mmmck/issue/MMM-268) | Implement AI inference orchestration, job status and retry handling | Parallel evaluation | Truncated |

### [MMM-206](https://linear.app/mmmck/issue/MMM-206) · M7 — Measurement, Roofing Rules & Validation

Roofing reviewer — Supply manual references, tolerances and signed formula decisions before release. [Review source](roof-model-and-rules.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-203](https://linear.app/mmmck/issue/MMM-203) | Build measurement audit and reproducibility tests | In scope | Supplied |
| [MMM-269](https://linear.app/mmmck/issue/MMM-269) | Implement deterministic roof geometry validation and discrepancy flags | In scope | Supplied |
| [MMM-270](https://linear.app/mmmck/issue/MMM-270) | Implement manufacturing measurement release workflow | In scope | Truncated |
| [MMM-271](https://linear.app/mmmck/issue/MMM-271) | Implement deterministic plan geometry and roof surface calculations | In scope | Truncated |
| [MMM-272](https://linear.app/mmmck/issue/MMM-272) | Implement pitch, slope and factor conversion engine | In scope | Truncated |
| [MMM-273](https://linear.app/mmmck/issue/MMM-273) | Implement sheet-length calculation and overhang configuration | In scope | Truncated |
| [MMM-274](https://linear.app/mmmck/issue/MMM-274) | Implement ridge, hip, valley and flashing quantity formulas | In scope | Truncated |
| [MMM-275](https://linear.app/mmmck/issue/MMM-275) | Build versioned roofing profile and manufacturer rules reference | In scope | Truncated |
| [MMM-276](https://linear.app/mmmck/issue/MMM-276) | Implement material compatibility, fixing and installation rule checks | In scope | Truncated |
| [MMM-277](https://linear.app/mmmck/issue/MMM-277) | Implement calculation provenance, uncertainty budget and rounding policy | In scope | Supplied |
| [MMM-278](https://linear.app/mmmck/issue/MMM-278) | Implement dependency graph and deterministic recalculation | In scope | Truncated |

### [MMM-208](https://linear.app/mmmck/issue/MMM-208) · M8 — Roof Modelling & Sheet Layout

Roofing reviewer — Validate geometry, material rules, supports and coverage against known jobs. [Review source](geometry-driven-takeoff.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-279](https://linear.app/mmmck/issue/MMM-279) | Build editable 2D roof plan and plane editor | In scope | Supplied |
| [MMM-280](https://linear.app/mmmck/issue/MMM-280) | Build interactive 3D roof model and linked geometry editing | Optional | Truncated |
| [MMM-281](https://linear.app/mmmck/issue/MMM-281) | Implement sheet placement, coverage and cut-length layout engine | In scope | Supplied |
| [MMM-282](https://linear.app/mmmck/issue/MMM-282) | Implement accessories, flashings and material takeoff quantities | In scope | Supplied |
| [MMM-283](https://linear.app/mmmck/issue/MMM-283) | Implement layout validation and material summary outputs | In scope | Supplied |

### [MMM-209](https://linear.app/mmmck/issue/MMM-209) · M9 — Estimates, Quotes & Invoices

Business owner — Approve original artwork, numbering, tax, issue and archive requirements. [Review source](commercial-workflow.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-214](https://linear.app/mmmck/issue/MMM-214) | Define estimate and pricing calculation model | In scope | Truncated |
| [MMM-284](https://linear.app/mmmck/issue/MMM-284) | Implement estimate builder using validated takeoff data | In scope | Supplied |
| [MMM-285](https://linear.app/mmmck/issue/MMM-285) | Implement quote lifecycle, revisions and acceptance capture | In scope | Truncated |
| [MMM-286](https://linear.app/mmmck/issue/MMM-286) | Implement invoice generation from the supplied template | In scope | Truncated |
| [MMM-287](https://linear.app/mmmck/issue/MMM-287) | Implement document numbering, PDF generation and document archive | In scope | Truncated |
| [MMM-288](https://linear.app/mmmck/issue/MMM-288) | Implement email delivery and delivery history for quotes/invoices | In scope | Supplied |

### [MMM-211](https://linear.app/mmmck/issue/MMM-211) · M10 — Payments, Profitability & Job Completion

Business owner — Reconcile payments, corrections, cost evidence and closeout. [Review source](commercial-workflow.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-289](https://linear.app/mmmck/issue/MMM-289) | Implement payment recording, partial payments and balance calculation | In scope | Truncated |
| [MMM-290](https://linear.app/mmmck/issue/MMM-290) | Implement job cost inputs and profitability summary | In scope | Supplied |
| [MMM-291](https://linear.app/mmmck/issue/MMM-291) | Implement job completion, reopening and closeout checklist | In scope | Supplied |

### [MMM-213](https://linear.app/mmmck/issue/MMM-213) · M11 — Offline, Sync, Security & Recovery

Security reviewer — Repeat isolated device trial, restore and revocation checks. [Review source](two-device-trial.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-226](https://linear.app/mmmck/issue/MMM-226) | Complete security and privacy verification | In scope | Supplied |
| [MMM-294](https://linear.app/mmmck/issue/MMM-294) | Implement conflict detection and non-destructive synchronisation | In scope | Truncated |
| [MMM-295](https://linear.app/mmmck/issue/MMM-295) | Implement backup, export and verified restore workflow | In scope | Supplied |
| [MMM-296](https://linear.app/mmmck/issue/MMM-296) | Harden authentication, sessions, secrets and data protection | In scope | Supplied |
| [MMM-297](https://linear.app/mmmck/issue/MMM-297) | Implement application observability and operational diagnostics | In scope | Supplied |

### [MMM-215](https://linear.app/mmmck/issue/MMM-215) · M12 — Platform Parity, QA & Release Readiness

Release operator — Collect physical and native evidence and separate release approval. [Review source](release-checklist.md)

| Issue | Requirement | Track | Export text |
| --- | --- | --- | --- |
| [MMM-227](https://linear.app/mmmck/issue/MMM-227) | Implement shared business-rule parity across web, iOS and Android | In scope | Supplied |
| [MMM-298](https://linear.app/mmmck/issue/MMM-298) | Create cross-platform end-to-end regression suite | In scope | Truncated |
| [MMM-299](https://linear.app/mmmck/issue/MMM-299) | Verify cross-platform UX parity and responsive behaviour | In scope | Supplied |
| [MMM-300](https://linear.app/mmmck/issue/MMM-300) | Complete performance, accessibility and reliability qualification | In scope | Supplied |
| [MMM-301](https://linear.app/mmmck/issue/MMM-301) | Complete release checklist and approval gate for all platforms | In scope | Supplied |
