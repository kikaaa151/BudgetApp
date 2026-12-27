import type { AppData } from './types'

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error'

export interface SyncState {
  status: SyncStatus
  /** Rows changed on this device that the server has not confirmed yet. */
  pending: number
  /** Rows the server refused in the last sync (they were replaced by the server version). */
  rejected: number
}

export const INITIAL_SYNC: SyncState = { status: 'synced', pending: 0, rejected: 0 }

export type MigrationKind = 'upload' | 'keep'

export interface MigrationOffer {
  kind: MigrationKind
  local: AppData
}

export class PendingChangesError extends Error {
  readonly pending: number

  constructor(pending: number) {
    super(`${pending} changes not synced`)
    this.name = 'PendingChangesError'
    this.pending = pending
  }
}

const migrationKey = (userId: string) => `budgetapp.migrationOffered.${userId}`

export function migrationHandled(userId: string): boolean {
  try {
    return localStorage.getItem(migrationKey(userId)) === '1'
  } catch {
    return true
  }
}

export function setMigrationHandled(userId: string, handled: boolean): void {
  try {
    if (handled) localStorage.setItem(migrationKey(userId), '1')
    else localStorage.removeItem(migrationKey(userId))
  } catch {
    // storage unavailable
  }
}

export function hasData(data: AppData): boolean {
  return data.profile !== null || data.expenses.length > 0 || data.income_sources.length > 0
}
