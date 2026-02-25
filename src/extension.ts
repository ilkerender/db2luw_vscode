import * as vscode from 'vscode';
import { ConnectionManager } from './utils/connectionManager';
import { QueryExecutor } from './utils/queryExecutor';
import { DB2TreeProvider, DB2TreeItem } from './providers/db2TreeProvider';
import { ResultsPanel } from './panels/resultsPanel';
import { DB2ConnectionConfig, StatementType } from './utils/types';
import { randomUUID } from 'crypto';

let connectionManager: ConnectionManager;
let queryExecutor: QueryExecutor;
let treeProvider: DB2TreeProvider;
let statusBarItem: vscode.StatusBarItem;

// ═════════════════════════════════════════════════════════════════════════════
//  Activation
// ═════════════════════════════════════════════════════════════════════════════

export function activate(context: vscode.ExtensionContext) {
  // ── Core services ────────────────────────────────────────────────────────
  connectionManager = new ConnectionManager(context);
  queryExecutor = new QueryExecutor(connectionManager);
  treeProvider = new DB2TreeProvider(connectionManager);

  // ── Status bar ───────────────────────────────────────────────────────────
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.command = 'db2.switchConnection';
  updateStatusBar();
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  connectionManager.onDidChangeConnection(() => updateStatusBar());

  // ── Tree view ────────────────────────────────────────────────────────────
  const treeView = vscode.window.createTreeView('db2Connections', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });
  context.subscriptions.push(treeView);

  // ── Register commands ────────────────────────────────────────────────────
  const commands: [string, (...args: any[]) => any][] = [
    ['db2.addConnection', cmdAddConnection],
    ['db2.editConnection', cmdEditConnection],
    ['db2.removeConnection', cmdRemoveConnection],
    ['db2.connect', cmdConnect],
    ['db2.disconnect', cmdDisconnect],
    ['db2.executeQuery', cmdExecuteQuery],
    ['db2.executeSelection', cmdExecuteSelection],
    ['db2.refreshExplorer', () => treeProvider.refresh()],
    ['db2.newQuery', cmdNewQuery],
    ['db2.showTableData', cmdShowTableData],
    ['db2.generateInsert', (item: DB2TreeItem) => cmdGenerateTemplate(item, 'INSERT')],
    ['db2.generateUpdate', (item: DB2TreeItem) => cmdGenerateTemplate(item, 'UPDATE')],
    ['db2.generateDelete', (item: DB2TreeItem) => cmdGenerateTemplate(item, 'DELETE')],
    ['db2.switchConnection', cmdSwitchConnection],
  ];

  for (const [id, handler] of commands) {
    context.subscriptions.push(vscode.commands.registerCommand(id, handler));
  }

  // ── Disposables ──────────────────────────────────────────────────────────
  context.subscriptions.push({ dispose: () => connectionManager.dispose() });
  context.subscriptions.push({ dispose: () => treeProvider.dispose() });

  console.log('Db2 LUW Client extension activated');
}

export function deactivate() {
  connectionManager?.dispose();
}

// ═════════════════════════════════════════════════════════════════════════════
//  Commands
// ═════════════════════════════════════════════════════════════════════════════

// ── Add Connection ─────────────────────────────────────────────────────────

