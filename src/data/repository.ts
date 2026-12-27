import type { AppData, Profile, TableName, Tables } from './types'

export type SpaceKind = 'demo' | 'local' | 'cloud'

export interface Repository {
  readonly kind: SpaceKind
  readonly space: string
  load(): Promise<AppData>
  saveProfile(profile: Profile): Promise<void>
  upsert<K extends TableName>(table: K, rows: readonly Tables[K][]): Promise<void>
  remove<K extends TableName>(table: K, ids: readonly string[]): Promise<void>
  replaceAll(data: AppData): Promise<void>
  clear(): Promise<void>
}
