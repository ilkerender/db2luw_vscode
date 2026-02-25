# Contributing to Db2 LUW Client for VS Code

Thank you for your interest in contributing! This document provides guidelines for contributing to this project.

## Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/db2luw_vscode.git
   cd db2luw_vscode
   ```
3. **Install dependencies**:
   ```bash
   npm install
   ```
4. **Build the extension**:
   ```bash
   npm run compile
   ```

## Development Workflow

### Running the Extension

1. Open the project in VS Code
2. Press `F5` to launch the Extension Development Host
3. Test your changes in the new VS Code window

### Project Structure

```
src/
├── extension.ts              # Entry point, command registration
├── utils/
│   ├── types.ts              # TypeScript interfaces & enums
│   ├── connectionManager.ts  # Db2 connection lifecycle
│   └── queryExecutor.ts      # SQL parsing & execution
├── providers/
│   └── db2TreeProvider.ts    # Sidebar tree view
└── panels/
    └── resultsPanel.ts       # Webview results grid
```

### Making Changes

1. **Create a feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** following the coding standards below

3. **Test thoroughly** in the Extension Development Host

4. **Commit your changes**:
   ```bash
   git add .
   git commit -m "feat: add your feature description"
   ```

5. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```

6. **Create a Pull Request** on GitHub

## Coding Standards

### TypeScript

- Use TypeScript strict mode
- Follow existing code style and formatting
- Add JSDoc comments for public APIs
- Use meaningful variable and function names

### Commit Messages

Follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

- `feat:` - New features
- `fix:` - Bug fixes
- `docs:` - Documentation changes
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

Examples:
```
feat: add support for stored procedures
fix: resolve connection timeout issue
docs: update README with SSL configuration
```

## Testing

Before submitting a PR:

1. Test all affected commands and features
2. Verify the extension works with different Db2 versions
3. Check for console errors in the Extension Development Host
4. Test with both SSL and non-SSL connections

## Reporting Issues

When reporting issues, please include:

- VS Code version
- Extension version
- Db2 version and platform
- Steps to reproduce
- Expected vs actual behavior
- Error messages or logs

## Feature Requests

Feature requests are welcome! Please:

1. Check if the feature already exists or is planned
2. Describe the use case and benefits
3. Provide examples if applicable

## Code of Conduct

- Be respectful and inclusive
- Provide constructive feedback
- Focus on the code, not the person
- Help others learn and grow

## Questions?

Feel free to open an issue for questions or discussions about contributing.

Thank you for contributing!