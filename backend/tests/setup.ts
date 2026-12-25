// Chỉ dùng cho môi trường kiểm thử, không dùng khi chạy thật.
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-only-jwt-secret-khong-dung-cho-production-2026';
}
if (!process.env.ADMIN_PASSWORD) {
  process.env.ADMIN_PASSWORD = 'TestAdmin@123';
}
