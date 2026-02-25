# Setup Guide for Db2 LUW Client

This guide will help you set up the development environment and prepare the project for GitHub.

## Prerequisites

- **Node.js** 18.x or 20.x
- **npm** 8.x or higher
- **VS Code** 1.85.0 or higher
- **Git** for version control

## Initial Setup

### 1. Clone the Repository

```bash
git clone https://github.com/ilkerender/db2luw_vscode.git
cd db2luw_vscode
```

### 2. Install Dependencies

```bash
npm install
```

This will install:
- TypeScript compiler
- VS Code extension API types
- `ibm_db` native driver (includes Db2 CLI driver)
- Development tools (`vsce` for packaging)

### 3. Compile TypeScript

```bash
npm run compile
```

This compiles TypeScript files from `src/` to `out/`.

### 4. Run in Development Mode

1. Open the project in VS Code
2. Press `F5` to launch the Extension Development Host
3. A new VS Code window will open with the extension loaded
4. Test your changes in this window

## Project Structure

```
db2luw_vscode/
├── .github/                    # GitHub configuration
│   ├── ISSUE_TEMPLATE/         # Issue templates
│   └── workflows/              # CI/CD workflows
├── .vscode/                    # VS Code workspace settings
│   ├── launch.json             # Debug configurations
│   ├── settings.json           # Editor settings
│   └── tasks.json              # Build tasks
├── resources/                  # Extension resources
│   └── .gitkeep                # (Add db2-icon.png here)
├── src/                        # Source code
│   ├── extension.ts            # Entry point
│   ├── panels/                 # Webview panels
│   │   └── resultsPanel.ts
│   ├── providers/              # Tree view providers
│   │   └── db2TreeProvider.ts
│   └── utils/                  # Utilities
│       ├── connectionManager.ts
│       ├── queryExecutor.ts
│       └── types.ts
├── .gitignore                  # Git ignore rules
├── .vscodeignore               # Files to exclude from VSIX
├── CHANGELOG.md                # Version history
├── CONTRIBUTING.md             # Contribution guidelines
├── LICENSE                     # MIT License
├── package.json                # Extension manifest
├── README.md                   # Project documentation
├── SETUP.md                    # This file
└── tsconfig.json               # TypeScript configuration
```

## Development Workflow

### Watch Mode

For continuous compilation during development:

```bash
npm run watch
```

This will automatically recompile TypeScript files when you save changes.

### Building

To compile the project:

```bash
npm run compile
```

### Packaging

To create a `.vsix` package for distribution:

```bash
npm run package
```

This creates `db2-luw-client-1.0.0.vsix` in the project root.

### Installing the VSIX

```bash
code --install-extension db2-luw-client-1.0.0.vsix
```

## Adding an Extension Icon

1. Create or obtain a 128x128 or 256x256 PNG icon
2. Save it as `resources/db2-icon.png`
3. The icon is already referenced in `package.json`

## Testing

### Manual Testing

1. Press `F5` in VS Code to launch Extension Development Host
2. Test all commands and features
3. Check the Debug Console for errors
4. Verify with different Db2 versions and configurations

### Automated Testing

Currently, the project uses placeholder tests. To add tests:

1. Create test files in `src/test/`
2. Update the `test` script in `package.json`
3. Run tests with `npm test`

## Publishing to GitHub

### First-Time Setup

```bash
# Initialize git (if not already done)
git init

# Add all files
git add .

# Commit
git commit -m "Initial commit: Db2 LUW Client v1.0.0"

# Add remote
git remote add origin https://github.com/ilkerender/db2luw_vscode.git

# Push to GitHub
git branch -M main
git push -u origin main
```

### Subsequent Updates

```bash
# Stage changes
git add .

# Commit with meaningful message
git commit -m "feat: add new feature"

# Push to GitHub
git push
```

## Publishing to VS Code Marketplace

### Prerequisites

