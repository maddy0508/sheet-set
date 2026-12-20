# Unfinished input recovery

Existing job notes and new quote scope are kept on the same browser as the operator types. After closing and reopening, open the same job to review the recovered text. Connected workspaces must sign back in as the verified linked owner; another owner or backend cannot open those drafts. Device-only workspaces use a separate recovery namespace.

Recovery is local to the browser, job and field. It does not create a saved job edit, quote revision, sync mutation, archived document or service-worker cache entry. It is not included in backups, and clearing browser data removes it. Other form fields are not recovered. A recovered quote must be reviewed again before saving.

Saving successfully or explicitly discarding clears the recovery copy. A failed save keeps it. Where two tabs edit the same field, the last write is the copy available on reopen. Closing, saving or discarding from an older tab cannot erase a later tab’s copy.
