import { GENERATED } from './env.generated'

export const env = {
  supabaseUrl: GENERATED.supabaseUrl as string,
  supabasePublishableKey: GENERATED.supabasePublishableKey as string,
  version: GENERATED.version as string,
  /** Must match `baseHref` in angular.json. */
  baseHref: '/BudgetApp/',
}
