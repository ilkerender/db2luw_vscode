# Db2 LUW Client for VS Code

A lightweight, focused Db2 LUW (Linux, Unix, Windows) client extension for Visual Studio Code by Ilker Ender. Execute queries, browse schemas, and generate CRUD templates — all from within your editor.

[![VS Code](https://img.shields.io/badge/VS%20Code-1.85+-blue)](https://code.visualstudio.com/)
[![Db2](https://img.shields.io/badge/Db2-LUW-green)](https://www.ibm.com/products/db2)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub](https://img.shields.io/github/stars/ilkerender/db2luw_vscode?style=social)](https://github.com/ilkerender/db2luw_vscode)

---

## Features

### Connection Management
- Add, remove, and switch between multiple Db2 connections
- SSL/TLS support with optional certificate paths
- Secure password handling (passwords are never persisted to disk)
- Status bar indicator showing active connection

### Schema Explorer
- Browse schemas, tables, and views in the sidebar
- View column details including data types, nullability, defaults, and identity columns
- Right-click context menu for all operations

### Query Execution
- Execute full SQL files or selected text
- Multi-statement support (semicolon-separated)
- Keyboard shortcuts: `Ctrl+Shift+E` (execute all), `Ctrl+Shift+R` (execute selection)
- Query timeout and max rows configurable via settings

### Results Panel
- Results displayed in a sortable, filterable table
- Multiple result tabs for multi-statement queries
- Copy results as CSV or JSON
- NULL values clearly indicated
- Execution time display
- DML statements show affected row counts

### CRUD Generation
- Right-click any table to generate INSERT, UPDATE, or DELETE templates
- Templates include all columns with appropriate placeholder values per data type
- Identity columns automatically excluded from INSERT templates

---

## Prerequisites

This extension requires the **IBM Db2 ODBC/CLI driver** (`ibm_db` npm package) which includes the native driver.

```bash
# The extension bundles ibm_db, but if you have issues:
npm install ibm_db
```

> **Note:** `ibm_db` requires the Db2 CLI/ODBC driver. On first install, it automatically downloads the `clidriver`. If you have a full Db2 client installed, set `IBM_DB_HOME` to point to it.

### Troubleshooting macOS Installation

If you encounter a **code signature error** on macOS (especially with Apple Silicon), try these solutions:

1. **Rebuild the native module locally:**
   ```bash
   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/
   npm rebuild ibm_db
   ```

2. **Clean reinstall:**
   ```bash
   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/
   rm -rf node_modules
   npm install
   ```

3. **For Apple Silicon (M1/M2/M3), ensure Rosetta is installed:**
   ```bash
   softwareupdate --install-rosetta
   ```

4. **Temporary workaround (disable code signature verification):**
   ```bash
   sudo codesign --remove-signature /Applications/Visual\ Studio\ Code.app/Contents/Frameworks/Code\ Helper.app/Contents/MacOS/Code\ Helper
   ```
   ⚠️ Note: This may need to be repeated after VS Code updates.

For more detailed troubleshooting, see [SETUP.md](SETUP.md).

---

## Quick Start

1. **Install the extension** from the VS Code marketplace (or install from `.vsix`)
2. **Click the Db2 icon** in the Activity Bar (left sidebar)
3. **Add a connection** using the `+` button
4. **Connect** by clicking the plug icon on your connection
5. **Browse** schemas and tables, or open a `.sql` file
6. **Execute** with `Ctrl+Shift+E` or the play button

---

## Commands

| Command | Shortcut | Description |
|---------|----------|-------------|
| `Db2: Add Connection` | N/A | Add a new Db2 connection profile |
| `Db2: Connect` | N/A | Connect to a Db2 database |
| `Db2: Disconnect` | N/A | Disconnect from active connection |
| `Db2: Execute Query` | `Ctrl+Shift+E` | Execute entire SQL file |
| `Db2: Execute Selected Query` | `Ctrl+Shift+R` | Execute selected text only |
| `Db2: New Query Window` | N/A | Open a new SQL editor |
| `Db2: Show Table Data` | N/A | SELECT top 100 rows from a table |
| `Db2: Generate INSERT Template` | N/A | Generate INSERT for a table |
| `Db2: Generate UPDATE Template` | N/A | Generate UPDATE for a table |
| `Db2: Generate DELETE Template` | N/A | Generate DELETE for a table |
| `Db2: Refresh Explorer` | N/A | Refresh the schema tree |

---

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `db2.maxRows` | `1000` | Maximum rows to fetch in results |
| `db2.queryTimeout` | `30` | Query timeout in seconds |
| `db2.autoCommit` | `true` | Enable auto-commit mode |
| `db2.showExecutionTime` | `true` | Show execution time in results |

---

## Connection String Format

Under the hood, connections use the IBM Data Server Driver format:

```
DATABASE=MYDB;HOSTNAME=myhost;PORT=50000;PROTOCOL=TCPIP;UID=user;PWD=pass;
```

SSL connections add:
```
SECURITY=SSL;SSLServerCertificate=/path/to/cert.arm;
```

---

## Building from Source

```bash
git clone https://github.com/ilkerender/db2luw_vscode.git
cd db2luw_vscode
npm install
npm run compile
```

To create a `.vsix` package:
```bash
npm run package
```

Install the `.vsix`:
```bash
code --install-extension db2-luw-client-1.0.0.vsix
```

---

## Architecture

```
src/
├── extension.ts                 # Entry point, command registration
├── utils/
│   ├── types.ts                 # TypeScript interfaces & enums
│   ├── connectionManager.ts     # DB2 connection lifecycle & introspection
│   └── queryExecutor.ts         # SQL parsing, execution, template generation
├── providers/
│   └── db2TreeProvider.ts       # Sidebar tree view (schemas, tables, columns)
└── panels/
    └── resultsPanel.ts          # Webview results grid
```

---

## Supported Db2 Versions

- Db2 LUW 11.1+
- Db2 LUW 11.5+
- Db2 LUW 12.1+
- Db2 on Cloud

---

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Issues & Support

- **Report bugs**: [GitHub Issues](https://github.com/ilkerender/db2luw_vscode/issues)
- **Feature requests**: [GitHub Issues](https://github.com/ilkerender/db2luw_vscode/issues)
- **Questions**: [GitHub Discussions](https://github.com/ilkerender/db2luw_vscode/discussions)

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Acknowledgments

- Built with [ibm_db](https://github.com/ibmdb/node-ibm_db) Node.js driver
- Inspired by the need for a lightweight Db2 client in VS Code

---

## Author

**Ilker Ender**
- GitHub: [@ilkerender](https://github.com/ilkerender)

Made for the Db2 community
