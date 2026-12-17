import { describe, it, expect, afterEach } from 'vitest';
import { createDatabase } from '../src/db/database';
import { ensureAdminAccount } from '../src/db/seed';
import { requireJwtSecret } from '../src/utils/helpers';

describe('Cấu hình bảo mật UP-36 (JWT_SECRET & ADMIN_PASSWORD)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalAdminPassword = process.env.ADMIN_PASSWORD;

  afterEach(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalAdminPassword === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = originalAdminPassword;
    }
  });

  it('requireJwtSecret(): báo lỗi khi thiếu hoặc chỉ có khoảng trắng', () => {
    delete process.env.JWT_SECRET;
    expect(() => requireJwtSecret()).toThrow(/JWT_SECRET/);

    process.env.JWT_SECRET = '   ';
    expect(() => requireJwtSecret()).toThrow(/JWT_SECRET/);
  });

  it('ensureAdminAccount(): báo lỗi khi DB trống và thiếu ADMIN_PASSWORD', () => {
    const db = createDatabase(':memory:');
    delete process.env.ADMIN_PASSWORD;

    expect(() => ensureAdminAccount(db)).toThrow(/ADMIN_PASSWORD/);
  });

  it('ensureAdminAccount(): không báo lỗi khi Admin đã tồn tại dù thiếu ADMIN_PASSWORD', () => {
    const db = createDatabase(':memory:');
    process.env.ADMIN_PASSWORD = 'TempAdminPass@2026';
    ensureAdminAccount(db);

    delete process.env.ADMIN_PASSWORD;
    expect(() => ensureAdminAccount(db)).not.toThrow();
  });
});
