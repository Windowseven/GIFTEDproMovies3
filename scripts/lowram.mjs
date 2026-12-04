#!/usr/bin/env node
/**
 * Cross-platform ultra-low-RAM runner for 4 GB RAM machines (macOS / Linux / Windows).
 * - Caps V8 heap size tightly (512 MB dev, 896 MB build, 256 MB production start)
 * - Sets NEXT_LOWRAM=1 to skip native sharp image decoder & React StrictMode double-mount
 * - Disables dev source maps & Next telemetry, and limits libuv threads
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');

const mode = process.argv[2] || 'dev';
const extraArgs = process.argv.slice(3);

const PRESETS = {
  dev: {
    maxOldSpaceMb: 512,
    args: ['dev', '--webpack', '--disable-source-maps'],
  },
  build: {
    maxOldSpaceMb: 896,
    args: ['build', '--webpack'],
  },
  start: {
    maxOldSpaceMb: 256,
    args: ['start'],
  },
};

const preset = PRESETS[mode];
if (!preset) {
  console.error(`Unknown low-RAM mode "${mode}". Expected: dev | build | start`);
  process.exit(1);
}

const existingNodeOptions = process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : '';
const env = {
  ...process.env,
  NODE_OPTIONS: `${existingNodeOptions}--max-old-space-size=${preset.maxOldSpaceMb}`.trim(),
  NEXT_LOWRAM: '1',
  NEXT_TELEMETRY_DISABLED: '1',
  UV_THREADPOOL_SIZE: process.env.UV_THREADPOOL_SIZE || '2',
};

console.log(
  `[lowram] Running Next.js (${mode}) | heap cap=${preset.maxOldSpaceMb}MB | NEXT_LOWRAM=1 | UV_THREADPOOL_SIZE=${env.UV_THREADPOOL_SIZE}`,
);

const child = spawn(process.execPath, [nextBin, ...preset.args, ...extraArgs], {
  stdio: 'inherit',
  env,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
