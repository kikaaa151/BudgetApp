import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core'
import { hasWebGPU, isLlmReady, LLM_DOWNLOAD_MB, loadLlm, unloadLlm } from '../../../ai/llm/rephrase'
import { ButtonComponent, ConfirmDialogComponent, IconComponent, NoticeComponent, ProgressBarComponent, TPipe } from '../../ui'

const CONSENT_KEY = 'budgetapp.llmConsent'

type LlmStatus = 'checking' | 'unsupported' | 'idle' | 'loading' | 'ready' | 'error'

function readConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'true'
  } catch {
    return false
  }
}

function writeConsent(value: boolean): void {
  try {
    if (value) localStorage.setItem(CONSENT_KEY, 'true')
    else localStorage.removeItem(CONSENT_KEY)
  } catch {
    // storage unavailable
  }
}

/**
 * Optional local model that only rephrases answers. Nothing is downloaded before explicit consent;
 * `@mlc-ai/web-llm` is imported dynamically inside `loadLlm`, so it stays out of the main bundle.
 */
@Component({
  selector: 'app-assistant-llm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, ConfirmDialogComponent, IconComponent, NoticeComponent, ProgressBarComponent, TPipe],
  host: { class: 'card llm' },
  template: `
    <details class="disclosure">
      <summary>{{ 'assistant:screen.llm.title' | t }}<app-icon name="chevron-down" class="chev" /></summary>
      <div class="body sm">
        <p>{{ 'assistant:screen.llm.description' | t: { mb } }}</p>
        <p class="muted">{{ 'assistant:screen.llm.source' | t }}</p>
        <div aria-live="polite" class="stack">
          @switch (status()) {
            @case ('checking') {
              <p class="note note-info"><app-icon name="loader" svgClass="spin" />{{ 'assistant:screen.llm.checking' | t }}</p>
            }
            @case ('unsupported') {
              <app-notice tone="info">{{ 'assistant:screen.llm.unsupported' | t }}</app-notice>
            }
            @case ('loading') {
              <div class="stack">
                <p class="num">{{ 'assistant:screen.llm.downloading' | t: { pct: progress() } }}</p>
                <app-progress [value]="progress() / 100" [label]="'assistant:screen.llm.progressLabel' | t" />
              </div>
            }
            @case ('ready') {
              <app-notice tone="ok">{{ 'assistant:screen.llm.ready' | t }}</app-notice>
            }
            @case ('error') {
              <app-notice tone="danger">{{ 'assistant:screen.llm.error' | t }}</app-notice>
            }
          }
        </div>
        @switch (status()) {
          @case ('idle') {
            <div><button appBtn type="button" icon="download" (click)="consentOpen.set(true)">{{ 'assistant:screen.llm.download' | t: { mb } }}</button></div>
          }
          @case ('loading') {
            <div><button appBtn type="button" (click)="stop()">{{ 'assistant:screen.llm.cancel' | t }}</button></div>
          }
          @case ('ready') {
            <div><button appBtn type="button" (click)="stop()">{{ 'assistant:screen.llm.unload' | t }}</button></div>
          }
          @case ('error') {
            <div><button appBtn type="button" icon="refresh" (click)="start()">{{ 'assistant:screen.llm.retry' | t }}</button></div>
          }
        }
      </div>
    </details>
    <app-confirm
      [open]="consentOpen()"
      [title]="'assistant:screen.llm.consentTitle' | t"
      [message]="'assistant:screen.llm.description' | t: { mb }"
      [confirmLabel]="'assistant:screen.llm.consentConfirm' | t"
      (confirm)="consentOpen.set(false); start()"
      (cancel)="consentOpen.set(false)"
    >
      <p class="sm muted consent-source">{{ 'assistant:screen.llm.source' | t }}</p>
    </app-confirm>
  `,
  styles: `
    :host {
      display: block;
      padding: 0;
      overflow: hidden;
    }
    summary {
      min-height: 56px;
      padding: 0 20px;
      font-size: var(--fs-md);
      color: var(--text);
    }
    summary .chev {
      margin-left: auto;
      color: var(--muted);
    }
    .body {
      display: grid;
      gap: 12px;
      padding: 0 20px 20px;
    }
    .consent-source {
      margin-top: 8px;
    }
  `,
})
export class AssistantLlmComponent {
  protected readonly mb = LLM_DOWNLOAD_MB
  protected readonly status = signal<LlmStatus>(isLlmReady() ? 'ready' : 'checking')
  protected readonly progress = signal(0)
  protected readonly consentOpen = signal(false)
  private generation = 0

  constructor() {
    if (isLlmReady()) return
    let alive = true
    inject(DestroyRef).onDestroy(() => (alive = false))
    void hasWebGPU().then((supported) => {
      if (!alive) return
      if (!supported) this.status.set('unsupported')
      else if (readConsent()) this.start()
      else this.status.set('idle')
    })
  }

  protected start(): void {
    const gen = ++this.generation
    writeConsent(true)
    this.progress.set(0)
    this.status.set('loading')
    loadLlm((pct) => {
      if (this.generation === gen) this.progress.set(pct)
    }).then(
      () => {
        if (this.generation === gen) this.status.set('ready')
        else if (!readConsent()) void unloadLlm()
      },
      () => {
        if (this.generation === gen) this.status.set('error')
      },
    )
  }

  protected stop(): void {
    this.generation++
    writeConsent(false)
    this.progress.set(0)
    this.status.set('idle')
    void unloadLlm()
  }
}
