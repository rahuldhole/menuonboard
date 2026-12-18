import { existsSync } from 'node:fs';
import { join } from 'node:path';

const LOCKFILES = [
  { file: 'pnpm-lock.yaml', pm: 'pnpm' },
  { file: 'yarn.lock', pm: 'yarn' },
  { file: 'bun.lockb', pm: 'bun' },
  { file: 'bun.lock', pm: 'bun' },
  { file: 'package-lock.json', pm: 'npm' },
];

/**
 * Detect the package manager for a project directory based on lockfiles.
 * @param {string} projectDir
 * @param {string} [override='auto']
 * @returns {'npm' | 'pnpm' | 'yarn' | 'bun'}
 */
export function detectPackageManager(projectDir, override = 'auto', execPath = process.env.npm_execpath) {
  if (override && override !== 'auto') {
    return override;
  }

  for (const { file, pm } of LOCKFILES) {
    if (existsSync(join(projectDir, file))) {
      return pm;
    }
  }

  if (execPath) {
    const lower = execPath.toLowerCase();
    if (lower.includes('pnpm')) return 'pnpm';
    if (lower.includes('yarn')) return 'yarn';
    if (lower.includes('bun')) return 'bun';
  }

  return 'npm';
}

/**
 * Return the executable name for the given package manager on the current OS.
 * @param {string} pm
 * @param {string} [platform=process.platform]
 * @returns {string}
 */
export function getPmCommand(pm, platform = process.platform) {
  if (platform === 'win32' && (pm === 'npm' || pm === 'pnpm' || pm === 'yarn')) {
    return `${pm}.cmd`;
  }
  return pm;
}

/**
 * Return the CLI arguments to run a package.json script.
 * @param {string} pm
 * @param {string} scriptName
 * @returns {string[]}
 */
export function getRunArgs(pm, scriptName) {
  return ['run', scriptName];
}
