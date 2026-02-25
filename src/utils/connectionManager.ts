import * as vscode from 'vscode';
import {
  DB2ConnectionConfig,
  ConnectionState,
  ConnectionStatus,
  SchemaInfo,
  TableInfo,
  ColumnDetail,
} from './types';

// ibm_db is loaded dynamically since it's a native module
let ibmdb: any;

function getIbmDb(): any {
  if (!ibmdb) {
    try {
      ibmdb = require('ibm_db');
    } catch (err: any) {
      // Check for macOS code signature error
      const isMacCodeSignError = err.message?.includes('code signature') ||
        err.message?.includes('Team ID');

      let errorMsg = `Failed to load ibm_db driver.\n\n`;

      if (isMacCodeSignError) {
        errorMsg += `⚠️  macOS Code Signature Issue Detected\n\n` +
          `This is a known issue with the ibm_db native module on macOS.\n\n` +
          `Solutions (try in order):\n\n` +
          `1. Rebuild the module locally:\n` +
          `   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/\n` +
          `   npm rebuild ibm_db\n\n` +
          `2. Clear and reinstall:\n` +
          `   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/\n` +
          `   rm -rf node_modules\n` +
          `   npm install\n\n` +
          `3. If using Apple Silicon (M1/M2/M3), ensure Rosetta is installed:\n` +
          `   softwareupdate --install-rosetta\n\n` +
          `4. Disable code signature verification (temporary workaround):\n` +
          `   sudo codesign --remove-signature /Applications/Visual\\ Studio\\ Code.app/Contents/Frameworks/Code\\ Helper.app/Contents/MacOS/Code\\ Helper\n` +
          `   (Note: This may need to be repeated after VS Code updates)\n\n`;
      } else {
        errorMsg += `Please ensure ibm_db is installed:\n` +
          `  npm install ibm_db\n\n`;
      }

      errorMsg += `Original Error: ${err.message}`;

      throw new Error(errorMsg);
    }
  }
  return ibmdb;
}

// ─── Connection Manager ──────────────────────────────────────────────────────

export class ConnectionManager {
  private connections: Map<string, any> = new Map();
  private configs: Map<string, DB2ConnectionConfig> = new Map();
  private states: Map<string, ConnectionState> = new Map();
  private activeConnectionId: string | undefined;

  private readonly _onDidChangeConnection = new vscode.EventEmitter<string | undefined>();
  public readonly onDidChangeConnection = this._onDidChangeConnection.event;

  private readonly _onDidChangeState = new vscode.EventEmitter<ConnectionStatus>();
  public readonly onDidChangeState = this._onDidChangeState.event;

  constructor(private context: vscode.ExtensionContext) {
    this.loadSavedConnections();
  }

  // ── Persistence ──────────────────────────────────────────────────────────

  private loadSavedConnections(): void {
    const saved = this.context.globalState.get<DB2ConnectionConfig[]>('db2.connections', []);
    for (const config of saved) {
      this.configs.set(config.id, config);
      this.states.set(config.id, ConnectionState.DISCONNECTED);
    }
  }

  private async saveConnections(): Promise<void> {
    const configs = Array.from(this.configs.values()).map(c => ({
      ...c,
      password: '', // never persist passwords
    }));
    await this.context.globalState.update('db2.connections', configs);
  }

  // ── Connection Lifecycle ─────────────────────────────────────────────────

  public async addConnection(config: DB2ConnectionConfig): Promise<void> {
    this.configs.set(config.id, config);
    this.states.set(config.id, ConnectionState.DISCONNECTED);
    await this.saveConnections();
    this._onDidChangeConnection.fire(config.id);
  }

  public async removeConnection(id: string): Promise<void> {
    await this.disconnect(id);
    this.configs.delete(id);
    this.states.delete(id);
    if (this.activeConnectionId === id) {
      this.activeConnectionId = undefined;
    }
    await this.saveConnections();
    this._onDidChangeConnection.fire(id);
  }

  public async updateConnection(config: DB2ConnectionConfig): Promise<void> {
    this.configs.set(config.id, config);
    await this.saveConnections();
    this._onDidChangeConnection.fire(config.id);
  }

