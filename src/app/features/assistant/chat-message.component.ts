import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { IconComponent, NoticeComponent, TPipe } from '../../ui'
import { segments } from './segments'

export type ChatMessage =
  | { id: number; role: 'user'; text: string }
  | {
      id: number
      role: 'assistant'
      text: string
      numbers: readonly string[]
      original?: string
      showOriginal?: boolean
      rephrasing?: boolean
    }
  | { id: number; role: 'error' }

export type AssistantMessage = Extract<ChatMessage, { role: 'assistant' }>

@Component({
  selector: 'app-chat-message',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NoticeComponent, TPipe],
  host: { class: 'msg', '[class.msg-user]': 'message().role === "user"' },
  template: `
    @switch (message().role) {
      @case ('user') {
        <p class="bubble user">
          <span class="sr-only">{{ 'assistant:screen.you' | t }}: </span>{{ text() }}
        </p>
      }
      @case ('error') {
        <app-notice tone="danger" [box]="true">{{ 'assistant:screen.answerError' | t }}</app-notice>
      }
      @default {
        <span class="avatar" aria-hidden="true"><app-icon name="sparkles" [size]="18" /></span>
        <div class="bubble ai">
          <p class="answer">
            <span class="sr-only">{{ 'assistant:screen.title' | t }}: </span>
            @for (s of parts(); track $index) {@if (s.num) {<b class="num">{{ s.text }}</b>} @else {<span>{{ s.text }}</span>}}
          </p>
          @if (assistant()?.rephrasing) {
            <p class="meta xs muted">{{ 'assistant:screen.rephrasing' | t }}</p>
          }
          @if (assistant()?.original) {
            <div class="meta">
              <span class="xs muted">{{ 'assistant:screen.rephrased' | t }}</span>
              <button type="button" class="link" [attr.aria-pressed]="!!assistant()?.showOriginal" (click)="toggleOriginal.emit()">
                {{ (assistant()?.showOriginal ? 'assistant:screen.showRephrased' : 'assistant:screen.showOriginal') | t }}
              </button>
            </div>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      animation: msg-in 420ms var(--ease-out) both;
    }
    :host(.msg-user) {
      justify-content: flex-end;
    }
    :host > app-notice {
      flex: 1;
    }
    .bubble {
      overflow-wrap: anywhere;
    }
    .user {
      max-width: 85%;
      padding: 12px 18px;
      border-radius: 22px 22px 6px 22px;
      background: var(--acc);
      color: var(--on-acc);
      font-weight: 600;
    }
    .ai {
      max-width: min(92%, 620px);
      padding: 14px 18px;
      border-radius: 6px 22px 22px 22px;
      background: var(--surface);
      border: 1px solid var(--line);
      -webkit-backdrop-filter: blur(12px);
      backdrop-filter: blur(12px);
    }
    .answer {
      white-space: pre-line;
    }
    .answer b {
      font-weight: 700;
      color: var(--acc-ink);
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
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 12px;
      margin-top: 4px;
    }
    @keyframes msg-in {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
  `,
})
export class ChatMessageComponent {
  readonly message = input.required<ChatMessage>()
  readonly toggleOriginal = output<void>()

  protected readonly assistant = computed(() => {
    const m = this.message()
    return m.role === 'assistant' ? m : null
  })
  protected readonly text = computed(() => {
    const m = this.message()
    return m.role === 'user' ? m.text : ''
  })
  protected readonly parts = computed(() => {
    const m = this.assistant()
    if (!m) return []
    return m.showOriginal && m.original ? segments(m.original, m.numbers) : segments(m.text, m.numbers)
  })
}