1. Create a [Visual Studio Marketplace publisher account](https://marketplace.visualstudio.com/manage)
2. Generate a Personal Access Token (PAT) from Azure DevOps
3. Login with vsce:

```bash
npx vsce login <publisher-name>
```

### Publishing

```bash
# Publish to marketplace
npx vsce publish
```

Or publish a specific version:

```bash
npx vsce publish 1.0.1
```

## Troubleshooting

### ibm_db Installation Issues

If `ibm_db` fails to install:

1. Ensure you have build tools installed:
   - **Windows**: Visual Studio Build Tools
   - **macOS**: Xcode Command Line Tools
   - **Linux**: `build-essential` package

2. Set `IBM_DB_HOME` if you have a full Db2 client:
   ```bash
   export IBM_DB_HOME=/path/to/db2/client
   ```

3. Try manual installation:
   ```bash
   npm install ibm_db --build-from-source
   ```

### macOS Code Signature Error

If you encounter a code signature error on macOS (error message includes "code signature" or "Team ID"):

**Symptoms:**
```
Error: dlopen(...odbc_bindings.node, 0x0001): code signature in <...> not valid for use in process:
mapping process and mapped file (non-platform) have different Team IDs
```

**Solutions (try in order):**

1. **Rebuild the native module locally:**
   ```bash
   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/
   npm rebuild ibm_db
   ```

2. **Clean reinstall:**
   ```bash
   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/
   rm -rf node_modules package-lock.json
   npm install
   ```

3. **For Apple Silicon (M1/M2/M3 Macs):**
   
   Ensure Rosetta 2 is installed:
   ```bash
   softwareupdate --install-rosetta
   ```
   
   Then rebuild:
   ```bash
   cd ~/.bobide/extensions/ilkerender.db2-luw-client-*/
   npm rebuild ibm_db
   ```

4. **Verify your architecture:**
   ```bash
   uname -m  # Should show arm64 for Apple Silicon, x86_64 for Intel
   node -p "process.arch"  # Should match your system architecture
   ```

5. **Temporary workaround (disable code signature verification):**
   
   ⚠️ **Warning:** This reduces security and may need to be repeated after VS Code updates.
   
   ```bash
   sudo codesign --remove-signature /Applications/Visual\ Studio\ Code.app/Contents/Frameworks/Code\ Helper.app/Contents/MacOS/Code\ Helper
   ```
   
   After running this command, restart VS Code.

6. **Alternative: Use a different VS Code build:**
   
   If you're using VS Code Insiders or a custom build, try the stable release from [code.visualstudio.com](https://code.visualstudio.com/).

**Why does this happen?**

The `ibm_db` package includes native binaries that are pre-compiled. On macOS, these binaries must be code-signed with a valid Apple Developer certificate. When the binary's signature doesn't match the expected Team ID for the process loading it (VS Code), macOS blocks the load for security reasons.

**Best long-term solution:**

Rebuild the module locally (option 1 or 2 above) so it's compiled and signed on your specific machine.

### TypeScript Compilation Errors

```bash
# Clean and rebuild
rm -rf out/
npm run compile
```

### Extension Not Loading

1. Check the Extension Development Host console for errors
2. Verify `package.json` activation events
3. Ensure all dependencies are installed

## Environment Variables

Optional environment variables:

- `IBM_DB_HOME`: Path to Db2 client installation
- `NODE_ENV`: Set to `development` or `production`

## Useful Commands

```bash
# Install dependencies
npm install

# Compile TypeScript
npm run compile

# Watch mode (auto-compile)
npm run watch

# Package extension
npm run package

# Run tests
npm test

# Clean build artifacts
rm -rf out/ *.vsix
```

## Next Steps

1. Add an extension icon to `resources/db2-icon.png`
2. Test the extension thoroughly
3. Update version in `package.json` and `CHANGELOG.md`
4. Create a GitHub release
5. Publish to VS Code Marketplace

## Support

- **Issues**: [GitHub Issues](https://github.com/ilkerender/db2luw_vscode/issues)
- **Discussions**: [GitHub Discussions](https://github.com/ilkerender/db2luw_vscode/discussions)
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md)

---

Happy coding!