# `menuonboard`

Zero-dependency Node.js CLI/TUI that turns any project's `package.json` `scripts` into an interactive terminal control center.

## Usage

```bash
# Run in any Node.js project
npx menuonboard

# Or install globally
npm i -g menuonboard
menu
m
```

## CLI Options

- `-h, --help` — Show help
- `-v, --version` — Show version
- `--cwd <path>` — Run in a specific directory
- `--no-loop` — Exit after running one command

## Optional `package.json` Config

```json
{
  "menuonboard": {
    "title": "My Project Control Center",
    "subtitle": "Optional subtitle",
    "packageManager": "auto",
    "hide": ["prebuild", "postbuild"],
    "interactive": ["dev", "watch", "logs", "start"],
    "items": {
      "deploy:prod": {
        "tag": "PROD",
        "desc": "Publish to production",
        "confirm": true,
        "key": "p"
      }
    }
  }
}
```
