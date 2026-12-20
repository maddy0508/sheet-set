# Sheet Set release evidence matrix

**2026-12-20 · Draft branch only.** Use the [live Linear execution plan](https://linear.app/mmmck/document/sheet-set-current-execution-plan-17-dec-2026-58861e0f64f7) for the latest exact commit and CI. [CI #108](https://github.com/maddy0508/sheet-set/actions/runs/50615993218) established the browser/SQL baseline at `27e4fdc`. A green draft branch or preview is not a release. See the [source register](source-and-asset-register.md), [release checklist](release-checklist.md) and [Android trial](android-staging-check.md).

| Milestones and Linear issues | Evidence and the next acceptance gate |
| --- | --- |
| M0–M1: product, assets and architecture (MMM-160/164/167/223/231/234–236/240/302–304) | Current scope, source register and active repo are explicit. Original invoice art verified; standalone business logo still unconfirmed. Native architecture, regional imagery rights and model choice are not signed off. Engineering owns audits; approving operator owns release decisions. |
| M2–M5: shell, identity, jobs and capture (MMM-241/244/248/251–259/292/293) | Browser job/navigation and map/local-image workflows tested on synthetic data. Address/street maps are not roof imagery. Present unverified live imagery coverage as unavailable, not as a measured roof. Engineering and QA own workflow qualification. |
| M6: mandatory aerial AI (MMM-261–268; MMM-260 optional) | Exact-image intake, candidate review, wrong-target rejection, outline correction and offline evaluation have synthetic evidence only. Live processing and real-roof accuracy require verified rights and independent reference data. No pitch from single overhead RGB. Optional LiDAR/AR does not replace AI acceptance. Imagery/AI implementation and approval remain separate. |
| M7–M8: measurement/model/takeoff (MMM-233/269–283/305) | Draft quantities and source revisions are tested. The standard fixture is 14 stock blanks, 99,708 mm. Manufacture requires verified profile/fixing/lap/capping rules, geometry and sign-off. Stock is not a cut order; manufacturer evidence and release approver own the gate. |
| M9–M10: quotes, invoices, payments and costs (MMM-284–291) | Synthetic job through estimate, quote, external invoice record and payment; baseline 124635¢ total, 20000¢ received, 104635¢ outstanding. Device PDF recovery and reversal are tested; browser previews do not send documents, issue tax invoices or move money. Real issuance and actual print are not claimed. |
| M11: offline, sync and recovery (MMM-293–295) | Browser tests and an isolated PostgreSQL trial verify retained drafts, conflicts, idempotent ledger replay and backup. The historical hosted result at `a209f20` does not qualify the latest SHA. A fresh signed-in trial requires confirmed staging isolation, exact deployed SHA, backend gates and synthetic operator. |
| M12: release (MMM-236/298–301) | Browser/touch emulation is not a physical Android/iOS test. Remaining gates include same-job hosted sync, phone close/relaunch plus second device, supported-device and platform artefacts, privacy/permissions and release approval. Build/QA owns evidence; release operator and business approver own the go/no-go. |

### Environment distinction

- **Draft GitHub branch:** exact tested commit and CI only. No assumption about `main`.
- **Git-linked Vercel preview:** the preview domain can advance on a branch push. The read-only check found it at `27e4fdc` on 20 Dec. This is separate from the owner-only device preview and from hosted staging; a successful preview deploy is not a synced workflow or physical qualification.
- **Isolated hosted staging:** not qualified for the current branch; no exact SHA verified during the release audit.
- **Physical devices:** not evidenced by browser, touch emulation or synthetic PostgreSQL. Keep MMM-298 open until the actual-device runs are recorded.
