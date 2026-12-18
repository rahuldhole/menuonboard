import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { getPmCommand, getRunArgs } from './pm.mjs';

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

async function promptConfirm(item) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(`\n⚠ Run "${item.name}" (${item.command})? Are you sure? [y/N] `, (answer) => {
      rl.close();
      const normalized = answer.trim().toLowerCase();
      resolve(normalized === 'y' || normalized === 'yes');
    });
  });
}

async function waitForKey(isTTY) {
  if (!isTTY) return;

  process.stdout.write('\nPress any key to return to menu...');
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();

  return new Promise((resolve) => {
    const onKeypress = () => {
      process.stdin.removeListener('keypress', onKeypress);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
      process.stdin.pause();
      process.stdout.write('\n');
      resolve();
    };
    process.stdin.once('keypress', onKeypress);
  });
}

/**
 * Execute a selected script item using the detected package manager.
 * @param {object} item
 * @param {object} config
 * @param {{ isTTY: boolean }} options
 * @returns {Promise<number>} Exit code
 */
export async function runScript(item, config, { isTTY }) {
  if (item.confirm) {
    const confirmed = await promptConfirm(item);
    if (!confirmed) {
      console.log('Cancelled.');
      await waitForKey(isTTY);
      return 0;
    }
  }

  const cmd = getPmCommand(config.packageManager);
  const args = getRunArgs(config.packageManager, item.name);

  console.log(`\n▶ ${config.packageManager} ${args.join(' ')}\n`);

  if (item.interactive || !isTTY) {
    const code = await new Promise((resolve) => {
      const child = spawn(cmd, args, {
        cwd: config.projectDir,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      child.on('close', (exitCode) => resolve(exitCode ?? 1));
      child.on('error', (err) => {
        console.error(`Failed to start ${cmd}: ${err.message}`);
        resolve(1);
      });
    });

    if (isTTY) {
      await waitForKey(isTTY);
    }
    return code;
  }

  let frameIdx = 0;
  const timer = setInterval(() => {
    const frame = SPINNER_FRAMES[frameIdx % SPINNER_FRAMES.length];
    frameIdx++;
    process.stdout.write(`\r\x1b[36m${frame}\x1b[0m Running ${item.name}...`);
  }, 80);

  let output = '';
  const code = await new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: config.projectDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });

    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });

    child.on('close', (exitCode) => resolve(exitCode ?? 1));
    child.on('error', (err) => {
      output += `\nFailed to start ${cmd}: ${err.message}\n`;
      resolve(1);
    });
  });

  clearInterval(timer);
  process.stdout.write('\r\x1b[K');

  if (code === 0) {
    console.log(`\x1b[32m✔\x1b[0m ${item.name} completed successfully.`);
  } else {
    console.log(`\x1b[31m✖\x1b[0m ${item.name} failed (exit code ${code}).`);
  }

  if (output.trim()) {
    console.log('\n' + output.trimEnd());
  }

  await waitForKey(isTTY);
  return code;
}
