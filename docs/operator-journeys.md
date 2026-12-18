# Operator journeys and recovery

## Screen inventory and focus (MMM-241, MMM-243, MMM-247)

Dashboard → Jobs → Maps → Settings is the main navigation order. Dashboard and Jobs expose search. New job and job detail are focused tasks with a return to Jobs. Sign-in and Link device precede access on a connected build. Settings owns business information, material profiles, original invoice background and device recovery.

Within a job use the address and status heading, device and sync state, customer and notes, site location, roof measurements, takeoff and model, estimate, quote history, invoice and payments, then job editor and activity. Keep multiple plane revisions under the job. Show draft, held, stale and issued states in text. A saved draft is never a manufacturing release. Document previews use saved snapshots.

Use DOM reading order for Tab and reverse it for Shift+Tab. Enter submits a form, Space activates a button, Enter or Space toggles a disclosure. Move focus to the new screen heading and first invalid field on submit. Each input needs a visible label, invalid state and linked correction. Preserve other inputs. Use visible focus outlines, pressed and hover feedback, 44 CSS pixel touch targets, legible text and no essential animation. Respect reduced motion. Never rely on colour alone.

| State | Required feedback and recovery |
| --- | --- |
| Loading or saving | Announce progress and disable duplicate submission. |
| Empty | Explain what is missing and expose the next available action. |
| Error | Keep entered values, name the problem and provide retry or correction. |
| Success | Announce what was saved and where. Separate device persistence from server acknowledgement. |
| Offline | Show connection and pending changes. Keep authorised manual work available. |

## Routes and exceptions (MMM-242, MMM-244)

| Journey | Expected route | Recovery |
| --- | --- | --- |
| First use | Sign in → verify operator → link device → Dashboard | Wrong owner or expired session → locked. Reconnect and sign in as the linked operator. |
| Field job | New job → customer and site → save → job | Duplicate address → review separate job. Interruption → resume draft. Failed save → preserve values and retry. |
| Resume | Search → matched job → saved revisions | No match → clear filters or include archived jobs. Storage error → retry loading. |
| Locate | Maps → G-NAF candidates → confirm → job location | Uncertain address → review manually. Offline or unavailable imagery → use site measurements. |
| Capture | Authorised evidence → calibrate → trace → review → saved geometry | Unavailable AI, low confidence, wrong building or poor image → decline proposal and enter measured vertices and pitch manually. Never infer height from RGB. |
| Validate | Geometry → discrepancy review → independent field checks → authorised release | Missing evidence or unresolved formula → keep draft, correct source and recalculate. Release remains gated. |
| Cost | Saved roof → model and takeoff → price profile → estimate → reviewed quote | Stale input → save a new revision. Keep accepted snapshots unchanged. |
| Collect | Acceptance evidence → invoice draft → external issue reference → receipt → balance → completed job | Missing artwork → install approved original. Email remains external. Overpayment → correct amount. Lost response → sync and verify history before re-entry. |
| Recover | Reconnect → sync → review differences → confirm job resolution → sync again | Competing financial or roof histories → retain both and review. Lost device → verify encrypted file, restore into a clean linked workspace and compare sources. |

These are interaction requirements. Physical-device, assistive-technology, email delivery and manufacturing-release checks remain separate.