async function cmdAddConnection(): Promise<void> {
  const name = await vscode.window.showInputBox({
    prompt: 'Connection Name',
    placeHolder: 'My Db2 Server',
    ignoreFocusOut: true,
  });
  if (!name) { return; }

  const hostname = await vscode.window.showInputBox({
    prompt: 'Hostname or IP Address',
    placeHolder: 'localhost',
    value: 'localhost',
    ignoreFocusOut: true,
  });
  if (!hostname) { return; }

  const portStr = await vscode.window.showInputBox({
    prompt: 'Port',
    placeHolder: '50000',
    value: '50000',
    ignoreFocusOut: true,
    validateInput: v => /^\d+$/.test(v) ? null : 'Must be a number',
  });
  if (!portStr) { return; }

  const database = await vscode.window.showInputBox({
    prompt: 'Database Name',
    placeHolder: 'SAMPLE',
    ignoreFocusOut: true,
  });
  if (!database) { return; }

  const username = await vscode.window.showInputBox({
    prompt: 'Username',
    placeHolder: 'db2inst1',
    ignoreFocusOut: true,
  });
  if (!username) { return; }

  const password = await vscode.window.showInputBox({
    prompt: 'Password',
    password: true,
    ignoreFocusOut: true,
  });
  if (password === undefined) { return; }

  const useSsl = await vscode.window.showQuickPick(['No', 'Yes'], {
    placeHolder: 'Use SSL?',
    ignoreFocusOut: true,
  });

  const config: DB2ConnectionConfig = {
    id: randomUUID(),
    name,
    hostname,
    port: parseInt(portStr, 10),
    database,
    username,
    password,
    useSsl: useSsl === 'Yes',
  };

  if (config.useSsl) {
    config.sslCertPath = await vscode.window.showInputBox({
      prompt: 'SSL Certificate Path (optional)',
      ignoreFocusOut: true,
    }) || undefined;
  }

  const schema = await vscode.window.showInputBox({
    prompt: 'Default Schema (optional, leave empty for all)',
    ignoreFocusOut: true,
  });
  if (schema) {
    config.schema = schema.toUpperCase();
  }

  await connectionManager.addConnection(config);

  const autoConnect = await vscode.window.showQuickPick(['Yes', 'No'], {
    placeHolder: 'Connect now?',
  });
  if (autoConnect === 'Yes') {
    await vscode.commands.executeCommand('db2.connect', { data: { connectionId: config.id } });
  }
}

// ── Edit Connection ────────────────────────────────────────────────────

async function cmdEditConnection(item?: DB2TreeItem): Promise<void> {
  const id = item?.data?.connectionId;
  if (!id) { return; }

  const config = connectionManager.getConfig(id);
  if (!config) { return; }

  const name = await vscode.window.showInputBox({
    prompt: 'Connection Name',
    value: config.name,
    ignoreFocusOut: true,
  });
  if (!name) { return; }

  const hostname = await vscode.window.showInputBox({
    prompt: 'Hostname or IP Address',
    value: config.hostname,
    ignoreFocusOut: true,
  });
  if (!hostname) { return; }

  const portStr = await vscode.window.showInputBox({
    prompt: 'Port',
    value: config.port.toString(),
    ignoreFocusOut: true,
    validateInput: v => /^\d+$/.test(v) ? null : 'Must be a number',
  });
  if (!portStr) { return; }

  const database = await vscode.window.showInputBox({
    prompt: 'Database Name',
    value: config.database,
    ignoreFocusOut: true,
  });
  if (!database) { return; }

  const username = await vscode.window.showInputBox({
    prompt: 'Username',
    value: config.username,
    ignoreFocusOut: true,
  });
  if (!username) { return; }

  const changePassword = await vscode.window.showQuickPick(['Keep Current', 'Change Password'], {
    placeHolder: 'Password',
    ignoreFocusOut: true,
  });
  if (!changePassword) { return; }

  let password = config.password;
  if (changePassword === 'Change Password') {
    const newPassword = await vscode.window.showInputBox({
      prompt: 'New Password',
      password: true,
      ignoreFocusOut: true,
    });
    if (newPassword === undefined) { return; }
    password = newPassword;
  }

  const useSsl = await vscode.window.showQuickPick(['No', 'Yes'], {
    placeHolder: 'Use SSL?',
    ignoreFocusOut: true,
  });

  const updatedConfig: DB2ConnectionConfig = {
    id: config.id,
    name,
    hostname,
    port: parseInt(portStr, 10),
    database,
    username,
    password,
    useSsl: useSsl === 'Yes',
  };

  if (updatedConfig.useSsl) {
    updatedConfig.sslCertPath = await vscode.window.showInputBox({
      prompt: 'SSL Certificate Path (optional)',
      value: config.sslCertPath,
      ignoreFocusOut: true,
    }) || undefined;
  }

  const schema = await vscode.window.showInputBox({
    prompt: 'Default Schema (optional, leave empty for all)',
    value: config.schema,
    ignoreFocusOut: true,
  });
  if (schema) {
    updatedConfig.schema = schema.toUpperCase();
  }

  // Disconnect if currently connected
  if (connectionManager.isConnected(id)) {
    await connectionManager.disconnect(id);
  }

  await connectionManager.updateConnection(updatedConfig);
  vscode.window.showInformationMessage(`Connection "${name}" updated successfully.`);
}

