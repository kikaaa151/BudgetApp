import { IndexedDbRepository } from './indexedDbRepository'
import { buildDemoData } from './demo'
import type { Repository, SpaceKind } from './repository'
import type { IsoDate } from '../core/period'

const KEY = 'budgetapp.space'

export function activeSpace(): SpaceKind | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'demo' || value === 'local' ? value : null
  } catch {
    return null
  }
}

export function repositoryFor(kind: SpaceKind): Repository {
  return new IndexedDbRepository(kind, kind)
}

export async function enterSpace(kind: SpaceKind, today: IsoDate): Promise<Repository> {
  const repo = repositoryFor(kind)
  if (kind === 'demo') await repo.replaceAll(buildDemoData(today))
  localStorage.setItem(KEY, kind)
  return repo
}

export async function leaveSpace(kind: SpaceKind, { wipe }: { wipe: boolean }): Promise<void> {
  if (wipe || kind === 'demo') await repositoryFor(kind).clear()
  forgetSpace()
}

/** Stops opening the demo/local space on start; its data stays in IndexedDB. */
export function forgetSpace(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // storage unavailable
  }
}
