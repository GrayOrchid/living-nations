import { restoreSnapshot } from '../sim/migrate'
import type { World } from '../sim/model'
export type Slot = 'manual' | 'auto'
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('living-nations', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('worlds')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function save(world: World, slot: Slot) {
  const snap = structuredClone(world)
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('worlds', 'readwrite')
    tx.objectStore('worlds').put(snap, slot)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onabort = () => {
      db.close()
      reject(tx.error)
    }
  })
}
export async function load(slot: Slot) {
  const db = await open()
  return new Promise<World | undefined>((resolve, reject) => {
    const req = db.transaction('worlds').objectStore('worlds').get(slot)
    req.onsuccess = () => {
      db.close()
      const w = req.result
      try {
        resolve(w ? restoreSnapshot(w) : undefined)
      } catch (e) {
        reject(e)
      }
    }
    req.onerror = () => {
      db.close()
      reject(req.error)
    }
  })
}
