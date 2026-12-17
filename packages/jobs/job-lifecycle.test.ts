import assert from 'node:assert/strict'
import { test } from 'node:test'
import { duplicateCandidates, prepareJob, prepareJobUpdate } from './jobs.ts'
import type { JobRecord } from './jobs.ts'

const input = { customerName: 'Alex Example', address: '20 Test Street, Bendigo', notes: 'Inspect' }
const at = '2026-12-17T08:00:00.000Z'
function record(): JobRecord {
  const result = prepareJob(input, {
    jobId: 'job-1', customerId: 'customer-1', propertyId: 'property-1',
    mutationId: 'create-1', createdAt: at,
  })
  if (!result.ok) assert.fail('Fixture is invalid')
  const { job, customer, property } = result.mutation
  return { job, customer, property }
}

test('edits preserve linked identities, creation time and previous record', () => {
  const original = record()
  const updated = prepareJobUpdate(original, { ...input, notes: ' Updated ' }, 'draft', 'edit-1', at)
  if (!updated.ok) assert.fail('Update failed')
  const { job, customer, property, expectedRevision } = updated.mutation
  assert.equal(expectedRevision, 0)
  assert.equal(job.revision, 1)
  assert.equal(job.id, original.job.id)
  assert.equal(job.customerId, customer.id)
  assert.equal(job.propertyId, property.id)
  assert.equal(job.createdAt, original.job.createdAt)
  assert.equal(job.notes, 'Updated')
  assert.deepEqual(job.activity, [{ id: 'edit-1', at, kind: 'edited' }])
  assert.equal(original.job.notes, 'Inspect')
  assert.equal(original.job.activity, undefined)
})

test('archiving and restoring append ordered activity and increment revisions', () => {
  const archived = prepareJobUpdate(record(), input, 'archived', 'archive-1', at)
  if (!archived.ok) assert.fail('Archive failed')
  const restored = prepareJobUpdate(archived.mutation, input, 'active', 'restore-1', at)
  if (!restored.ok) assert.fail('Restore failed')
  assert.equal(restored.mutation.expectedRevision, 1)
  assert.equal(restored.mutation.job.revision, 2)
  assert.equal(restored.mutation.job.status, 'active')
  assert.deepEqual(restored.mutation.job.activity, [
    { id: 'archive-1', at, kind: 'status_changed', from: 'draft', to: 'archived' },
    { id: 'restore-1', at, kind: 'status_changed', from: 'archived', to: 'active' },
  ])
})

test('invalid edits report both fields without producing a mutation', () => {
  const result = prepareJobUpdate(record(), { customerName: ' ', address: '\n', notes: '' }, 'active', 'edit-1', at)
  if (result.ok) assert.fail('Invalid edit produced a mutation')
  assert.deepEqual(Object.keys(result.errors).sort(), ['address', 'customerName'])
})

test('duplicate candidates normalise case, accents and whitespace without merging jobs', () => {
  const first = record()
  const second = { ...record(), property: { id: 'other-property', address: '40 Other Street, Bendigo' } }
  const rows = [first, second]
  assert.deepEqual(duplicateCandidates(rows, { ...input, address: '  20 Tést  STREET, BENDIGO ' }), [first])
  assert.deepEqual(duplicateCandidates(rows, { ...input, address: ' ' }), [])
  assert.equal(rows.length, 2)
})
