import { Marked, type Tokens } from 'marked';

// Nur Ziele mit festem Anfang. `//host` und `/\host` liest der Browser als fremde Adresse ohne Schema.
const SAFE_LINK = /^(?:https?:\/\/|mailto:|\/(?![/\\]))/i;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character: string) => ESCAPES[character] ?? character);
}

function link(href: string, content: string): string {
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${content}</a>`;
}

const markdown = new Marked({
  gfm: true,
  renderer: {
    html({ text, block }: Tokens.HTML | Tokens.Tag): string {
      if (block) return `<pre>${escapeHtml(text)}</pre>`;
      return escapeHtml(text);
    },
    // Nach einem <code>- oder <script>-Tag reicht marked den Folgetext sonst ungefiltert durch.
    text(token: Tokens.Text | Tokens.Escape): string | false {
      if ('escaped' in token && token.escaped) return escapeHtml(token.text);
      return false;
    },
    link({ href, tokens }: Tokens.Link): string {
      const content = this.parser.parseInline(tokens);
      if (!SAFE_LINK.test(href)) return content;
      return link(href, content);
    },
    // Ein Bild würde schon beim Lesen eine fremde Adresse aufrufen, ein Link erst beim Antippen.
    image({ href, text }: Tokens.Image): string {
      const label = escapeHtml(`Bild: ${text || href}`);
      if (!SAFE_LINK.test(href)) return label;
      return link(href, label);
    },
    // Angulars Bereinigung entfernt Eingabefelder, die Häkchen wären sonst weg.
    checkbox({ checked }: Tokens.Checkbox): string {
      if (checked) return '☑ ';
      return '☐ ';
    },
  },
});

export function renderMarkdown(source: string): string {
  return markdown.parse(source, { async: false });
}
