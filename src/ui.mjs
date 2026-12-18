import readline from 'node:readline';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  clear: '\x1b[2J\x1b[H',
  hideCursor: '\x1b[?25l',
  showCursor: '\x1b[?25h',
  bgActive: '\x1b[48;5;236m',
  fgCyan: '\x1b[36m',
  fgGreen: '\x1b[32m',
  fgYellow: '\x1b[33m',
  fgRed: '\x1b[31m',
  fgMagenta: '\x1b[35m',
  fgBlue: '\x1b[34m',
  fgGray: '\x1b[90m',
  fgWhite: '\x1b[97m',
};

const TAG_COLORS = {
  TEST: ANSI.fgGreen,
  LINT: ANSI.fgYellow,
  BUILD: ANSI.fgBlue,
  DEV: ANSI.fgCyan,
  PROD: ANSI.fgRed,
  LOCAL: ANSI.fgMagenta,
  TASK: ANSI.fgGray,
};

function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function padRight(str, width) {
  const visible = stripAnsi(str).length;
  if (visible >= width) return str;
  return str + ' '.repeat(width - visible);
}

function truncate(str, maxLen) {
  if (str.length <= maxLen) return str;
  if (maxLen <= 1) return str.slice(0, maxLen);
  return str.slice(0, maxLen - 1) + '…';
}

function formatTag(tag) {
  const color = TAG_COLORS[tag] ?? ANSI.fgGray;
  return `${color}[${tag.padEnd(5)}]${ANSI.reset}`;
}

function drawBox(config, selectedIndex) {
  const cols = Math.min(Math.max(process.stdout.columns || 80, 56), 110);
  const innerWidth = cols - 4;

  const lines = [];
  lines.push(`${ANSI.fgCyan}╭${'─'.repeat(cols - 2)}╮${ANSI.reset}`);

  const titleLine = `${ANSI.bold}${ANSI.fgWhite}${truncate(config.title, innerWidth)}${ANSI.reset}`;
  lines.push(`${ANSI.fgCyan}│${ANSI.reset} ${padRight(titleLine, innerWidth)} ${ANSI.fgCyan}│${ANSI.reset}`);

  if (config.subtitle) {
    const subLine = `${ANSI.dim}${truncate(config.subtitle, innerWidth)}${ANSI.reset}`;
    lines.push(`${ANSI.fgCyan}│${ANSI.reset} ${padRight(subLine, innerWidth)} ${ANSI.fgCyan}│${ANSI.reset}`);
  }

  lines.push(`${ANSI.fgCyan}├${'─'.repeat(cols - 2)}┤${ANSI.reset}`);

  const nameColWidth = Math.min(
    24,
    Math.max(10, ...config.items.map((item) => item.name.length))
  );

  const rows = process.stdout.rows || 24;
  const chromeLines = config.subtitle ? 7 : 6;
  const maxVisible = Math.max(5, rows - chromeLines);
  let startIdx = 0;
  if (config.items.length > maxVisible) {
    startIdx = Math.max(0, Math.min(selectedIndex - Math.floor(maxVisible / 2), config.items.length - maxVisible));
  }
  const endIdx = Math.min(config.items.length, startIdx + maxVisible);

  for (let idx = startIdx; idx < endIdx; idx++) {
    const item = config.items[idx];
    const isActive = idx === selectedIndex;
    const pointer = isActive ? `${ANSI.fgCyan}❯${ANSI.reset}` : ' ';
    const hotkey = item.key ? `${ANSI.fgYellow}${item.key}${ANSI.reset}` : ' ';
    const tag = formatTag(item.tag);
    const name = truncate(item.name, nameColWidth).padEnd(nameColWidth);
    const prefixLen = 2 + 2 + 8 + nameColWidth + 2;
    const descMax = Math.max(8, innerWidth - prefixLen);
    const desc = truncate(item.desc, descMax);

    const rowContent = `${pointer} ${hotkey} ${tag} ${ANSI.bold}${name}${ANSI.reset}  ${ANSI.dim}${desc}${ANSI.reset}`;
    const padded = padRight(rowContent, innerWidth);
    const styled = isActive ? `${ANSI.bgActive}${padded}${ANSI.reset}` : padded;
    lines.push(`${ANSI.fgCyan}│${ANSI.reset} ${styled} ${ANSI.fgCyan}│${ANSI.reset}`);
  }

  lines.push(`${ANSI.fgCyan}├${'─'.repeat(cols - 2)}┤${ANSI.reset}`);
  const footer = `${ANSI.dim}↑/↓ or j/k: Move • Enter/Key: Run • q/Esc/0: Exit${ANSI.reset}`;
  lines.push(`${ANSI.fgCyan}│${ANSI.reset} ${padRight(truncate(footer, innerWidth + 8), innerWidth)} ${ANSI.fgCyan}│${ANSI.reset}`);
  lines.push(`${ANSI.fgCyan}╰${'─'.repeat(cols - 2)}╯${ANSI.reset}`);

  process.stdout.write(ANSI.clear + lines.join('\n') + '\n');
}

