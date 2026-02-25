# Changelog

All notable changes to the "DB2 LUW Client" extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Enhanced error handling for macOS code signature issues with ibm_db native module
- Added detailed troubleshooting instructions for macOS users encountering Team ID errors
- Improved error messages with step-by-step solutions for common installation issues

### Changed
- Updated README.md with macOS troubleshooting section
- Updated SETUP.md with comprehensive macOS code signature error solutions

## [1.0.0] - 2026-02-09

### Added
- Initial release of Db2 LUW Client for VS Code
- Connection management with multiple Db2 connections support
- SSL/TLS connection support with optional certificate paths
- Schema explorer with tree view for schemas, tables, and views
- Column details viewer (data types, nullability, defaults, identity columns)
- SQL query execution with multi-statement support
- Execute full file or selected text with keyboard shortcuts
- Results panel with sortable, filterable table view
- Multiple result tabs for multi-statement queries
- Export results as CSV or JSON
- CRUD template generation (INSERT, UPDATE, DELETE)
- Query timeout and max rows configuration
- Execution time display
- DML affected row counts
- Status bar connection indicator
- Right-click context menus for all operations
- Auto-commit mode configuration
- Secure password handling (never persisted to disk)

### Features
- **Keyboard Shortcuts**:
  - `Ctrl+Shift+E` (Mac: `Cmd+Shift+E`) - Execute entire SQL file
  - `Ctrl+Shift+R` (Mac: `Cmd+Shift+R`) - Execute selected text
- **Supported Db2 Versions**:
  - Db2 LUW 11.1+
  - Db2 LUW 11.5+
  - Db2 LUW 12.1+
  - Db2 on Cloud

[1.0.0]: https://github.com/ilkerender/db2luw_vscode/releases/tag/v1.0.0