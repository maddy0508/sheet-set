export interface Customer {
  id: string
  name: string
}

export interface Property {
  id: string
  address: string
}

export type JobStatus = 'draft' | 'active' | 'completed' | 'archived'

export interface JobActivity {
  id: string
  at: string
  kind: 'edited' | 'status_changed'
  from?: JobStatus
  to?: JobStatus
}

export interface Job {
  id: string
  customerId: string
  propertyId: string
  status: JobStatus
  revision?: number
  activity?: JobActivity[]
  notes: string
  createdAt: string
}

export interface JobRecord {
  job: Job
  customer: Customer
  property: Property
}

export interface JobInput {
  customerName: string
  address: string
  notes: string
}

export type JobErrors = Partial<Record<'customerName' | 'address', string>>

export interface CreateJobMutation extends JobRecord {
  id: string
  type: 'job.create'
  version: 1
}

interface CreateJobContext {
  jobId: string
  customerId: string
  propertyId: string
  mutationId: string
  createdAt: string
}

type PreparedJob =
  | { ok: false; errors: JobErrors }
  | { ok: true; mutation: CreateJobMutation }

export function prepareJob(input: JobInput, context: CreateJobContext): PreparedJob {
  const name = input.customerName.trim()
  const address = input.address.trim()
  const errors: JobErrors = {}
  if (!name) errors.customerName = 'Enter the customer name.'
  if (!address) errors.address = 'Enter the property address.'
  if (errors.customerName || errors.address) return { ok: false, errors }

  return {
    ok: true,
    mutation: {
      id: context.mutationId,
      type: 'job.create',
      version: 1,
      job: {
        id: context.jobId,
        customerId: context.customerId,
        propertyId: context.propertyId,
        status: 'draft',
        notes: input.notes.trim(),
        createdAt: context.createdAt,
      },
      customer: { id: context.customerId, name },
      property: { id: context.propertyId, address },
    },
  }
}

type SearchableJob = {
  customer: Pick<Customer, 'name'>
  property: Pick<Property, 'address'>
}

export function normaliseSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function searchJobs<T extends SearchableJob>(rows: readonly T[], query: string): readonly T[] {
  const terms = normaliseSearch(query).trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return rows
  return rows.filter(({ customer, property }) => {
    const fields = normaliseSearch(customer.name + ' ' + property.address)
    return terms.every((term) => fields.includes(term))
  })
}

export interface UpdateJobMutation extends JobRecord {
  id: string
  type: 'job.update'
  version: 1
  expectedRevision: number
}

export function prepareJobUpdate(record: JobRecord, input: JobInput, status: JobStatus, id: string, at: string):
  | { ok: false; errors: JobErrors }
  | { ok: true; mutation: UpdateJobMutation } {
  const name = input.customerName.trim()
  const address = input.address.trim()
  const errors: JobErrors = {}
  if (!name) errors.customerName = 'Enter the customer name.'
  if (!address) errors.address = 'Enter the property address.'
  if (errors.customerName || errors.address) return { ok: false, errors }
  const expectedRevision = record.job.revision ?? 0
  const activity: JobActivity = status === record.job.status
    ? { id, at, kind: 'edited' }
    : { id, at, kind: 'status_changed', from: record.job.status, to: status }
  return { ok: true, mutation: {
    id, type: 'job.update', version: 1, expectedRevision,
    customer: { ...record.customer, name },
    property: { ...record.property, address },
    job: { ...record.job, status, notes: input.notes.trim(), revision: expectedRevision + 1,
      activity: [...(record.job.activity ?? []), activity] },
  } }
}

export function duplicateCandidates<T extends SearchableJob>(rows: readonly T[], input: JobInput): T[] {
  const normalise = (value: string) => normaliseSearch(value).trim().replace(/\s+/g, ' ')
  const address = normalise(input.address)
  return address ? rows.filter(row => normalise(row.property.address) === address) : []
}
