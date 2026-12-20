import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareJob, searchJobs } from './jobs.ts'

const context = {
  jobId: 'job-1',
  customerId: 'customer-1',
  propertyId: 'property-1',
  mutationId: 'mutation-1',
  createdAt: '2026-12-17T00:00:00.000Z',
}

test('reports both required fields when a job has only whitespace', () => {
  const result = prepareJob({ customerName: '  ', address: '\n', notes: '' }, context)
  assert.equal(result.ok, false)
  if (result.ok) assert.fail('Invalid input produced a job')
  assert.deepEqual(Object.keys(result.errors).sort(), ['address', 'customerName'])
})

test('creates one mutation containing a draft and its linked customer and property', () => {
  const result = prepareJob(
    { customerName: '  Alex Example ', address: '  20 Test Street, Bendigo ', notes: '  Repair ' },
    context,
  )
  if (!result.ok) assert.fail('Valid input did not produce a job')
  const { id, type, version, job, customer, property } = result.mutation
  assert.deepEqual([id, type, version], ['mutation-1', 'job.create', 1])
  assert.deepEqual(job, {
    id: 'job-1', customerId: 'customer-1', propertyId: 'property-1',
    createdAt: '2026-12-17T00:00:00.000Z', status: 'draft', notes: 'Repair',
  })
  assert.deepEqual(customer, { id: 'customer-1', name: 'Alex Example' })
  assert.deepEqual(property, { id: 'property-1', address: '20 Test Street, Bendigo' })
})

test('finds a job by partial name and address even when case and accents differ', () => {
  const rows = [
    { customer: { name: 'Zoë Example' }, property: { address: '20 Test Street, Bendigo' } },
    { customer: { name: 'Alex Example' }, property: { address: '40 Sample Street, Bendigo' } },
  ]
  assert.deepEqual(searchJobs(rows, ' ZOE   bend '), [rows[0]])
  assert.deepEqual(searchJobs(rows, '40 SAM'), [rows[1]])
  assert.deepEqual(searchJobs(rows, 'no match'), [])
  assert.deepEqual(searchJobs(rows, '  '), rows)
})
