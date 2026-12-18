#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.mjs';
import { renderMenu } from '../src/ui.mjs';
import { runScript } from '../src/runner.mjs';

function getVersion() {
  const pkgPath = fileURLToPath(new URL('../package.json', import.meta.url));
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  return pkg.version;
}

function printHelp() {
  console.log(`menuonboard v${getVersion()}

Usage:
  menuonboard [options]
  menu [options]
  m [options]

Options:
  -h, --help      Show this help message
  -v, --version   Show version number
  --cwd <path>    Run in a specific directory (default: process.cwd())
  --no-loop       Exit after running one command instead of returning to menu`);
}

function parseArgs(argv) {
  const opts = {
    help: false,
    version: false,
    cwd: process.cwd(),
    loop: true,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-v' || arg === '--version') {
      opts.version = true;
    } else if (arg === '--no-loop') {
      opts.loop = false;
    } else if (arg === '--cwd') {
      const next = argv[++i];
      if (!next) {
        console.error('Error: --cwd requires a path argument.');
        process.exit(1);
      }
      opts.cwd = resolve(next);
    } else if (arg.startsWith('--cwd=')) {
      opts.cwd = resolve(arg.slice('--cwd='.length));
    } else {
      console.error(`Unknown option: ${arg}`);
      printHelp();
      process.exit(1);
    }
  }

  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (opts.version) {
    console.log(getVersion());
    process.exit(0);
  }

  let config;
  try {
    config = loadConfig(opts.cwd);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (config.items.length === 0) {
    console.log('No runnable scripts found in package.json.');
    process.exit(0);
  }

  const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);

  do {
    const selected = await renderMenu(config, { isTTY });
    if (!selected) {
      break;
    }

    await runScript(selected, config, { isTTY });
  } while (opts.loop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
