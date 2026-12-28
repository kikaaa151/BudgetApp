import { computed, Injectable, signal } from '@angular/core'
import type { ExpenseRow } from '../../data/types'

/** Opens the add / edit expense sheet (`app-expense-sheet`, mounted once in the shell). */
@Injectable({ providedIn: 'root' })
export class ExpenseSheetService {
  private readonly state = signal<{ open: boolean; expense: ExpenseRow | null }>({ open: false, expense: null })
  readonly isOpen = computed(() => this.state().open)
  /** The expense being edited, null for a new one. */
  readonly expense = computed(() => this.state().expense)

  open(expense?: ExpenseRow): void {
    this.state.set({ open: true, expense: expense ?? null })
  }

  close(): void {
    this.state.set({ open: false, expense: null })
  }
}
