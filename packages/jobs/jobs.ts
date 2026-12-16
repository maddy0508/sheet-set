export interface Customer {
  id: string
  name: string
}

export interface Property {
  id: string
  address: string
}

export interface Job {
  id: string
  customerId: string
  propertyId: string
  status: 'draft'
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

function normaliseSearch(value: string): string {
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