async function renderNonTTY(config) {
  console.log(`\n=== ${config.title} ===`);
  if (config.subtitle) {
    console.log(config.subtitle);
  }
  console.log('');

  config.items.forEach((item, idx) => {
    const num = String(idx + 1).padStart(2);
    const keyHint = item.key ? ` (${item.key})` : '';
    console.log(`  ${num}. [${item.tag}] ${item.name}${keyHint} - ${item.desc}`);
  });
  console.log('   0. Exit\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question('Select a script (number or key): ', (answer) => {
      rl.close();
      const trimmed = answer.trim().toLowerCase();
      if (!trimmed || trimmed === '0' || trimmed === 'q' || trimmed === 'exit') {
        resolve(null);
        return;
      }

      const byNum = Number.parseInt(trimmed, 10);
      if (!Number.isNaN(byNum) && byNum >= 1 && byNum <= config.items.length) {
        resolve(config.items[byNum - 1]);
        return;
      }

      const byKey = config.items.find((item) => item.key === trimmed);
      resolve(byKey ?? null);
    });
  });
}

/**
 * Render the interactive TUI menu (or non-TTY fallback) and return the selected item or null.
 * @param {object} config
 * @param {{ isTTY: boolean }} options
 * @returns {Promise<object | null>}
 */
export async function renderMenu(config, { isTTY }) {
  if (!isTTY) {
    return renderNonTTY(config);
  }

  let selectedIndex = 0;
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();
  process.stdout.write(ANSI.hideCursor);
  drawBox(config, selectedIndex);

  return new Promise((resolve) => {
    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
      process.stdin.pause();
      process.stdout.write(ANSI.showCursor);
    };

    const onKeypress = (str, key) => {
      if (!key) return;

      if (key.ctrl && key.name === 'c') {
        cleanup();
        process.stdout.write('\n');
        resolve(null);
        return;
      }

      if (key.name === 'escape' || key.name === 'q' || str === '0') {
        cleanup();
        process.stdout.write('\n');
        resolve(null);
        return;
      }

      if (key.name === 'up' || key.name === 'k') {
        selectedIndex = (selectedIndex - 1 + config.items.length) % config.items.length;
        drawBox(config, selectedIndex);
        return;
      }

      if (key.name === 'down' || key.name === 'j') {
        selectedIndex = (selectedIndex + 1) % config.items.length;
        drawBox(config, selectedIndex);
        return;
      }

      if (key.name === 'return' || key.name === 'enter') {
        const chosen = config.items[selectedIndex];
        cleanup();
        resolve(chosen);
        return;
      }

      if (str) {
        const lower = str.toLowerCase();
        const match = config.items.find((item) => item.key === lower);
        if (match) {
          cleanup();
          resolve(match);
        }
      }
    };

    process.stdin.on('keypress', onKeypress);
  });
}