// ── Remove Connection ──────────────────────────────────────────────────────

async function cmdRemoveConnection(item?: DB2TreeItem): Promise<void> {
  const id = item?.data?.connectionId;
  if (!id) { return; }

  const config = connectionManager.getConfig(id);
  const confirm = await vscode.window.showWarningMessage(
    `Remove connection "${config?.name}"?`,
    { modal: true },
    'Remove'
  );
  if (confirm === 'Remove') {
    await connectionManager.removeConnection(id);
  }
}

// ── Connect / Disconnect ───────────────────────────────────────────────────

async function cmdConnect(item?: DB2TreeItem): Promise<void> {
  const id = item?.data?.connectionId;
  if (!id) {
    const configs = connectionManager.getAllConfigs();
    if (configs.length === 0) {
      vscode.window.showInformationMessage('No connections configured. Add one first.');
      return;
    }
    const pick = await vscode.window.showQuickPick(
      configs.map(c => ({ label: c.name, description: `${c.hostname}:${c.port}/${c.database}`, id: c.id })),
      { placeHolder: 'Select connection' }
    );
    if (pick) {
      await connectWithProgress(pick.id);
    }
    return;
  }
  await connectWithProgress(id);
}

async function connectWithProgress(id: string): Promise<void> {
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'Connecting to Db2...', cancellable: false },
    async () => {
      try {
        await connectionManager.connect(id);
        treeProvider.refresh();
      } catch (err: any) {
        vscode.window.showErrorMessage(err.message);
      }
    }
  );
}

async function cmdDisconnect(item?: DB2TreeItem): Promise<void> {
  const id = item?.data?.connectionId ?? connectionManager.getActiveConnectionId();
  if (id) {
    await connectionManager.disconnect(id);
    treeProvider.refresh();
    vscode.window.showInformationMessage('Disconnected.');
  }
}

// ── Execute Query ──────────────────────────────────────────────────────────

async function cmdExecuteQuery(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage('No active editor.');
    return;
  }
  const sql = editor.document.getText().trim();
  if (!sql) {
    vscode.window.showWarningMessage('No SQL to execute.');
    return;
  }
  await executeAndShow(sql, editor.document.uri);
}

async function cmdExecuteSelection(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) { return; }
  const selection = editor.selection;
  const sql = editor.document.getText(selection).trim();
  if (!sql) {
    vscode.window.showWarningMessage('No text selected.');
    return;
  }
  await executeAndShow(sql, editor.document.uri);
}

async function executeAndShow(sql: string, uri: vscode.Uri): Promise<void> {
  if (!connectionManager.getActiveConnectionId()) {
    const connect = await vscode.window.showWarningMessage(
      'No active Db2 connection.',
      'Connect'
    );
    if (connect === 'Connect') {
      await vscode.commands.executeCommand('db2.connect');
    }
    return;
  }

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Executing query…',
      cancellable: false,
    },
    async () => {
      try {
        const results = await queryExecutor.execute(sql);

        // Show results panel for SELECT; show notification for DML
        const hasResultSet = results.some(
          r => r.statementType === StatementType.SELECT || r.statementType === StatementType.CALL
        );

        if (hasResultSet) {
          ResultsPanel.show(uri, results, sql);
        } else {
          // Summarize DML operations
          const summary = results
            .map(r => {
              const affected = r.affectedRows ?? 0;
              return `${r.statementType}: ${affected} row(s) affected`;
            })
            .join(', ');
          vscode.window.showInformationMessage(`✓ ${summary} (${results.reduce((a, r) => a + r.executionTimeMs, 0)} ms)`);
        }
      } catch (err: any) {
        const timeInfo = (err as any).executionTimeMs
          ? ` (after ${(err as any).executionTimeMs} ms)`
          : '';
        vscode.window.showErrorMessage(`Query Error${timeInfo}: ${err.message}`);

        // Show error in output channel for full details
        const outputChannel = vscode.window.createOutputChannel('Db2 Query Error');
        outputChannel.appendLine(`--- Db2 Query Error ---`);
        outputChannel.appendLine(`SQL: ${(err as any).sql || sql}`);
        outputChannel.appendLine(`Error: ${err.message}`);
        outputChannel.appendLine(`Time: ${(err as any).executionTimeMs || '?'} ms`);
        outputChannel.show(true);
      }
    }
  );
}

