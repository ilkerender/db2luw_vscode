import * as vscode from 'vscode';
import { QueryResult, StatementType } from '../utils/types';

export class ResultsPanel {
  public static currentPanel: ResultsPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel, private extensionUri: vscode.Uri) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  public static show(extensionUri: vscode.Uri, results: QueryResult[], sql: string): void {
    const column = vscode.ViewColumn.Beside;

    if (ResultsPanel.currentPanel) {
      ResultsPanel.currentPanel.panel.reveal(column);
      ResultsPanel.currentPanel.update(results, sql);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'db2Results',
      'DB2 Results',
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri],
      }
    );

    ResultsPanel.currentPanel = new ResultsPanel(panel, extensionUri);
    ResultsPanel.currentPanel.update(results, sql);
  }

  public update(results: QueryResult[], sql: string): void {
    this.panel.webview.html = this.getHtml(results, sql);
  }

  private getHtml(results: QueryResult[], sql: string): string {
    const showTime = vscode.workspace.getConfiguration('db2').get<boolean>('showExecutionTime', true);

    // Build result tabs if multiple statements
    const tabs = results
      .map((r, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-idx="${i}">Result ${i + 1}</button>`)
      .join('');

    const panels = results.map((result, idx) => {
      if (result.statementType !== StatementType.SELECT && result.statementType !== StatementType.CALL) {
        // DML result
        return `
          <div class="result-panel ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
            <div class="dml-result">
              <div class="icon">✓</div>
              <div class="message">
                <strong>${result.statementType}</strong> executed successfully.
                ${result.affectedRows !== undefined ? `<br/>${result.affectedRows} row(s) affected.` : ''}
                ${showTime ? `<br/><span class="time">${result.executionTimeMs} ms</span>` : ''}
              </div>
            </div>
          </div>`;
      }

      if (result.rows.length === 0) {
        return `
          <div class="result-panel ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
            <div class="dml-result">
              <div class="icon">ℹ</div>
              <div class="message">
                Query returned no rows.
                ${showTime ? `<br/><span class="time">${result.executionTimeMs} ms</span>` : ''}
              </div>
            </div>
          </div>`;
      }

      // Build data table
      const headers = result.columns.map(c =>
        `<th data-col="${c.name}" title="${c.dataType}${c.nullable ? ' (nullable)' : ''}">${this.escapeHtml(c.name)}<span class="sort-arrow"></span></th>`
      ).join('');

      const rows = result.rows.map((row, ri) => {
        const cells = result.columns.map(c => {
          const val = row[c.name];
          const display = val === null || val === undefined
            ? '<span class="null-value">NULL</span>'
            : this.escapeHtml(String(val));
          return `<td>${display}</td>`;
        }).join('');
        return `<tr data-row="${ri}">${cells}</tr>`;
      }).join('');

      const statusLine = [
        `${result.rowCount} row(s)`,
        result.truncated ? `(limited from ${result.totalRows})` : '',
        showTime ? `· ${result.executionTimeMs} ms` : '',
      ].filter(Boolean).join(' ');

      return `
        <div class="result-panel ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
          <div class="toolbar">
            <input type="text" class="filter-input" placeholder="Filter rows…" data-idx="${idx}" />
            <button class="export-btn" data-idx="${idx}" title="Copy as CSV">📋 CSV</button>
            <button class="export-json-btn" data-idx="${idx}" title="Copy as JSON">📋 JSON</button>
          </div>
          <div class="table-wrapper">
            <table>
              <thead><tr>${headers}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="status-bar">${statusLine}</div>
        </div>`;
    }).join('');

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <style>
    :root {
      --bg: var(--vscode-editor-background);
      --fg: var(--vscode-editor-foreground);
      --border: var(--vscode-panel-border, #333);
      --header-bg: var(--vscode-editorGroupHeader-tabsBackground);
      --hover: var(--vscode-list-hoverBackground);
      --accent: var(--vscode-focusBorder);
      --input-bg: var(--vscode-input-background);
      --input-fg: var(--vscode-input-foreground);
      --input-border: var(--vscode-input-border, #444);
      --badge-bg: var(--vscode-badge-background);
      --badge-fg: var(--vscode-badge-foreground);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family, 'Segoe UI', sans-serif);
      font-size: var(--vscode-font-size, 13px);
      color: var(--fg);
      background: var(--bg);
      overflow: hidden;
      height: 100vh;
      display: flex;
      flex-direction: column;
    }

    /* ── Tabs ────────────────────────── */
    .tab-bar {
      display: ${results.length > 1 ? 'flex' : 'none'};
      background: var(--header-bg);
      border-bottom: 1px solid var(--border);
      padding: 0 8px;
      gap: 2px;
    }
    .tab {
      padding: 6px 16px;
      border: none;
      background: transparent;
      color: var(--fg);
      cursor: pointer;
      font-size: inherit;
      font-family: inherit;
      border-bottom: 2px solid transparent;
      opacity: 0.7;
    }
    .tab:hover { opacity: 1; }
    .tab.active { border-bottom-color: var(--accent); opacity: 1; }

    /* ── Toolbar ─────────────────────── */
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-bottom: 1px solid var(--border);
    }
    .filter-input {
      flex: 1;
      padding: 4px 8px;
      background: var(--input-bg);
      color: var(--input-fg);
      border: 1px solid var(--input-border);
      border-radius: 3px;
      font-family: inherit;
      font-size: inherit;
    }
    .filter-input:focus { outline: 1px solid var(--accent); }
    .export-btn, .export-json-btn {
      padding: 4px 10px;
      background: var(--input-bg);
      color: var(--fg);
      border: 1px solid var(--input-border);
      border-radius: 3px;
      cursor: pointer;
      font-size: inherit;
      font-family: inherit;
    }
    .export-btn:hover, .export-json-btn:hover { background: var(--hover); }

    /* ── Table ────────────────────────── */
    .result-panel { display: none; flex-direction: column; flex: 1; overflow: hidden; }
    .result-panel.active { display: flex; }
    .table-wrapper { flex: 1; overflow: auto; }
    table { width: 100%; border-collapse: collapse; table-layout: auto; }
    th {
      position: sticky;
      top: 0;
      background: var(--header-bg);
      padding: 6px 12px;
      text-align: left;
      border-bottom: 2px solid var(--border);
      white-space: nowrap;
      cursor: pointer;
      user-select: none;
    }
    th:hover { background: var(--hover); }
    .sort-arrow { margin-left: 4px; font-size: 10px; opacity: 0.5; }
    th.sort-asc .sort-arrow::after { content: '▲'; }
    th.sort-desc .sort-arrow::after { content: '▼'; }
    td {
      padding: 4px 12px;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
      max-width: 400px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    tr:hover td { background: var(--hover); }
    .null-value { color: #888; font-style: italic; }

    /* ── DML result ───────────────────── */
    .dml-result {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 48px;
      text-align: center;
    }
    .dml-result .icon { font-size: 32px; }
    .dml-result .time { opacity: 0.6; font-size: 12px; }

    /* ── Status bar ───────────────────── */
    .status-bar {
      padding: 4px 12px;
      border-top: 1px solid var(--border);
      font-size: 12px;
      opacity: 0.7;
    }
  </style>
</head>
<body>
  <div class="tab-bar">${tabs}</div>
  ${panels}

  <script>
    // ── Tab switching ──
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.result-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        document.querySelector('.result-panel[data-idx="' + tab.dataset.idx + '"]')?.classList.add('active');
      });
    });

    // ── Column sorting ──
    document.querySelectorAll('th[data-col]').forEach(th => {
      th.addEventListener('click', () => {
        const table = th.closest('table');
        const tbody = table.querySelector('tbody');
        const rows = Array.from(tbody.querySelectorAll('tr'));
        const colIdx = Array.from(th.parentNode.children).indexOf(th);
        const isAsc = th.classList.contains('sort-asc');

        // Reset all headers
        th.parentNode.querySelectorAll('th').forEach(h => {
          h.classList.remove('sort-asc', 'sort-desc');
        });

        th.classList.add(isAsc ? 'sort-desc' : 'sort-asc');

        rows.sort((a, b) => {
          const aVal = a.children[colIdx]?.textContent?.trim() || '';
          const bVal = b.children[colIdx]?.textContent?.trim() || '';
          const aNum = Number(aVal);
          const bNum = Number(bVal);
          const cmp = (!isNaN(aNum) && !isNaN(bNum))
            ? aNum - bNum
            : aVal.localeCompare(bVal);
          return isAsc ? -cmp : cmp;
        });

        rows.forEach(r => tbody.appendChild(r));
      });
    });

    // ── Row filtering ──
    document.querySelectorAll('.filter-input').forEach(input => {
      input.addEventListener('input', () => {
        const panel = input.closest('.result-panel');
        const filter = input.value.toLowerCase();
        panel.querySelectorAll('tbody tr').forEach(row => {
          const text = row.textContent.toLowerCase();
          row.style.display = text.includes(filter) ? '' : 'none';
        });
      });
    });

    // ── Export CSV ──
    document.querySelectorAll('.export-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('.result-panel');
        const table = panel.querySelector('table');
        const headers = Array.from(table.querySelectorAll('th')).map(h => h.dataset.col || h.textContent);
        const rows = Array.from(table.querySelectorAll('tbody tr'))
          .filter(r => r.style.display !== 'none')
          .map(r => Array.from(r.querySelectorAll('td')).map(td => {
            let val = td.textContent || '';
            if (val.includes(',') || val.includes('"') || val.includes('\\n')) {
              val = '"' + val.replace(/"/g, '""') + '"';
            }
            return val;
          }));

        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\\n');
        navigator.clipboard.writeText(csv).then(() => {
          btn.textContent = '✓ Copied!';
          setTimeout(() => btn.textContent = '📋 CSV', 1500);
        });
      });
    });

    // ── Export JSON ──
    document.querySelectorAll('.export-json-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('.result-panel');
        const table = panel.querySelector('table');
        const headers = Array.from(table.querySelectorAll('th')).map(h => h.dataset.col || h.textContent);
        const rows = Array.from(table.querySelectorAll('tbody tr'))
          .filter(r => r.style.display !== 'none')
          .map(r => {
            const obj = {};
            Array.from(r.querySelectorAll('td')).forEach((td, i) => {
              obj[headers[i]] = td.querySelector('.null-value') ? null : td.textContent;
            });
            return obj;
          });

        const json = JSON.stringify(rows, null, 2);
        navigator.clipboard.writeText(json).then(() => {
          btn.textContent = '✓ Copied!';
          setTimeout(() => btn.textContent = '📋 JSON', 1500);
        });
      });
    });
  </script>
</body>
</html>`;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private dispose(): void {
    ResultsPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }
}
