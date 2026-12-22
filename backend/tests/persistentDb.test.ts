import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDatabase,
  isAzureAppService,
  resolveDefaultDbPath,
  warnIfEphemeralDbPath,
} from '../src/db/database';

describe('Lưu trữ SQLite bền vững (DB_PATH & Azure App Service)', () => {
  const originalEnv = {
    DB_PATH: process.env.DB_PATH,
    VERCEL: process.env.VERCEL,
    WEBSITE_SITE_NAME: process.env.WEBSITE_SITE_NAME,
    WEBSITE_INSTANCE_ID: process.env.WEBSITE_INSTANCE_ID,
    HOME: process.env.HOME,
  };
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'univolunteer-persist-test-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    vi.restoreAllMocks();

    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }

    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('giữ nguyên dữ liệu sau khi đóng và mở lại CSDL với DB_PATH ghi được', () => {
    const dir = makeTempDir();
    const dbFile = path.join(dir, 'nested', 'univolunteer.db');
    process.env.DB_PATH = dbFile;

    const db1 = createDatabase();
    db1.prepare(
      `INSERT INTO system_settings (key, value, description)
       VALUES (?, ?, ?)`
    ).run('PERSIST_CHECK', 'ok-2026', 'Kiểm tra persistence');
    db1.close();

    const db2 = createDatabase();
    const row = db2
      .prepare('SELECT value FROM system_settings WHERE key = ?')
      .get('PERSIST_CHECK') as { value: string } | undefined;
    db2.close();

    expect(row?.value).toBe('ok-2026');
  });

  it('ưu tiên DB_PATH hơn đường dẫn mặc định của Vercel và Azure App Service', () => {
    const customPath = '/custom/persistent/app.db';
    const resolved = resolveDefaultDbPath({
      DB_PATH: `  ${customPath}  `,
      VERCEL: '1',
      WEBSITE_SITE_NAME: 'univolunteer',
      HOME: '/home',
    });

    expect(resolved).toBe(customPath);
  });

  it('bỏ qua DB_PATH chỉ có khoảng trắng và fallback về mặc định', () => {
    const resolved = resolveDefaultDbPath({
      DB_PATH: '   ',
      VERCEL: '1',
    });

    expect(resolved).toBe('/tmp/univolunteer.db');
  });

  it('nhận diện Azure App Service và mặc định lưu ngoài wwwroot', () => {
    expect(isAzureAppService({})).toBe(false);
    expect(isAzureAppService({ WEBSITE_SITE_NAME: 'univolunteer' })).toBe(true);
    expect(isAzureAppService({ WEBSITE_INSTANCE_ID: 'abc123' })).toBe(true);

    const azureLinux = resolveDefaultDbPath({
      WEBSITE_SITE_NAME: 'univolunteer',
      HOME: '/home',
    });
    expect(azureLinux).toBe('/home/data/univolunteer.db');
    expect(azureLinux.toLowerCase()).not.toContain('wwwroot');

    const azureWwwrootHome = resolveDefaultDbPath({
      WEBSITE_SITE_NAME: 'univolunteer',
      HOME: '/home/site/wwwroot',
    });
    expect(azureWwwrootHome).toBe('/home/data/univolunteer.db');
    expect(azureWwwrootHome.toLowerCase()).not.toContain('wwwroot');
  });

  it('cảnh báo rõ khi đường dẫn CSDL trỏ vào thư mục tạm hoặc wwwroot', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(warnIfEphemeralDbPath('/tmp/univolunteer.db')).toBe(true);
    expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining('thư mục tạm'));

    expect(warnIfEphemeralDbPath(path.join(os.tmpdir(), 'temp.db'))).toBe(true);
    expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining('thư mục tạm'));

    expect(warnIfEphemeralDbPath('/home/site/wwwroot/data/univolunteer.db')).toBe(true);
    expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining('wwwroot'));

    expect(warnIfEphemeralDbPath('D:\\home\\site\\wwwroot\\univolunteer.db')).toBe(true);
    expect(warnSpy).toHaveBeenLastCalledWith(expect.stringContaining('wwwroot'));

    warnSpy.mockClear();
    expect(warnIfEphemeralDbPath('/home/data/univolunteer.db')).toBe(false);
    expect(warnIfEphemeralDbPath(':memory:')).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('báo lỗi rõ ràng khi đường dẫn CSDL không thể tạo hoặc không có quyền ghi', () => {
    const dir = makeTempDir();
    const blockerFile = path.join(dir, 'not-a-directory');
    fs.writeFileSync(blockerFile, 'blocker', 'utf8');

    expect(() => createDatabase(path.join(blockerFile, 'univolunteer.db'))).toThrow(
      /Không có quyền ghi.*DB_PATH/
    );

    const writableDir = path.join(dir, 'readonly-mock');
    fs.mkdirSync(writableDir, { recursive: true });
    vi.spyOn(fs, 'accessSync').mockImplementation(() => {
      throw new Error('EACCES: permission denied');
    });

    expect(() => createDatabase(path.join(writableDir, 'univolunteer.db'))).toThrow(
      /Không có quyền ghi.*EACCES/
    );
  });
});