  public async connect(id: string, password?: string): Promise<void> {
    const config = this.configs.get(id);
    if (!config) {
      throw new Error(`Connection "${id}" not found`);
    }

    // If password was cleared on save, prompt for it
    const pwd = password ?? config.password;
    if (!pwd) {
      const entered = await vscode.window.showInputBox({
        prompt: `Enter password for ${config.username}@${config.hostname}:${config.port}/${config.database}`,
        password: true,
        ignoreFocusOut: true,
      });
      if (!entered) {
        return; // cancelled
      }
      config.password = entered;
      this.configs.set(id, config);
    }

    this.setState(id, ConnectionState.CONNECTING);

    try {
      const db = getIbmDb();
      const connStr = this.buildConnectionString(config);

      const conn = await new Promise<any>((resolve, reject) => {
        db.open(connStr, (err: Error | null, connection: any) => {
          if (err) {
            reject(err);
          } else {
            resolve(connection);
          }
        });
      });

      // Set autocommit from settings
      const autoCommit = vscode.workspace.getConfiguration('db2').get<boolean>('autoCommit', true);
      conn.setAutoCommit(autoCommit);

      this.connections.set(id, conn);
      this.activeConnectionId = id;
      this.setState(id, ConnectionState.CONNECTED);

      vscode.window.showInformationMessage(
        `Connected to ${config.name} (${config.database})`
      );
    } catch (err: any) {
      this.setState(id, ConnectionState.ERROR, err.message);
      throw new Error(`Connection failed: ${err.message}`);
    }
  }

  public async disconnect(id: string): Promise<void> {
    const conn = this.connections.get(id);
    if (conn) {
      try {
        await new Promise<void>((resolve, reject) => {
          conn.close((err: Error | null) => {
            if (err) {
              reject(err);
            } else {
              resolve();
            }
          });
        });
      } catch {
        // Ignore close errors
      }
      this.connections.delete(id);
    }
    if (this.activeConnectionId === id) {
      this.activeConnectionId = undefined;
    }
    this.setState(id, ConnectionState.DISCONNECTED);
  }

  // ── Query Execution ──────────────────────────────────────────────────────

