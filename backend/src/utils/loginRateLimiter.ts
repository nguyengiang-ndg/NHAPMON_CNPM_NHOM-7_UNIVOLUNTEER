export interface LoginRateLimitStatus {
  blocked: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Bộ đếm giới hạn tần suất đăng nhập trong bộ nhớ.
 * - Khoá theo cặp "email|ip".
 * - Chỉ tính các lần đăng nhập sai (HTTP 401) do người gọi recordFailure().
 * - Cửa sổ trượt 15 phút, tối đa 5 lần sai; lần thứ 6 trở đi bị chặn.
 * - Dọn mục hết hạn theo kiểu lazy (khi check() được gọi), không dùng setInterval.
 */
export class LoginRateLimiter {
  private readonly failures = new Map<string, number[]>();
  private lastPruneAt = 0;

  constructor(
    private readonly maxAttempts: number = DEFAULT_MAX_ATTEMPTS,
    private readonly windowMs: number = DEFAULT_WINDOW_MS
  ) {}

  private prune(nowMs: number): void {
    if (nowMs - this.lastPruneAt < this.windowMs) return;
    this.lastPruneAt = nowMs;
    for (const [key, timestamps] of this.failures) {
      const fresh = timestamps.filter((t) => nowMs - t < this.windowMs);
      if (fresh.length === 0) {
        this.failures.delete(key);
      } else {
        this.failures.set(key, fresh);
      }
    }
  }

  private recent(key: string, nowMs: number): number[] {
    return (this.failures.get(key) ?? []).filter((t) => nowMs - t < this.windowMs);
  }

  public check(key: string, nowMs: number = Date.now()): LoginRateLimitStatus {
    this.prune(nowMs);
    const list = this.recent(key, nowMs);
    if (list.length === 0) {
      this.failures.delete(key);
      return { blocked: false, remainingAttempts: this.maxAttempts, retryAfterSeconds: 0 };
    }
    this.failures.set(key, list);
    if (list.length >= this.maxAttempts) {
      const retryAfterMs = this.windowMs - (nowMs - list[0]);
      return {
        blocked: true,
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000))
      };
    }
    return {
      blocked: false,
      remainingAttempts: this.maxAttempts - list.length,
      retryAfterSeconds: 0
    };
  }

  public recordFailure(key: string, nowMs: number = Date.now()): void {
    const list = this.recent(key, nowMs);
    list.push(nowMs);
    this.failures.set(key, list);
  }

  public reset(key: string): void {
    this.failures.delete(key);
  }

  public size(): number {
    return this.failures.size;
  }
}
