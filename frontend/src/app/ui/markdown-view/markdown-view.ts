import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input } from '@angular/core';

import { renderMarkdown } from './render-markdown';

/**
 * Zeigt Markdown aus Konzepten und Leitfäden, also fremden Text. Die Ausgabe läuft immer durch Angulars Bereinigung,
 * nie durch `bypassSecurityTrust*`.
 */
@Component({
  selector: 'qst-markdown-view',
  templateUrl: './markdown-view.html',
  styleUrl: './markdown-view.scss',
  // Die Stile gelten dem erzeugten HTML und bleiben unter dem Block `.markdown-view`.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-selectable': '' },
})
export class MarkdownView {
  readonly source = input.required<string>();
  protected readonly html = computed(() => renderMarkdown(this.source()));
}