  public async executeQuery(sql: string, connectionId?: string): Promise<any[]> {
    const conn = this.getConnection(connectionId);
    const timeout = vscode.workspace.getConfiguration('db2').get<number>('queryTimeout', 30);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Query timed out after ${timeout} seconds`));
      }, timeout * 1000);

      conn.query(sql, (err: Error | null, rows: any[]) => {
        clearTimeout(timer);
        if (err) {
          reject(err);
        } else {
          resolve(rows || []);
        }
      });
    });
  }

  public async executeNonQuery(sql: string, connectionId?: string): Promise<number> {
    const conn = this.getConnection(connectionId);
    const timeout = vscode.workspace.getConfiguration('db2').get<number>('queryTimeout', 30);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Query timed out after ${timeout} seconds`));
      }, timeout * 1000);

      conn.query(sql, (err: Error | null, _rows: any[], affectedRows: number) => {
        clearTimeout(timer);
        if (err) {
          reject(err);
        } else {
          resolve(affectedRows ?? 0);
        }
      });
    });
  }

  /**
   * Execute with full metadata — used for the results panel.
   * Returns raw rows plus column descriptors from stmt.getColumnMetadataSync().
   */
  public async executeWithMetadata(
    sql: string,
    connectionId?: string
  ): Promise<{ rows: any[]; columns: any[]; affectedRows: number }> {
    const conn = this.getConnection(connectionId);
    const timeout = vscode.workspace.getConfiguration('db2').get<number>('queryTimeout', 30);
    const maxRows = vscode.workspace.getConfiguration('db2').get<number>('maxRows', 1000);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Query timed out after ${timeout} seconds`));
      }, timeout * 1000);

      try {
        conn.prepare(sql, (prepErr: Error | null, stmt: any) => {
          if (prepErr) {
            clearTimeout(timer);
            return reject(prepErr);
          }

          stmt.execute([], (execErr: Error | null, result: any) => {
            if (execErr) {
              clearTimeout(timer);
              stmt.closeSync();
              return reject(execErr);
            }

            // If no result set (DML), return affected rows
            if (!result || typeof result.fetchAllSync !== 'function') {
              clearTimeout(timer);
              const affected = typeof result === 'number' ? result : 0;
              stmt.closeSync();
              return resolve({ rows: [], columns: [], affectedRows: affected });
            }

            try {
              // Get column metadata
              let columns: any[] = [];
              if (typeof result.getColumnMetadataSync === 'function') {
                columns = result.getColumnMetadataSync() || [];
              }

              // Fetch rows (respect maxRows)
              const rows = result.fetchAllSync({ fetchMode: 3 }); // 3 = FETCH_OBJECT
              const truncated = rows.length >= maxRows;
              const limited = rows.slice(0, maxRows);

              result.closeSync();
              stmt.closeSync();
              clearTimeout(timer);

              resolve({
                rows: limited,
                columns: columns.map((c: any) => ({
                  name: c.COLUMN_NAME || c.NAME || '',
                  dataType: c.TYPE_NAME || c.SQL_DESC_TYPE_NAME || 'UNKNOWN',
                  nullable: c.NULLABLE !== 0,
                  length: c.COLUMN_SIZE || c.SQL_DESC_LENGTH || 0,
                  scale: c.DECIMAL_DIGITS || c.SQL_DESC_SCALE || 0,
                })),
                affectedRows: limited.length,
              });
            } catch (fetchErr) {
              clearTimeout(timer);
              try { result.closeSync(); } catch { /* ignore */ }
              try { stmt.closeSync(); } catch { /* ignore */ }
              reject(fetchErr);
            }
          });
        });
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  // ── Schema Introspection ─────────────────────────────────────────────────

  public async getSchemas(connectionId?: string): Promise<SchemaInfo[]> {
    const rows = await this.executeQuery(
      `SELECT SCHEMANAME AS NAME
       FROM SYSCAT.SCHEMATA
       WHERE SCHEMANAME NOT LIKE 'SYS%'
         AND SCHEMANAME NOT IN ('NULLID','SQLJ','ERRORSCHEMA')
       ORDER BY SCHEMANAME`,
      connectionId
    );
    return rows.map(r => ({ name: r.NAME?.trim() }));
  }

  public async getTables(schema: string, connectionId?: string): Promise<TableInfo[]> {
    const rows = await this.executeQuery(
      `SELECT TABSCHEMA, TABNAME, TYPE, REMARKS
       FROM SYSCAT.TABLES
       WHERE TABSCHEMA = '${schema.replace(/'/g, "''")}'
         AND TYPE IN ('T','V','S')
       ORDER BY TABNAME`,
      connectionId
    );
    return rows.map(r => ({
      schema: r.TABSCHEMA?.trim(),
      name: r.TABNAME?.trim(),
      type: r.TYPE === 'V' ? 'VIEW' : r.TYPE === 'S' ? 'MQT' : 'TABLE',
      remarks: r.REMARKS?.trim() || undefined,
    }));
  }

  public async getColumns(
    schema: string,
    table: string,
    connectionId?: string
  ): Promise<ColumnDetail[]> {
    const rows = await this.executeQuery(
      `SELECT COLNAME, TYPENAME, LENGTH, SCALE, NULLS, DEFAULT, IDENTITY, REMARKS
       FROM SYSCAT.COLUMNS
       WHERE TABSCHEMA = '${schema.replace(/'/g, "''")}'
         AND TABNAME   = '${table.replace(/'/g, "''")}'
       ORDER BY COLNO`,
      connectionId
    );
    return rows.map(r => ({
      name: r.COLNAME?.trim(),
      dataType: r.TYPENAME?.trim(),
      length: r.LENGTH,
      scale: r.SCALE,
      nullable: r.NULLS === 'Y',
      default: r.DEFAULT?.trim() || undefined,
      identity: r.IDENTITY === 'Y',
      remarks: r.REMARKS?.trim() || undefined,
    }));
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private buildConnectionString(config: DB2ConnectionConfig): string {
    let connStr =
      `DATABASE=${config.database};` +
      `HOSTNAME=${config.hostname};` +
      `PORT=${config.port};` +
      `PROTOCOL=TCPIP;` +
      `UID=${config.username};` +
      `PWD=${config.password};`;

    if (config.useSsl) {
      connStr += 'SECURITY=SSL;';
      if (config.sslCertPath) {
        connStr += `SSLServerCertificate=${config.sslCertPath};`;
      }
    }

    if (config.schema) {
      connStr += `CurrentSchema=${config.schema};`;
    }

    return connStr;
  }

  private getConnection(connectionId?: string): any {
    const id = connectionId ?? this.activeConnectionId;
    if (!id) {
      throw new Error('No active DB2 connection. Please connect first.');
    }
    const conn = this.connections.get(id);
    if (!conn) {
      throw new Error(`Connection "${id}" is not connected.`);
    }
    return conn;
  }

  private setState(id: string, state: ConnectionState, error?: string): void {
    this.states.set(id, state);
    const config = this.configs.get(id);
    if (config) {
      this._onDidChangeState.fire({ config, state, error });
    }
    this._onDidChangeConnection.fire(id);
  }

  // ── Getters ──────────────────────────────────────────────────────────────

  public getActiveConnectionId(): string | undefined {
    return this.activeConnectionId;
  }

  public setActiveConnection(id: string): void {
    if (this.connections.has(id)) {
      this.activeConnectionId = id;
      this._onDidChangeConnection.fire(id);
    }
  }

  public getConfig(id: string): DB2ConnectionConfig | undefined {
    return this.configs.get(id);
  }

  public getAllConfigs(): DB2ConnectionConfig[] {
    return Array.from(this.configs.values());
  }

  public getState(id: string): ConnectionState {
    return this.states.get(id) ?? ConnectionState.DISCONNECTED;
  }

  public isConnected(id: string): boolean {
    return this.states.get(id) === ConnectionState.CONNECTED;
  }

  public dispose(): void {
    for (const [id] of this.connections) {
      this.disconnect(id).catch(() => { });
    }
    this._onDidChangeConnection.dispose();
    this._onDidChangeState.dispose();
  }
}
