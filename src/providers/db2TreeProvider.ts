import * as vscode from 'vscode';
import { ConnectionManager } from '../utils/connectionManager';
import { ConnectionState, TableInfo, ColumnDetail } from '../utils/types';

// ─── Tree Node Types ─────────────────────────────────────────────────────────

type NodeType = 'connection' | 'schema' | 'tableGroup' | 'viewGroup' | 'table' | 'view' | 'column';

interface TreeNodeData {
  type: NodeType;
  connectionId?: string;
  schema?: string;
  tableName?: string;
  tableType?: string;
  column?: ColumnDetail;
}

export class DB2TreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    collapsible: vscode.TreeItemCollapsibleState,
    public readonly data: TreeNodeData
  ) {
    super(label, collapsible);
  }
}

// ─── Tree Data Provider ──────────────────────────────────────────────────────

export class DB2TreeProvider implements vscode.TreeDataProvider<DB2TreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<DB2TreeItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private connManager: ConnectionManager) {
    // Refresh tree when connection state changes
    connManager.onDidChangeConnection(() => this.refresh());
  }

  public refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  public getTreeItem(element: DB2TreeItem): vscode.TreeItem {
    return element;
  }

  public async getChildren(element?: DB2TreeItem): Promise<DB2TreeItem[]> {
    if (!element) {
      return this.getConnectionNodes();
    }

    switch (element.data.type) {
      case 'connection':
        return this.getSchemaNodes(element.data.connectionId!);
      case 'schema':
        return this.getObjectGroupNodes(element.data.connectionId!, element.data.schema!);
      case 'tableGroup':
        return this.getTableNodes(element.data.connectionId!, element.data.schema!, 'TABLE');
      case 'viewGroup':
        return this.getTableNodes(element.data.connectionId!, element.data.schema!, 'VIEW');
      case 'table':
      case 'view':
        return this.getColumnNodes(
          element.data.connectionId!,
          element.data.schema!,
          element.data.tableName!
        );
      default:
        return [];
    }
  }

  // ── Node Builders ────────────────────────────────────────────────────────

  private getConnectionNodes(): DB2TreeItem[] {
    return this.connManager.getAllConfigs().map(config => {
      const state = this.connManager.getState(config.id);
      const connected = state === ConnectionState.CONNECTED;
      const icon = connected ? 'database' : 'debug-disconnect';
      const stateLabel = connected ? '' : ' (disconnected)';

      const item = new DB2TreeItem(
        `${config.name}${stateLabel}`,
        connected
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.None,
        { type: 'connection', connectionId: config.id }
      );

      item.iconPath = new vscode.ThemeIcon(icon);
      item.contextValue = connected ? 'connection-connected' : 'connection-disconnected';
      item.description = `${config.hostname}:${config.port}/${config.database}`;
      item.tooltip = new vscode.MarkdownString(
        `**${config.name}**\n\n` +
        `Host: \`${config.hostname}:${config.port}\`\n\n` +
        `Database: \`${config.database}\`\n\n` +
        `User: \`${config.username}\`\n\n` +
        `Status: ${state}`
      );
      return item;
    });
  }

  private async getSchemaNodes(connectionId: string): Promise<DB2TreeItem[]> {
    try {
      const schemas = await this.connManager.getSchemas(connectionId);
      return schemas.map(s => {
        const item = new DB2TreeItem(
          s.name,
          vscode.TreeItemCollapsibleState.Collapsed,
          { type: 'schema', connectionId, schema: s.name }
        );
        item.iconPath = new vscode.ThemeIcon('symbol-namespace');
        item.contextValue = 'schema';
        return item;
      });
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to load schemas: ${err.message}`);
      return [];
    }
  }

  private getObjectGroupNodes(connectionId: string, schema: string): DB2TreeItem[] {
    const tables = new DB2TreeItem(
      'Tables',
      vscode.TreeItemCollapsibleState.Collapsed,
      { type: 'tableGroup', connectionId, schema }
    );
    tables.iconPath = new vscode.ThemeIcon('symbol-class');
    tables.contextValue = 'tableGroup';

    const views = new DB2TreeItem(
      'Views',
      vscode.TreeItemCollapsibleState.Collapsed,
      { type: 'viewGroup', connectionId, schema }
    );
    views.iconPath = new vscode.ThemeIcon('eye');
    views.contextValue = 'viewGroup';

    return [tables, views];
  }

  private async getTableNodes(
    connectionId: string,
    schema: string,
    type: 'TABLE' | 'VIEW'
  ): Promise<DB2TreeItem[]> {
    try {
      const allTables = await this.connManager.getTables(schema, connectionId);
      const filtered = allTables.filter(t =>
        type === 'VIEW' ? t.type === 'VIEW' : t.type === 'TABLE' || t.type === 'MQT'
      );

      return filtered.map(t => {
        const nodeType = type === 'VIEW' ? 'view' : 'table';
        const item = new DB2TreeItem(
          t.name,
          vscode.TreeItemCollapsibleState.Collapsed,
          {
            type: nodeType as NodeType,
            connectionId,
            schema,
            tableName: t.name,
            tableType: t.type,
          }
        );
        item.iconPath = new vscode.ThemeIcon(type === 'VIEW' ? 'eye' : 'symbol-class');
        item.contextValue = 'table'; // same context value for CRUD commands
        item.tooltip = t.remarks || `${schema}.${t.name} (${t.type})`;
        return item;
      });
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to load tables: ${err.message}`);
      return [];
    }
  }

  private async getColumnNodes(
    connectionId: string,
    schema: string,
    table: string
  ): Promise<DB2TreeItem[]> {
    try {
      const columns = await this.connManager.getColumns(schema, table, connectionId);
      return columns.map(col => {
        const nullTag = col.nullable ? '' : ' NOT NULL';
        const lenTag =
          col.length > 0
            ? col.scale > 0
              ? `(${col.length},${col.scale})`
              : `(${col.length})`
            : '';
        const identTag = col.identity ? ' ⚿' : '';
        const description = `${col.dataType}${lenTag}${nullTag}${identTag}`;

        const item = new DB2TreeItem(
          col.name,
          vscode.TreeItemCollapsibleState.None,
          {
            type: 'column',
            connectionId,
            schema,
            tableName: table,
            column: col,
          }
        );
        item.iconPath = new vscode.ThemeIcon(
          col.identity ? 'key' : 'symbol-field'
        );
        item.description = description;
        item.contextValue = 'column';
        item.tooltip = new vscode.MarkdownString(
          `**${col.name}**\n\n` +
          `Type: \`${col.dataType}${lenTag}\`\n\n` +
          `Nullable: ${col.nullable ? 'Yes' : 'No'}\n\n` +
          (col.default ? `Default: \`${col.default}\`\n\n` : '') +
          (col.identity ? 'Identity column\n\n' : '') +
          (col.remarks ? `${col.remarks}` : '')
        );
        return item;
      });
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to load columns: ${err.message}`);
      return [];
    }
  }

  public dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
