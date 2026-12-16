import type { CreateJobMutation, Customer, Job, JobRecord, Property } from '../../../packages/jobs/jobs'

const databaseName = 'sheet-set'
const databaseVersion = 1
const jobStores = ['customers', 'properties', 'jobs']

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion)
    let blocked = false

    request.onupgradeneeded = () => {
      for (const store of [...jobStores, 'outbox']) {
        request.result.createObjectStore(store, { keyPath: 'id' })
      }
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close other Sheet Set tabs and try again.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      if (blocked) {
        database.close()
        return
      }
      database.onversionchange = () => database.close()
      resolve(database)
    }
  })
}

function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction aborted.'))
  })
}

export async function listJobs(): Promise<JobRecord[]> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(jobStores, 'readonly')
    const jobs = transaction.objectStore('jobs').getAll()
    const customers = transaction.objectStore('customers').getAll()
    const properties = transaction.objectStore('properties').getAll()
    await committed(transaction)

    const customerById = new Map((customers.result as Customer[]).map((row) => [row.id, row]))
    const propertyById = new Map((properties.result as Property[]).map((row) => [row.id, row]))
    return (jobs.result as Job[]).map((job) => {
      const customer = customerById.get(job.customerId)
      const property = propertyById.get(job.propertyId)
      if (!customer || !property) throw new Error('The job links are incomplete.')
      return { job, customer, property }
    })
  } finally {
    database.close()
  }
}

export async function saveJob(mutation: CreateJobMutation): Promise<void> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction([...jobStores, 'outbox'], 'readwrite', {
      durability: 'strict',
    })
    transaction.objectStore('customers').add(mutation.customer)
    transaction.objectStore('properties').add(mutation.property)
    transaction.objectStore('jobs').add(mutation.job)
    transaction.objectStore('outbox').add({ id: mutation.id, state: 'pending', mutation })
    await committed(transaction)
  } finally {
    database.close()
  }
}
