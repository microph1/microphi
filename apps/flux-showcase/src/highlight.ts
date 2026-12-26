/**
 * A tiny TypeScript highlighter for the code samples on the page. They are
 * bound with [innerHTML] rather than written in templates, because a `{{ }}`
 * in a template is a binding, not text.
 */

const TOKEN = new RegExp([
  /(\/\/[^\n]*)/.source, // 1 comment
  /(`(?:[^`\\]|\\.)*`|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/.source, // 2 string
  /(@\w+)/.source, // 3 decorator
  /\b(import|from|export|class|new|const|let|return|this|extends|implements|readonly|private|get|declare|module|interface|true|false|null)\b/.source, // 4 keyword
  /\b(\d+(?:\.\d+)?)\b/.source, // 5 number
].join('|'), 'g');

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** template strings get their bindings picked out: {{ }}, (event), [prop], fx-* */
function templateString(text: string): string {
  return escape(text)
    .replace(/\{\{[\s\S]*?\}\}/g, (match) => `<span class="t-bind">${match}</span>`)
    .replace(/(\(\w+\)|\[[\w.-]+\]|#\w+|fx-(?:for|if|else))(?==|\s|&gt;)/g, (match) => `<span class="t-attr">${match}</span>`);
}

export function highlight(code: string): string {
  let html = '';
  let last = 0;

  for (const match of code.matchAll(TOKEN)) {
    html += escape(code.slice(last, match.index));
    const [token, comment, string, decorator, keyword, number] = match;

    if (comment) {
      html += `<span class="t-comment">${escape(comment)}</span>`;
    } else if (string) {
      html += `<span class="t-string">${string.startsWith('`') ? templateString(string) : escape(string)}</span>`;
    } else if (decorator) {
      html += `<span class="t-decorator">${decorator}</span>`;
    } else if (keyword) {
      html += `<span class="t-keyword">${keyword}</span>`;
    } else if (number) {
      html += `<span class="t-number">${number}</span>`;
    } else {
      html += escape(token);
    }
    last = match.index! + token.length;
  }

  return html + escape(code.slice(last));
}

/** the colours of the spans above, for a component's style */
export const codeStyles = `
  pre {
    margin: 0;
    padding: 18px 20px;
    overflow-x: auto;
    font: 13.5px/1.7 var(--mono);
    color: var(--ink-100);
    background: rgba(7, 2, 15, 0.86);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: inset 2px 0 0 var(--magenta-dim);
    tab-size: 2;
    font-variant-ligatures: none;
  }

  .t-comment { color: var(--code-comment); font-style: italic; }
  .t-string { color: var(--amber); }
  .t-decorator { color: var(--magenta-hot); }
  .t-keyword { color: var(--cyan); }
  .t-number { color: var(--amber-deep); }
  .t-bind { color: var(--magenta-hot); }
  .t-attr { color: var(--cyan); }
`;

/** HTML: tags, attributes and flux bindings */
export function highlightHtml(code: string): string {
  return templateString(code)
    .replace(/(&lt;\/?)([\w-]+)/g, (_match, open: string, tag: string) => `${open}<span class="t-keyword">${tag}</span>`);
}