// ── New Query ──────────────────────────────────────────────────────────────

async function cmdNewQuery(item?: DB2TreeItem): Promise<void> {
  const connectionId = item?.data?.connectionId;
  if (connectionId) {
    connectionManager.setActiveConnection(connectionId);
  }

  const config = connectionManager.getConfig(
    connectionManager.getActiveConnectionId() ?? ''
  );
  const header = config
    ? `-- Connection: ${config.name} (${config.database})\n-- ${new Date().toISOString()}\n\n`
    : `-- Db2 Query\n-- ${new Date().toISOString()}\n\n`;

  const doc = await vscode.workspace.openTextDocument({
    language: 'sql',
    content: header,
  });
  const editor = await vscode.window.showTextDocument(doc);
  // Move cursor to end
  const lastLine = doc.lineCount - 1;
  const lastChar = doc.lineAt(lastLine).text.length;
  editor.selection = new vscode.Selection(lastLine, lastChar, lastLine, lastChar);
}

// ── Show Table Data ────────────────────────────────────────────────────────

async function cmdShowTableData(item: DB2TreeItem): Promise<void> {
  const { connectionId, schema, tableName } = item.data;
  if (!schema || !tableName) { return; }

  if (connectionId) {
    connectionManager.setActiveConnection(connectionId);
  }

  const sql = `SELECT * FROM "${schema}"."${tableName}" FETCH FIRST 100 ROWS ONLY`;

  // Open the SQL in a new editor and execute
  const doc = await vscode.workspace.openTextDocument({
    language: 'sql',
    content: `-- ${schema}.${tableName}\n${sql};`,
  });
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
  await executeAndShow(sql, doc.uri);
}

// ── Generate CRUD Templates ────────────────────────────────────────────────

async function cmdGenerateTemplate(
  item: DB2TreeItem,
  type: 'INSERT' | 'UPDATE' | 'DELETE'
): Promise<void> {
  const { connectionId, schema, tableName } = item.data;
  if (!schema || !tableName) { return; }

  if (connectionId) {
    connectionManager.setActiveConnection(connectionId);
  }

  try {
    const template = await queryExecutor.generateTemplate(type, schema, tableName);
    const doc = await vscode.workspace.openTextDocument({
      language: 'sql',
      content: `-- ${type} template for ${schema}.${tableName}\n${template}`,
    });
    await vscode.window.showTextDocument(doc);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to generate template: ${err.message}`);
  }
}

// ── Switch Active Connection (status bar) ──────────────────────────────────

async function cmdSwitchConnection(): Promise<void> {
  const configs = connectionManager.getAllConfigs().filter(c => connectionManager.isConnected(c.id));
  if (configs.length === 0) {
    vscode.window.showInformationMessage('No active connections.');
    return;
  }

  const activeId = connectionManager.getActiveConnectionId();
  const pick = await vscode.window.showQuickPick(
    configs.map(c => ({
      label: c.name,
      description: `${c.hostname}:${c.port}/${c.database}`,
      picked: c.id === activeId,
      id: c.id,
    })),
    { placeHolder: 'Switch active connection' }
  );

  if (pick) {
    connectionManager.setActiveConnection(pick.id);
  }
}

// ── Status Bar ─────────────────────────────────────────────────────────────

function updateStatusBar(): void {
  const activeId = connectionManager.getActiveConnectionId();
  if (activeId) {
    const config = connectionManager.getConfig(activeId);
    statusBarItem.text = `$(database) Db2: ${config?.name ?? 'Connected'}`;
    statusBarItem.tooltip = `${config?.hostname}:${config?.port}/${config?.database} — Click to switch`;
    statusBarItem.backgroundColor = undefined;
  } else {
    statusBarItem.text = '$(debug-disconnect) Db2: Not Connected';
    statusBarItem.tooltip = 'Click to connect';
    statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
  }
}
