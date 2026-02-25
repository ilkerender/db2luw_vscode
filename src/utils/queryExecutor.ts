import * as vscode from 'vscode';
import { ConnectionManager } from './connectionManager';
import { QueryResult, ColumnInfo, StatementType } from './types';

export class QueryExecutor {
  constructor(private connManager: ConnectionManager) {}

  /**
   * Execute one or more SQL statements (semicolon-separated) and return results.
   */
  public async execute(sql: string): Promise<QueryResult[]> {
    const statements = this.splitStatements(sql);
    if (statements.length === 0) {
      throw new Error('No SQL statements to execute.');
    }

    const results: QueryResult[] = [];

    for (const stmt of statements) {
      const result = await this.executeSingle(stmt);
      results.push(result);
    }

    return results;
  }

  /**
   * Execute a single SQL statement and return a structured QueryResult.
   */
  private async executeSingle(sql: string): Promise<QueryResult> {
    const stmtType = this.detectStatementType(sql);
    const maxRows = vscode.workspace.getConfiguration('db2').get<number>('maxRows', 1000);
    const start = Date.now();

    try {
      if (stmtType === StatementType.SELECT || stmtType === StatementType.CALL) {
        // Queries that return result sets
        const { rows, columns } = await this.connManager.executeWithMetadata(sql);
        const elapsed = Date.now() - start;

        const columnInfos: ColumnInfo[] =
          columns.length > 0
            ? columns
            : rows.length > 0
              ? Object.keys(rows[0]).map(name => ({
                  name,
                  dataType: 'UNKNOWN',
                  nullable: true,
                }))
              : [];

        return {
          columns: columnInfos,
          rows: rows.slice(0, maxRows),
          rowCount: Math.min(rows.length, maxRows),
          totalRows: rows.length,
          executionTimeMs: elapsed,
          statementType: stmtType,
          truncated: rows.length > maxRows,
        };
      } else {
        // DML / DDL — no result set expected
        const affected = await this.connManager.executeNonQuery(sql);
        const elapsed = Date.now() - start;

        return {
          columns: [],
          rows: [],
          rowCount: 0,
          totalRows: 0,
          executionTimeMs: elapsed,
          statementType: stmtType,
          affectedRows: affected,
          truncated: false,
        };
      }
    } catch (err: any) {
      const elapsed = Date.now() - start;
      // Re-throw with timing info
      const enriched = new Error(err.message);
      (enriched as any).executionTimeMs = elapsed;
      (enriched as any).sql = sql;
      (enriched as any).statementType = stmtType;
      throw enriched;
    }
  }

  // ── Statement Parsing ──────────────────────────────────────────────────

  /**
   * Split SQL text into individual statements by semicolon.
   * Respects quoted strings and comments.
   */
  public splitStatements(sql: string): string[] {
    const statements: string[] = [];
    let current = '';
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let inLineComment = false;
    let inBlockComment = false;

    for (let i = 0; i < sql.length; i++) {
      const ch = sql[i];
      const next = sql[i + 1];

      // Handle comment state
      if (inLineComment) {
        if (ch === '\n') {
          inLineComment = false;
        }
        current += ch;
        continue;
      }
      if (inBlockComment) {
        current += ch;
        if (ch === '*' && next === '/') {
          current += '/';
          i++;
          inBlockComment = false;
        }
        continue;
      }

      // Handle quote state
      if (inSingleQuote) {
        current += ch;
        if (ch === "'" && next === "'") {
          current += "'";
          i++; // escaped quote
        } else if (ch === "'") {
          inSingleQuote = false;
        }
        continue;
      }
      if (inDoubleQuote) {
        current += ch;
        if (ch === '"') {
          inDoubleQuote = false;
        }
        continue;
      }

      // Detect start of comments
      if (ch === '-' && next === '-') {
        inLineComment = true;
        current += ch;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        current += ch;
        continue;
      }

      // Detect start of quotes
      if (ch === "'") {
        inSingleQuote = true;
        current += ch;
        continue;
      }
      if (ch === '"') {
        inDoubleQuote = true;
        current += ch;
        continue;
      }

      // Statement separator
      if (ch === ';') {
        const trimmed = current.trim();
        if (trimmed.length > 0) {
          statements.push(trimmed);
        }
        current = '';
        continue;
      }

      current += ch;
    }

    // Last statement (no trailing semicolon)
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      statements.push(trimmed);
    }

    return statements;
  }

  /**
   * Detect the type of SQL statement.
   */
  public detectStatementType(sql: string): StatementType {
    // Strip leading comments and whitespace
    const cleaned = sql
      .replace(/--[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim()
      .toUpperCase();

    if (cleaned.startsWith('SELECT') || cleaned.startsWith('WITH') || cleaned.startsWith('VALUES')) {
      return StatementType.SELECT;
    }
    if (cleaned.startsWith('INSERT')) { return StatementType.INSERT; }
    if (cleaned.startsWith('UPDATE')) { return StatementType.UPDATE; }
    if (cleaned.startsWith('DELETE') || cleaned.startsWith('TRUNCATE')) {
      return StatementType.DELETE;
    }
    if (cleaned.startsWith('CREATE')) { return StatementType.CREATE; }
    if (cleaned.startsWith('DROP')) { return StatementType.DROP; }
    if (cleaned.startsWith('ALTER')) { return StatementType.ALTER; }
    if (cleaned.startsWith('CALL')) { return StatementType.CALL; }
    return StatementType.OTHER;
  }

  /**
   * Generate a CRUD template for a table.
   */
  public async generateTemplate(
    type: 'INSERT' | 'UPDATE' | 'DELETE',
    schema: string,
    table: string
  ): Promise<string> {
    const columns = await this.connManager.getColumns(schema, table);
    const fqn = `"${schema}"."${table}"`;

    switch (type) {
      case 'INSERT': {
        const cols = columns.filter(c => !c.identity);
        const colNames = cols.map(c => `  "${c.name}"`).join(',\n');
        const values = cols
          .map(c => `  ${this.placeholderForType(c.dataType, c.name)}`)
          .join(',\n');
        return (
          `INSERT INTO ${fqn} (\n${colNames}\n) VALUES (\n${values}\n);`
        );
      }

      case 'UPDATE': {
        const setCols = columns
          .filter(c => !c.identity)
          .map(c => `  "${c.name}" = ${this.placeholderForType(c.dataType, c.name)}`)
          .join(',\n');
        return (
          `UPDATE ${fqn}\nSET\n${setCols}\nWHERE /* condition */;`
        );
      }

      case 'DELETE': {
        return `DELETE FROM ${fqn}\nWHERE /* condition */;`;
      }
    }
  }

  private placeholderForType(dataType: string, colName: string): string {
    const dt = dataType.toUpperCase();
    if (['INTEGER', 'SMALLINT', 'BIGINT', 'DECIMAL', 'NUMERIC', 'DOUBLE', 'REAL', 'FLOAT', 'DECFLOAT'].includes(dt)) {
      return `0 /* ${colName} */`;
    }
    if (['DATE'].includes(dt)) {
      return `CURRENT DATE /* ${colName} */`;
    }
    if (['TIME'].includes(dt)) {
      return `CURRENT TIME /* ${colName} */`;
    }
    if (['TIMESTAMP'].includes(dt)) {
      return `CURRENT TIMESTAMP /* ${colName} */`;
    }
    if (['BLOB', 'CLOB', 'DBCLOB', 'XML'].includes(dt)) {
      return `NULL /* ${colName} (${dt}) */`;
    }
    return `'value' /* ${colName} */`;
  }
}
