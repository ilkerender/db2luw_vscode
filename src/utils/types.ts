// ─── Connection Configuration ────────────────────────────────────────────────

export interface DB2ConnectionConfig {
  id: string;
  name: string;
  hostname: string;
  port: number;
  database: string;
  username: string;
  password: string;
  schema?: string;
  useSsl?: boolean;
  sslCertPath?: string;
}

// ─── Query Results ───────────────────────────────────────────────────────────

export interface QueryResult {
  columns: ColumnInfo[];
  rows: Record<string, any>[];
  rowCount: number;
  totalRows: number;
  executionTimeMs: number;
  statementType: StatementType;
  affectedRows?: number;
  truncated: boolean;
}

export interface ColumnInfo {
  name: string;
  dataType: string;
  nullable: boolean;
  length?: number;
  scale?: number;
}

export enum StatementType {
  SELECT = 'SELECT',
  INSERT = 'INSERT',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  CREATE = 'CREATE',
  DROP = 'DROP',
  ALTER = 'ALTER',
  CALL = 'CALL',
  OTHER = 'OTHER',
}

// ─── Schema Objects ──────────────────────────────────────────────────────────

export interface SchemaInfo {
  name: string;
}

export interface TableInfo {
  schema: string;
  name: string;
  type: 'TABLE' | 'VIEW' | 'ALIAS' | 'MQT';
  remarks?: string;
}

export interface ColumnDetail {
  name: string;
  dataType: string;
  length: number;
  scale: number;
  nullable: boolean;
  default?: string;
  identity: boolean;
  remarks?: string;
}

// ─── Connection State ────────────────────────────────────────────────────────

export enum ConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  ERROR = 'error',
}

export interface ConnectionStatus {
  config: DB2ConnectionConfig;
  state: ConnectionState;
  error?: string;
}
