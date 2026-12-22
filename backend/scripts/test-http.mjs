import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, '..');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Không thể cấp phát cổng tạm.')));
        return;
      }
      const { port } = addr;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

function resolveServerSpawnArgs() {
  const tsxCli = path.join(BACKEND_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const srcEntry = path.join(BACKEND_DIR, 'src', 'server.ts');
  const distEntry = path.join(BACKEND_DIR, 'dist', 'server.js');

  if (fs.existsSync(tsxCli) && fs.existsSync(srcEntry)) {
    return [tsxCli, srcEntry];
  }
  if (fs.existsSync(distEntry)) {
    return [distEntry];
  }
  throw new Error('Không tìm thấy tsx CLI hoặc dist/server.js để khởi động backend.');
}

async function waitForServerReady(baseUrl, child, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Backend thoát sớm với mã ${child.exitCode}.`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        return;
      }
      lastError = new Error(`Health check trả mã ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  throw new Error(
    `Backend không sẵn sàng sau ${timeoutMs}ms${lastError ? `: ${lastError.message}` : ''}`
  );
}

async function stopChildProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  await new Promise((resolve) => {
    const forceTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
    }, 3000);
    forceTimer.unref();

    child.once('exit', () => {
      clearTimeout(forceTimer);
      resolve();
    });

    child.kill('SIGTERM');
  });
}

function cleanupTempDir(tmpDir) {
  if (!tmpDir) return;
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch (err) {
    console.warn(`Cảnh báo: không thể xóa thư mục tạm ${tmpDir}: ${err.message}`);
  }
}

async function runHttpTests(_ctx) {
  // Các ca kiểm thử tuyến chính sẽ được bổ sung ở bước tiếp theo.
  return { passed: 0, failed: 0 };
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'univolunteer-http-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  const adminEmail = 'admin-http-test@univolunteer.local';
  const adminPassword = `HttpTestAdmin@${crypto.randomBytes(6).toString('hex')}`;
  const jwtSecret = crypto.randomBytes(32).toString('hex');

  const args = resolveServerSpawnArgs();
  const logs = [];

  const child = spawn(process.execPath, args, {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DB_PATH: dbPath,
      VERCEL: '0',
      JWT_SECRET: jwtSecret,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: adminPassword,
      CORS_ORIGINS: 'http://localhost:5173',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      RESEND_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()));

  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await stopChildProcess(child);
    cleanupTempDir(tmpDir);
  };

  const onSignal = async () => {
    await cleanup();
    process.exit(1);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  let exitCode = 0;
  try {
    console.log(`Khởi động backend tạm tại ${baseUrl} (DB tạm: ${dbPath})`);
    await waitForServerReady(baseUrl, child);

    const { failed } = await runHttpTests({ baseUrl, adminEmail, adminPassword });
    if (failed > 0) {
      exitCode = 1;
    }
  } catch (err) {
    console.error(`[FAIL] Lỗi chạy kiểm thử HTTP: ${err.message}`);
    if (logs.length > 0) {
      console.error('--- Log backend ---');
      console.error(logs.join('').trim());
    }
    exitCode = 1;
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    await cleanup();
  }

  process.exit(exitCode);
}

main();
