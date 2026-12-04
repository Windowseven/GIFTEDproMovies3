#!/usr/bin/env node
/**
 * Cross-platform ultra-low-RAM runner for the NestJS/Fastify backend on 4 GB RAM machines.
 * Caps V8 heap (256 MB runtime, 384 MB tsc), PostgreSQL pool size (DB_POOL_MAX=3),
 * reduces log noise (LOG_LEVEL=warn), and limits libuv threadpool concurrency.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mode = process.argv[2] || 'start';

const env = {
  ...process.env,
  DB_POOL_MAX: process.env.DB_POOL_MAX || '3',
  LOG_LEVEL: process.env.LOG_LEVEL || 'warn',
  UV_THREADPOOL_SIZE: process.env.UV_THREADPOOL_SIZE || '2',
};

function run(command, args, customEnv = env) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env: customEnv });
    child.on('exit', (code, signal) => {
      if (signal) {
        process.kill(process.pid, signal);
        return;
      }
      resolve(code ?? 0);
    });
  });
}

async function main() {
  if (mode === 'dev') {
    const tscBin = require.resolve('typescript/bin/tsc');
    console.log('[lowram-api] Compiling backend with 384 MB heap cap...');
    const buildCode = await run(process.execPath, [
      '--max-old-space-size=384',
      tscBin,
      '-p',
      'tsconfig.build.json',
    ]);
    if (buildCode !== 0) process.exit(buildCode);

    console.log(
      `[lowram-api] Starting backend watcher | heap=256MB | DB_POOL_MAX=${env.DB_POOL_MAX} | LOG_LEVEL=${env.LOG_LEVEL}`,
    );
    const watchCode = await run(process.execPath, [
      '--max-old-space-size=256',
      '--watch',
      'dist/main.js',
    ]);
    process.exit(watchCode);
  } else if (mode === 'start') {
    console.log(
      `[lowram-api] Starting backend | heap=256MB | DB_POOL_MAX=${env.DB_POOL_MAX} | LOG_LEVEL=${env.LOG_LEVEL}`,
    );
    const startCode = await run(process.execPath, [
      '--max-old-space-size=256',
      'dist/main.js',
    ]);
    process.exit(startCode);
  } else {
    console.error(`Unknown backend low-RAM mode "${mode}". Expected: dev | start`);
    process.exit(1);
  }
}

void main();
