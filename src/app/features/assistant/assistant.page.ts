import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core'
import { answer, type AssistantContext } from '../../../ai/assistant/assistant'
import { buildClassifier } from '../../../ai/classifier'
import { isLlmReady, rephrase } from '../../../ai/llm/rephrase'
import type { DefaultCategoryKey } from '../../../core/types'
import { categoryLabel } from '../../../lib/categories'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { IconComponent, NoticeComponent, PageHeaderComponent, TPipe } from '../../ui'
import { ChatMessageComponent, type AssistantMessage, type ChatMessage } from './chat-message.component'
import { AssistantLlmComponent } from './llm-section.component'

const EXAMPLES = ['assistant:screen.example1', 'assistant:help.example1', 'assistant:screen.example2', 'assistant:screen.example3'] as const

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

@Component({
  selector: 'app-assistant-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, NoticeComponent, IconComponent, TPipe, ChatMessageComponent, AssistantLlmComponent],
  template: `
    <app-page-header [title]="'assistant:screen.title' | t" />
    <div class="layout">
      <aside class="aside">
        <app-notice tone="info" [box]="true">{{ 'assistant:screen.disclaimer' | t }}</app-notice>
        <app-assistant-llm />
      </aside>

      <div class="chat">
        @if (!messages().length) {
          <div class="intro">
            <div class="greet">
              <span class="avatar" aria-hidden="true"><app-icon name="sparkles" [size]="18" /></span>
              <p class="bubble">{{ 'assistant:screen.empty' | t }}</p>
            </div>
            <h2 class="sm strong examples-title">{{ 'assistant:screen.examplesTitle' | t }}</h2>
            <ul class="suggestions" role="list">
              @for (key of examples; track key) {
                <li>
                  <button type="button" class="press" (click)="askExample(key)">{{ key | t }}</button>
                </li>
              }
            </ul>
          </div>
        }

        <div class="log" role="log" aria-live="polite" [attr.aria-label]="'assistant:screen.logLabel' | t">
          @for (m of messages(); track m.id) {
            <app-chat-message [message]="m" (toggleOriginal)="toggleOriginal(m.id)" />
          }
        </div>

        <form class="composer" novalidate (submit)="submit($event)">
          <label for="assistant-input" class="sr-only">{{ 'assistant:screen.inputLabel' | t }}</label>
          <div class="pill" [class.invalid]="!!error()">
            <input
              #input
              id="assistant-input"
              type="text"
              maxlength="300"
              autocomplete="off"
              enterkeyhint="send"
              [placeholder]="'assistant:screen.placeholder' | t"
              [value]="question()"
              [attr.aria-invalid]="error() ? 'true' : null"
              [attr.aria-describedby]="error() ? 'assistant-error' : null"
              (input)="onInput($any($event.target).value)"
            />
            <button type="submit" class="send press" [attr.aria-label]="'assistant:screen.send' | t" [title]="'assistant:screen.send' | t">
              <app-icon name="send" />
            </button>
          </div>
          @if (error()) {
            <p id="assistant-error" class="err" role="alert"><app-icon name="circle-alert" [size]="16" /><span>{{ error() }}</span></p>
          }
        </form>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: calc(100dvh - 128px - var(--safe-b));
    }
    .layout {
      flex: 1;
      display: grid;
      grid-template-rows: auto 1fr;
      gap: 16px;
    }
    .aside {
      display: grid;
      gap: 12px;
      align-content: start;
    }
    .chat {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .log {
      display: grid;
      gap: 14px;
      align-content: start;
    }
    .log > * {
      scroll-margin-bottom: calc(176px + var(--safe-b));
    }
    .intro {
      display: grid;
      gap: 12px;
      margin-bottom: 14px;
    }
    .greet {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .avatar {
      width: 36px;
      height: 36px;
      flex: none;
      display: grid;
      place-items: center;
      border-radius: var(--r-pill);
      background: var(--surface-2);
      border: 1px solid var(--line);
      color: var(--acc-ink);
    }
    .bubble {
      max-width: min(92%, 620px);
      padding: 14px 18px;
      border-radius: 6px 22px 22px 22px;
      background: var(--surface);
      border: 1px solid var(--line);
    }
    .examples-title {
      margin: 8px 4px 0 46px;
    }
    .suggestions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 0 0 0 46px;
      margin: 0;
      list-style: none;
    }
    .suggestions button {
      min-height: 44px;
      padding: 10px 16px;
      border-radius: var(--r-pill);
      background: var(--surface-2);
      border: 1px solid var(--line);
      color: var(--acc-ink);
      font-size: var(--fs-sm);
      font-weight: 600;
      text-align: left;
      transition:
        background-color var(--t-fast),
        transform var(--t-fast) var(--ease-out);
    }
    .suggestions button:hover {
      background: var(--surface);
    }
    .composer {
      position: sticky;
      bottom: calc(84px + var(--safe-b));
      z-index: 5;
      margin-top: auto;
      padding: 16px 0 8px;
      background: linear-gradient(to bottom, transparent, var(--bg) 18px);
    }
    .pill {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 56px;
      padding: 4px 4px 4px 20px;
      border-radius: var(--r-pill);
      background: var(--surface-2);
      border: 1px solid var(--line);
      -webkit-backdrop-filter: blur(16px) saturate(140%);
      backdrop-filter: blur(16px) saturate(140%);
    }
    .pill:focus-within {
      outline: 2px solid var(--acc-ink);
      outline-offset: 2px;
    }
    .pill.invalid {
      border-color: var(--danger);
    }
    .pill input {
      flex: 1;
      min-width: 0;
      min-height: 46px;
      border: 0;
      background: none;
      font: inherit;
      color: var(--text);
      outline: none;
    }
    .pill input::placeholder {
      color: var(--muted);
    }
    .send {
      width: 48px;
      height: 48px;
      flex: none;
      display: grid;
      place-items: center;
      border-radius: var(--r-pill);
      background: var(--acc);
      color: var(--on-acc);
      transition:
        transform var(--t-fast) var(--ease-out),
        filter var(--t-fast);
    }
    .send:hover {
      filter: brightness(1.05);
    }
    .err {
      display: flex;
      gap: 6px;
      align-items: flex-start;
      margin: 8px 8px 0;
      font-size: var(--fs-sm);
      color: var(--danger);
    }
    @media (min-width: 1024px) {
      :host {
        min-height: calc(100dvh - 72px);
      }
      .layout {
        grid-template-columns: minmax(0, 1fr) 340px;
        grid-template-rows: 1fr;
        gap: 32px;
      }
      .aside {
        grid-column: 2;
        grid-row: 1;
        position: sticky;
        top: 24px;
        align-self: start;
      }
      .chat {
        grid-column: 1;
        grid-row: 1;
        max-width: 760px;
      }
      .log > * {
        scroll-margin-bottom: 120px;
      }
      .composer {
        bottom: 0;
        padding-bottom: 24px;
      }
    }
  `,
})
export default class AssistantPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input')

  protected readonly examples = EXAMPLES
  protected readonly messages = signal<ChatMessage[]>([])
  protected readonly question = signal('')
  protected readonly error = signal<string | null>(null)
  private nextId = 1

  private readonly classifier = computed(() => {
    const { categories, classifier_corrections } = this.store.data()
    const categoryIdByKey: Partial<Record<DefaultCategoryKey, string>> = {}
    for (const c of categories) if (c.key) categoryIdByKey[c.key] = c.id
    return buildClassifier({ categoryIdByKey, corrections: classifier_corrections })
  })

  private readonly context = computed<AssistantContext>(() => {
    const data = this.store.data()
    const d = this.store.dashboard()
    const classifier = this.classifier()
    const t = (key: string) => this.i18n.t(key)
    return {
      input: d.input,
      budget: d.budget,
      pace: d.pace,
      categories: data.categories.map((c) => ({ id: c.id, name: categoryLabel(c, t), key: c.key })),
      savedTotalCents: data.goals.reduce((sum, g) => sum + g.savedCents, 0),
      classify: (text) => classifier.classify(text),
      t: (key, vars) => this.i18n.t(key, vars),
      money: this.i18n.format().money,
    }
  })

  protected onInput(value: string): void {
    this.question.set(value)
    if (this.error()) this.error.set(null)
  }

  protected submit(event: Event): void {
    event.preventDefault()
    this.ask(this.question())
  }

  protected askExample(key: string): void {
    this.ask(this.i18n.t(key))
    this.input().nativeElement.focus()
  }

  protected toggleOriginal(id: number): void {
    const current = this.messages().find((m) => m.id === id)
    if (current?.role === 'assistant') this.update(id, { showOriginal: !current.showOriginal })
  }

  private update(id: number, patch: Partial<AssistantMessage>): void {
    this.messages.update((list) => list.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, ...patch } : m)))
  }

  private ask(raw: string): void {
    const text = raw.trim()
    if (!text) {
      this.error.set(this.i18n.t('assistant:screen.emptyError'))
      this.input().nativeElement.focus()
      return
    }
    const userId = this.nextId++
    const id = this.nextId++
    let reply: ChatMessage
    try {
      const result = answer(text, this.context())
      reply = { id, role: 'assistant', text: result.text, numbers: result.numbers, rephrasing: isLlmReady() }
    } catch {
      reply = { id, role: 'error' }
    }
    this.messages.update((list) => [...list, { id: userId, role: 'user', text }, reply])
    this.question.set('')
    this.error.set(null)
    this.revealLast()

    if (reply.role === 'assistant' && reply.rephrasing) {
      const original = reply.text
      rephrase(original, this.i18n.lang())
        .then((result) => this.update(id, result !== original ? { text: result, original, rephrasing: false } : { rephrasing: false }))
        .catch(() => this.update(id, { rephrasing: false }))
    }
  }

  private revealLast(): void {
    afterNextRender(
      () => {
        const last = this.host.querySelector('.log')?.lastElementChild
        last?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
      },
      { injector: this.injector },
    )
  }
}
