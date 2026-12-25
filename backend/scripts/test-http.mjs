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

async function runHttpTests({ baseUrl, adminEmail, adminPassword }) {
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const adminLoginBody = await adminLoginRes.json();
  if (adminLoginRes.status !== 200 || !adminLoginBody.token) {
    throw new Error(`Không thể đăng nhập tài khoản Admin tạm (status ${adminLoginRes.status}).`);
  }
  const adminToken = adminLoginBody.token;

  const studentRegRes = await fetch(`${baseUrl}/api/auth/register-student`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student-http-test@univolunteer.local',
      studentCode: 'HTTP001',
      fullName: 'Sinh viên Kiểm thử HTTP',
      dob: '2005-01-15',
      phone: '0912345678',
      password: `HttpTestStudent@${crypto.randomBytes(6).toString('hex')}`,
    }),
  });
  const studentRegBody = await studentRegRes.json();
  if (studentRegRes.status !== 201 || !studentRegBody.token) {
    throw new Error(`Không thể tạo tài khoản Sinh viên tạm (status ${studentRegRes.status}).`);
  }
  const studentToken = studentRegBody.token;

  const cases = [
    {
      name: 'GET /api/health -> 200',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/health`);
        const body = await res.json();
        if (res.status !== 200) {
          return { ok: false, detail: `kỳ vọng 200, nhận ${res.status}` };
        }
        if (body.status !== 'ok') {
          return { ok: false, detail: `kỳ vọng body.status === "ok", nhận ${JSON.stringify(body)}` };
        }
        return { ok: true, detail: 'status=ok' };
      },
    },
    {
      name: 'GET /api/activities -> 200',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/activities`);
        const body = await res.json();
        if (res.status !== 200) {
          return { ok: false, detail: `kỳ vọng 200, nhận ${res.status}` };
        }
        if (!Array.isArray(body.activities)) {
          return { ok: false, detail: 'kỳ vọng body.activities là mảng' };
        }
        return { ok: true, detail: `${body.activities.length} hoạt động` };
      },
    },
    {
      name: 'GET /api/users/me (không token) -> 401',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/users/me`);
        if (res.status !== 401) {
          return { ok: false, detail: `kỳ vọng 401, nhận ${res.status}` };
        }
        return { ok: true, detail: 'chặn chưa đăng nhập' };
      },
    },
    {
      name: 'POST /api/auth/login (thiếu dữ liệu) -> 400',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (res.status !== 400) {
          return { ok: false, detail: `kỳ vọng 400, nhận ${res.status}` };
        }
        return { ok: true, detail: 'bắt lỗi input thiếu' };
      },
    },
    {
      name: 'GET /api/admin/dashboard (token STUDENT) -> 403',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/admin/dashboard`, {
          headers: { Authorization: `Bearer ${studentToken}` },
        });
        if (res.status !== 403) {
          return { ok: false, detail: `kỳ vọng 403, nhận ${res.status}` };
        }
        return { ok: true, detail: 'chặn sai vai trò' };
      },
    },
    {
      name: 'GET /api/admin/students/export-csv (token ADMIN) -> 200 + BOM \\uFEFF',
      run: async () => {
        const res = await fetch(`${baseUrl}/api/admin/students/export-csv`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.status !== 200) {
          return { ok: false, detail: `kỳ vọng 200, nhận ${res.status}` };
        }
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('text/csv')) {
          return { ok: false, detail: `content-type không phải text/csv: ${contentType}` };
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        const hasUtf8Bom =
          bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
        const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
        if (!hasUtf8Bom || !text.startsWith('\uFEFF')) {
          return { ok: false, detail: 'thiếu UTF-8 BOM (\\uFEFF) ở đầu file CSV' };
        }
        if (!text.includes('HTTP001')) {
          return { ok: false, detail: 'không thấy dữ liệu sinh viên HTTP001 trong CSV' };
        }
        return { ok: true, detail: 'text/csv + UTF-8 BOM hợp lệ' };
      },
    },
  ];

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < cases.length; i += 1) {
    const tc = cases[i];
    try {
      const result = await tc.run();
      if (result.ok) {
        passed += 1;
        console.log(`[PASS] ${i + 1}. ${tc.name} (${result.detail})`);
      } else {
        failed += 1;
        console.error(`[FAIL] ${i + 1}. ${tc.name} (${result.detail})`);
      }
    } catch (err) {
      failed += 1;
      console.error(`[FAIL] ${i + 1}. ${tc.name} (lỗi: ${err.message})`);
    }
  }

  console.log(`\nKết quả kiểm thử HTTP: ${passed}/${cases.length} PASS, ${failed} FAIL`);
  return { passed, failed };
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
