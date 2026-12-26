import { describe, it, expect, beforeEach } from 'vitest';
import { LoginRateLimiter } from '../src/utils/loginRateLimiter';

describe('LoginRateLimiter - chống brute-force đăng nhập (UP-49)', () => {
  const T0 = new Date('2026-12-25T10:00:00.000Z').getTime();
  const KEY = 'sinhvien@school.edu.vn|127.0.0.1';
  let limiter: LoginRateLimiter;

  beforeEach(() => {
    limiter = new LoginRateLimiter(5, 15 * 60 * 1000);
  });

  it('5 lần sai liên tiếp thì lần thứ 6 bị chặn kèm retryAfterSeconds', () => {
    // 1. Arrange
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.check(KEY, T0 + i * 1000).blocked).toBe(false);
      limiter.recordFailure(KEY, T0 + i * 1000);
    }
    // 2. Act
    const status = limiter.check(KEY, T0 + 5000);
    // 3. Assert
    expect(status.blocked).toBe(true);
    expect(status.remainingAttempts).toBe(0);
    expect(status.retryAfterSeconds).toBeGreaterThan(0);
    expect(status.retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
  });

  it('đăng nhập đúng đặt lại bộ đếm (reset)', () => {
    // 1. Arrange
    for (let i = 0; i < 4; i += 1) {
      limiter.recordFailure(KEY, T0 + i * 1000);
    }
    expect(limiter.check(KEY, T0 + 4000).remainingAttempts).toBe(1);
    // 2. Act
    limiter.reset(KEY);
    // 3. Assert
    const status = limiter.check(KEY, T0 + 4000);
    expect(status.blocked).toBe(false);
    expect(status.remainingAttempts).toBe(5);
  });

  it('hết 15 phút thì được thử lại và bộ đếm cũ bị dọn', () => {
    // 1. Arrange
    for (let i = 0; i < 5; i += 1) {
      limiter.recordFailure(KEY, T0 + i * 1000);
    }
    expect(limiter.check(KEY, T0 + 5000).blocked).toBe(true);
    // 2. Act
        const afterWindow = limiter.check(KEY, T0 + 15 * 60 * 1000 + 5000);

    // 3. Assert
    expect(afterWindow.blocked).toBe(false);
    expect(afterWindow.remainingAttempts).toBe(5);
    expect(limiter.size()).toBe(0);
  });

  it('khoá theo cặp email + IP: email hoặc IP khác không bị ảnh hưởng', () => {
    // 1. Arrange
    for (let i = 0; i < 5; i += 1) {
      limiter.recordFailure(KEY, T0 + i * 1000);
    }
    // 2. Act & 3. Assert
    expect(limiter.check(KEY, T0 + 5000).blocked).toBe(true);
    expect(limiter.check('sinhvien@school.edu.vn|10.0.0.2', T0 + 5000).blocked).toBe(false);
    expect(limiter.check('nguoikhac@school.edu.vn|127.0.0.1', T0 + 5000).blocked).toBe(false);
  });
});
