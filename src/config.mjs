import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, parse, resolve } from 'node:path';
import { detectPackageManager } from './pm.mjs';

const DEFAULT_INTERACTIVE = new Set(['dev', 'start', 'watch', 'serve', 'logs', 'tunnel']);
const HOTKEY_POOL = [
  ...'123456789',
  ...'abcdefghijklmnoprstuvwxyz', // 'q' is reserved for quit
];

/**
 * Walk up from startDir to find the nearest package.json.
 * @param {string} startDir
 * @returns {string | null}
 */
export function findNearestPackageJson(startDir) {
  let current = resolve(startDir);
  const { root } = parse(current);

  while (true) {
    const candidate = join(current, 'package.json');
    if (existsSync(candidate)) {
      return candidate;
    }
    if (current === root) {
      return null;
    }
    current = dirname(current);
  }
}

/**
 * Infer a short uppercase tag pill from a script name.
 * @param {string} name
 * @returns {string}
 */
export function inferTag(name) {
  const lower = name.toLowerCase();
  if (/(^|:|-|_)(test|spec|vitest|jest|playwright|cypress|e2e)/.test(lower)) return 'TEST';
  if (/(^|:|-|_)(lint|eslint|prettier|format|typecheck|tsc|check)/.test(lower)) return 'LINT';
  if (/(^|:|-|_)(build|compile|bundle|dist|pack)/.test(lower)) return 'BUILD';
  if (/(^|:|-|_)(prod|production|deploy|release|publish)/.test(lower)) return 'PROD';
  if (/(^|:|-|_)(local|docker|db|seed|migrate)/.test(lower)) return 'LOCAL';
  if (/(^|:|-|_)(dev|start|watch|serve|preview|logs|tunnel)/.test(lower)) return 'DEV';
  return 'TASK';
}

/**
 * Check if a script name is an npm pre/post lifecycle hook for another script.
 * @param {string} name
 * @param {Record<string, string>} scripts
 * @returns {boolean}
 */
export function isLifecycleHook(name, scripts) {
  if (name.startsWith('pre') && name.length > 3) {
    const base = name.slice(3);
    if (Object.hasOwn(scripts, base)) return true;
  }
  if (name.startsWith('post') && name.length > 4) {
    const base = name.slice(4);
    if (Object.hasOwn(scripts, base)) return true;
  }
  return false;
}

/**
 * Load and merge package.json scripts with optional menuonboard/tui config.
 * @param {string} [cwd=process.cwd()]
 */
export function loadConfig(cwd = process.cwd()) {
  const pkgPath = findNearestPackageJson(cwd);
  if (!pkgPath) {
    throw new Error(`No package.json found from ${cwd}`);
  }

  const projectDir = dirname(pkgPath);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const scripts = pkg.scripts ?? {};
  const userCfg = pkg.menuonboard ?? pkg.tui ?? {};

  const pm = detectPackageManager(projectDir, userCfg.packageManager ?? 'auto');
  const hideSet = new Set(Array.isArray(userCfg.hide) ? userCfg.hide : []);
  const interactiveSet = new Set([
    ...DEFAULT_INTERACTIVE,
    ...(Array.isArray(userCfg.interactive) ? userCfg.interactive : []),
  ]);
  const itemOverrides = userCfg.items ?? {};

  const usedKeys = new Set(['0', 'q']);
  for (const override of Object.values(itemOverrides)) {
    if (override?.key) {
      usedKeys.add(String(override.key).toLowerCase());
    }
  }

  let poolIdx = 0;
  const nextHotkey = () => {
    while (poolIdx < HOTKEY_POOL.length) {
      const candidate = HOTKEY_POOL[poolIdx++];
      if (!usedKeys.has(candidate)) {
        usedKeys.add(candidate);
        return candidate;
      }
    }
    return '';
  };

  const items = [];
  for (const [name, command] of Object.entries(scripts)) {
    const override = itemOverrides[name] ?? {};
    if (hideSet.has(name)) continue;
    if (!Object.hasOwn(itemOverrides, name) && isLifecycleHook(name, scripts)) continue;

    const key = override.key ? String(override.key).toLowerCase() : nextHotkey();
    const tag = override.tag ? String(override.tag).toUpperCase() : inferTag(name);
    const desc = override.desc ?? command;
    const interactive =
      typeof override.interactive === 'boolean'
        ? override.interactive
        : interactiveSet.has(name);
    const confirm = Boolean(override.confirm);

    items.push({
      name,
      command,
      tag,
      desc,
      interactive,
      confirm,
      key,
    });
  }

  return {
    title: userCfg.title ?? pkg.name ?? 'Project Control Center',
    subtitle: userCfg.subtitle ?? (pkg.version ? `v${pkg.version} • ${pm}` : pm),
    projectDir,
    packageManager: pm,
    items,
  };
}
