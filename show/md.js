/* Mały renderer Markdown dla trybu pokazu: nagłówki, listy (z checkboxami), tabele, cytaty,
   callouty Obsidiana (> [!info]), bloki kodu, [[wikilinki]], #tagi, właściwości (frontmatter). */
(function () {
  'use strict';
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* opts.link(target, label) → html dla [[wikilinka]]; opts.tags: czy podświetlać #tagi */
  function inline(s, opts) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = esc(s);
    s = s.replace(/!\[\[([^\]]+)\]\]/g, (_, t) => `<span class="md-embed">${t}</span>`);
    s = s.replace(/\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, t, h, a) =>
      opts && opts.link ? opts.link(t.trim(), (a || t).trim()) : `<span class="md-wl">${a || t}</span>`);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, a) => `<span class="md-embed">${a || 'obraz'}</span>`);
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<span class="md-a">$1</span>');
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>').replace(/==([^=]+)==/g, '<mark>$1</mark>');
    if (opts && opts.tags) s = s.replace(/(^|\s)#([\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*)/gu, '$1<span class="md-tag">#$2</span>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  }

  function frontmatter(src) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
    if (!m) return [null, src];
    const props = [];
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^([\wÀ-ſ -]+):\s*(.*)$/.exec(line);
      if (kv) props.push([kv[1].trim(), kv[2].trim().replace(/^["']|["']$/g, '')]);
      else if (/^\s*-\s+/.test(line) && props.length) props[props.length - 1][1] += (props[props.length - 1][1] ? ', ' : '') + line.replace(/^\s*-\s+/, '');
    }
    return [props, src.slice(m[0].length)];
  }

  const CALLOUT = { info: 'blue', note: 'blue', todo: 'blue', abstract: 'cyan', summary: 'cyan', tip: 'cyan', important: 'cyan', hint: 'cyan',
    success: 'green', check: 'green', done: 'green', question: 'amber', help: 'amber', faq: 'amber', warning: 'amber', caution: 'amber', attention: 'amber',
    failure: 'red', fail: 'red', missing: 'red', danger: 'red', error: 'red', bug: 'red', example: 'purple', quote: 'gray', cite: 'gray' };

  function block(lines, opts) {
    let out = '', i = 0;
    const isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());
    while (i < lines.length) {
      const l = lines[i];
      if (/^\s*$/.test(l)) { i++; continue; }
      let m;
      if ((m = /^(\s*)(```|~~~)\s*([\w+-]*)/.exec(l))) {                        // blok kodu
        const fence = m[2], buf = []; i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) buf.push(lines[i++]);
        i++;
        out += m[3] === 'mermaid'
          ? `<div class="md-mermaid"><span>diagram mermaid</span><pre>${esc(buf.join('\n'))}</pre></div>`
          : `<pre class="md-pre"><code>${esc(buf.join('\n'))}</code></pre>`;
        continue;
      }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { out += `<h${m[1].length}>${inline(m[2], opts)}</h${m[1].length}>`; i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out += '<hr>'; i++; continue; }
      if (/^\s*>/.test(l)) {                                                    // cytat / callout
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
        const c = /^\[!(\w+)\]([+-]?)\s*(.*)$/.exec(buf[0] || '');
        if (c) {
          const type = c[1].toLowerCase(), title = c[3] || type[0].toUpperCase() + type.slice(1);
          out += `<div class="md-callout c-${CALLOUT[type] || 'blue'}"><div class="md-ct">${inline(title, opts)}</div>${block(buf.slice(1), opts)}</div>`;
        } else out += `<blockquote>${block(buf, opts)}</blockquote>`;
        continue;
      }
      if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {  // tabela
        const head = cells(l); i += 2;
        let t = '<div class="md-tw"><table><thead><tr>' + head.map(h => `<th>${inline(h, opts)}</th>`).join('') + '</tr></thead><tbody>';
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) t += '<tr>' + cells(lines[i++]).map(c => `<td>${inline(c, opts)}</td>`).join('') + '</tr>';
        out += t + '</tbody></table></div>';
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {                                   // lista (z zagnieżdżeniem)
        const ordered = /^\s*\d/.test(l), base = l.match(/^\s*/)[0].length, items = [];
        while (i < lines.length) {
          const cur = lines[i];
          if (/^\s*$/.test(cur)) { if (i + 1 < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i + 1])) { i++; continue; } break; }
          const ind = cur.match(/^\s*/)[0].length, mm = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(cur);
          if (mm && ind <= base) items.push([mm[2]]);
          else if (items.length && (ind > base || !mm)) items[items.length - 1].push(cur.slice(Math.min(ind, base + 2)));
          else break;
          i++;
        }
        const tag = ordered ? 'ol' : 'ul';
        out += `<${tag}>` + items.map(([first, ...rest]) => {
          const cb = /^\[( |x|X)\]\s+(.*)$/.exec(first);
          const head = cb ? `<span class="md-cb${cb[1] !== ' ' ? ' on' : ''}"></span>${inline(cb[2], opts)}` : inline(first, opts);
          return `<li${cb ? ' class="task"' : ''}>${head}${rest.length ? block(rest, opts) : ''}</li>`;
        }).join('') + `</${tag}>`;
        continue;
      }
      const buf = [];                                                           // akapit
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s+|\s*```)/.test(lines[i])
        && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) buf.push(lines[i++]);
      if (!buf.length) { buf.push(lines[i++]); }
      out += `<p>${buf.map(b => inline(b, opts)).join('<br>')}</p>`;
    }
    return out;
  }

  function render(src, opts) {
    opts = opts || {};
    const [props, body] = frontmatter(src.replace(/\r\n/g, '\n'));
    let html = '';
    if (props && props.length && opts.props !== false) {
      html += '<div class="md-props"><div class="md-props-h">Właściwości</div>' + props.map(([k, v]) => {
        const val = k === 'tags' ? v.replace(/^\[|\]$/g, '').split(/\s*,\s*/).filter(Boolean).map(t => `<span class="md-tag">${esc(t)}</span>`).join(' ') : inline(v, opts);
        return `<div class="md-prop"><span class="k">${esc(k)}</span><span class="v">${val}</span></div>`;
      }).join('') + '</div>';
    }
    return html + block(body.split('\n'), opts);
  }

  window.MD = { render, inline, esc, frontmatter };
})();
