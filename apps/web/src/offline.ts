type Entry = {
  event_id: string
  path: string
  kind: string
  values: any
  version: number
  shot?: string
  created: number
}
const queue = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('andun-field', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('events', { keyPath: 'event_id' })
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
async function transact<T>(fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await queue).transaction('events', 'readwrite')
  const req = fn(tx.objectStore('events'))
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}
export const pendingFor = async (path: string) =>
  (await transact<Entry[]>((s) => s.getAll())).filter((e) => e.path === path).sort((a, b) => a.created - b.created)
export const stash = (e: Entry) => transact((s) => s.put(e))
export const remove = (key: string) => transact((s) => s.delete(key))
