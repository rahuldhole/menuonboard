import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectPackageManager, getPmCommand } from '../src/pm.mjs';
import { inferTag, isLifecycleHook, loadConfig } from '../src/config.mjs';

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'menuonboard-test-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('pm detection', () => {
  it('detects pnpm, yarn, bun, and defaults to npm', () => {
    withTempDir((dir) => {
      assert.equal(detectPackageManager(dir), 'npm');

      writeFileSync(join(dir, 'bun.lock'), '');
      assert.equal(detectPackageManager(dir), 'bun');
      rmSync(join(dir, 'bun.lock'));

      writeFileSync(join(dir, 'yarn.lock'), '');
      assert.equal(detectPackageManager(dir), 'yarn');
      rmSync(join(dir, 'yarn.lock'));

      writeFileSync(join(dir, 'pnpm-lock.yaml'), '');
      assert.equal(detectPackageManager(dir), 'pnpm');

      assert.equal(detectPackageManager(dir, 'npm'), 'npm');
    });
  });

  it('appends .cmd on win32 for npm/pnpm/yarn', () => {
    assert.equal(getPmCommand('npm', 'win32'), 'npm.cmd');
    assert.equal(getPmCommand('pnpm', 'win32'), 'pnpm.cmd');
    assert.equal(getPmCommand('yarn', 'win32'), 'yarn.cmd');
    assert.equal(getPmCommand('bun', 'win32'), 'bun');
    assert.equal(getPmCommand('npm', 'darwin'), 'npm');
  });
});

describe('tag inference & lifecycle hooks', () => {
  it('infers tags from script names', () => {
    assert.equal(inferTag('test'), 'TEST');
    assert.equal(inferTag('test:e2e'), 'TEST');
    assert.equal(inferTag('lint'), 'LINT');
    assert.equal(inferTag('typecheck'), 'LINT');
    assert.equal(inferTag('build'), 'BUILD');
    assert.equal(inferTag('dev'), 'DEV');
    assert.equal(inferTag('deploy:prod'), 'PROD');
    assert.equal(inferTag('db:migrate'), 'LOCAL');
    assert.equal(inferTag('custom'), 'TASK');
  });

  it('identifies pre/post lifecycle hooks', () => {
    const scripts = { build: 'tsc', prebuild: 'rm -rf dist', postbuild: 'echo done', prepare: 'husky' };
    assert.equal(isLifecycleHook('prebuild', scripts), true);
    assert.equal(isLifecycleHook('postbuild', scripts), true);
    assert.equal(isLifecycleHook('prepare', scripts), false);
    assert.equal(isLifecycleHook('build', scripts), false);
  });
});

describe('loadConfig', () => {
  it('merges scripts with menuonboard config and applies defaults', () => {
    withTempDir((dir) => {
      writeFileSync(join(dir, 'pnpm-lock.yaml'), '');
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({
          name: 'sample-app',
          version: '1.2.3',
          scripts: {
            dev: 'vite',
            prebuild: 'rm -rf dist',
            build: 'vite build',
            test: 'vitest',
            'deploy:prod': 'wrangler deploy',
            secret: 'echo hidden',
          },
          menuonboard: {
            title: 'Sample Control Center',
            hide: ['secret'],
            items: {
              'deploy:prod': {
                tag: 'PROD',
                desc: 'Publish to production',
                confirm: true,
                key: 'p',
              },
            },
          },
        })
      );

      const cfg = loadConfig(dir);
      assert.equal(cfg.title, 'Sample Control Center');
      assert.equal(cfg.packageManager, 'pnpm');

      const names = cfg.items.map((i) => i.name);
      assert.deepEqual(names, ['dev', 'build', 'test', 'deploy:prod']);

      const dev = cfg.items.find((i) => i.name === 'dev');
      assert.equal(dev.interactive, true);
      assert.equal(dev.tag, 'DEV');
      assert.equal(dev.key, '1');

      const deploy = cfg.items.find((i) => i.name === 'deploy:prod');
      assert.equal(deploy.tag, 'PROD');
      assert.equal(deploy.desc, 'Publish to production');
      assert.equal(deploy.confirm, true);
      assert.equal(deploy.key, 'p');
    });
  });
});
