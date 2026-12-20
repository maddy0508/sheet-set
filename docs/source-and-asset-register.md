# Sheet Set source and asset register

**Reviewed:** 20 December 2026 (AEDT) · [MMM-160](https://linear.app/mmmck/issue/MMM-160). The inventory was checked against [27e4fdc](https://github.com/maddy0508/sheet-set/commit/27e4fdc73a74549a1d28ba40b68627f87351f389) and [CI #108](https://github.com/maddy0508/sheet-set/actions/runs/50615993218). It records authority, use and gaps, not release or manufacturing approval.

## Product and planning

| Source | Authority and use |
| --- | --- |
| [Current Execution Plan, 17 Dec 2026 (live)](https://linear.app/mmmck/document/sheet-set-current-execution-plan-17-dec-2026-58861e0f64f7) | Governs current sequencing and acceptance. One business/operator and one Jobs workspace. Working lawful aerial imagery and roof AI are required; manual tracing is the fallback. Missing operator details do not block development. No supplier integrations, Xero/MYOB, customer portal, payroll or multi-company/crew administration. |
| Product & System Blueprint v1.6 (11 Dec 2026), `sheet-set-product-system-blueprint-v1.6.md` | Recorded original product direction, not implementation, architecture or release approval. Refers to predecessor `sheet-set-outline.md`; original predecessor bytes were not verified for this register. |
| Blueprint v1.6.1 amendment (13 Dec 2026), `sheet-set-blueprint-v1.6.1-amendment.md` | Narrow eave-overhang amendment: add the along-slope allowance after converting the horizontal run. Not a replacement blueprint or manufacturing sign-off. |
| [Product & Delivery Reference](https://linear.app/mmmck/document/sheet-set-product-and-delivery-reference-a977d5b05dc4), [Master Delivery Plan](https://linear.app/mmmck/document/master-delivery-plan-and-engineering-gates-0fdfdf63e0d5), [Technology Decision Register](https://linear.app/mmmck/document/sheet-set-technology-decision-register-and-freeopen-stack-796b8d54389f) | Context, gates and technology options. The live execution plan prevails on newer decisions. React/TypeScript/Vite, IndexedDB and Supabase-connected web mode are implemented; native packaging and storage are not qualified. |
| [Active Sheet Set repo and draft PR #1](https://github.com/maddy0508/sheet-set/pull/1) | Only `maddy0508/sheet-set` is active. The former `sheet-set-pro` is a historical recovery reference (MMM-232), not a development target, current CI source, or approval to import code. |
| [Optional builder proof, MMM-302](https://linear.app/mmmck/issue/MMM-302) | Dyad Free is an evaluation candidate, not a selected builder. Record its exact version and official documentation if that trial begins. Rork is no longer a required source. |

## Brand and commercial documents

| Asset | Identity, use and open decisions |
| --- | --- |
| [Sheet Set app mark](../apps/web/public/assets/sheet-set-logo.webp), introduced in [6011cab](https://github.com/maddy0508/sheet-set/commit/6011cab5d7ef01aad5d2a9f1612a6af0d9e4d4ec) | WebP, 165 × 80 px, 3,908 bytes, SHA-256 `bbb1ca10cb8f0c3dd5318c74b169126cd8d1ea324ca3b9037ebd7cfe9d055cfe`. Active app header and sign-in mark. Not the business wordmark or invoice artwork. |
| Supplied `Palette_11(2).png` and [app architectural grid](../apps/web/public/assets/architectural-grid.svg) | Palette reference and UI styling asset respectively. Neither is the business logo. |
| Standalone Mitchell’s Metal Roofing logo, [MMM-235](https://linear.app/mmmck/issue/MMM-235) | **Exact approved original remains unverified.** A same-name `logo.png` candidate and separate historical `logo.webp` do not establish the approved source. Do not substitute one, generate a replacement or reuse the Sheet Set mark on commercial documents. The verified invoice artwork has its own embedded mark. |
| Invoice background, [MMM-234](https://linear.app/mmmck/issue/MMM-234) | Approved original was supplied as `1000019589.jpg` but is WebP: 1,097 × 1,536 px, 31,174 bytes, SHA-256 `de5618ea1967bf6b7cc6eaa7a7b46f85a1f1eebb5d52823d536b2d3f35bcbcf3`. Exact bytes recovered and rehashed. Another same-name upload differs. Import only the original through Settings. Approval covers the background, not a replacement, quote template, actual issuance or physical print. |
| [Draft preview](draft-document-preview.md) and [commercial workflow](commercial-workflow.md) | The background is art only. Business identity, contact, tax identifier, terms and payment instructions come from editable Settings and are retained in commercial snapshots; name/property from Jobs; quantities/rates, tax and totals from saved estimates; payment and balance from the ledger. Unknown business inputs remain blank and editable. The neutral quote is a separate draft layout. |

## Roofing and spatial references

| Source | Authority and limits |
| --- | --- |
| `stramit-cheat-sheet.md`, December 2026, [MMM-233](https://linear.app/mmmck/issue/MMM-233) | Recovered user-supplied secondary reference with candidate profiles and formulas. Do not activate generic values for fixing, pitch, laps, span or wind as validated rules. |
| [Stramit Corrugated Technical Manual APR24](https://www.stramit.com.au/assets/Technical-Resource-Documents/Stramit-Corrugated-Product-Technical-Manual-APR24.pdf#page=7) and [Roof & Wall Flashing Design Guide](https://www.stramit.com.au/assets/Technical-Resource-Documents/3debdd9ece/Roof-And-Wall-Flashing-Architectural-Detailing-Design-Guide.pdf#page=7) | Primary manufacturer references reviewed under MMM-233. Validate revision/page, profile, material and application conditions separately before enabling a rule. Published projection or joint guidance does not approve a universal cut or capping convention. |
| [Roof model and rules](roof-model-and-rules.md), [draft takeoff engine](geometry-driven-takeoff.md), [MMM-305](https://linear.app/mmmck/issue/MMM-305) | Draft engine distinguishes horizontal run from measured slope, framed overhang from a guess, and stock rounding from final cut. Capping is derived from measured/classified runs and editable allowance, not a presumed hip count or length-minus-width shortcut. Manufacture remains gated. |
| [Maps](maps-foundation.md), [calibration](calibrated-image-evidence.md), [Roboflow pilot](roof-ai-roboflow-pilot.md) | Open Land Fabric/G-NAF is address search; MapLibre/OpenFreeMap is street-map context. Neither supplies calibrated roof imagery. Historic providers aren’t current candidates. Offline synthetic fixtures do not qualify a live source, real accuracy, training rights or pitch. |

## Maintenance

Record the source/version, intended use, scope of authority and remaining gaps before replacing an asset or enabling a rule. Preserve superseded records. Keep private artwork, credentials and real imagery or site records out of Git. Track asset recovery separately from rule, hosted, device and release qualification.
