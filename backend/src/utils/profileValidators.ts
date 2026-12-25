import { AppError } from '../types/models';

const FORMULA_CHAR_REGEX = /[=+\-@]/;
const CONTROL_CHAR_REGEX = /[\x00-\x1F\x7F]/;
const PHONE_REGEX = /^\d{10}$/;
const STUDENT_CODE_REGEX = /^[A-Za-z0-9]{6,20}$/;

/**
 * [UP-51] Ki?m tra h? t?n:
 * - ?? d?i 2?100 k? t? sau khi trim
 * - Kh?ng ch?a k? t? ?i?u khi?n
 * - Kh?ng ch?a k? t? c?ng th?c (=, +, -, @) nh?m ch?ng CSV/Formula Injection
 */
export function validateFullName(raw: string | undefined | null): string {
  const fullName = (raw ?? '').trim();
  if (!fullName) {
    throw new AppError('H? t?n kh?ng ???c ?? tr?ng.', 400);
  }
  if (fullName.length < 2 || fullName.length > 100) {
    throw new AppError('H? t?n ph?i c? ?? d?i t? 2 ??n 100 k? t?.', 400);
  }
  if (CONTROL_CHAR_REGEX.test(fullName)) {
    throw new AppError('H? t?n kh?ng ???c ch?a k? t? ?i?u khi?n.', 400);
  }
  if (FORMULA_CHAR_REGEX.test(fullName)) {
    throw new AppError('H? t?n kh?ng ???c ch?a k? t? c?ng th?c (=, +, -, @).', 400);
  }
  return fullName;
}

/**
 * [UP-51] Ki?m tra s? ?i?n tho?i: b?t bu?c ??ng 10 ch? s?.
 */
export function validatePhone(raw: string | undefined | null): string {
  const phone = (raw ?? '').trim();
  if (!phone) {
    throw new AppError('S? ?i?n tho?i kh?ng ???c ?? tr?ng.', 400);
  }
  if (!PHONE_REGEX.test(phone)) {
    throw new AppError('S? ?i?n tho?i ph?i g?m ??ng 10 ch? s?.', 400);
  }
  return phone;
}

/**
 * [UP-51] Ki?m tra m? sinh vi?n: 6?20 k? t? ch? v? s? (kh?ng kho?ng tr?ng, kh?ng k? t? ??c bi?t).
 */
export function validateStudentCode(raw: string | undefined | null): string {
  const studentCode = (raw ?? '').trim().toUpperCase();
  if (!studentCode) {
    throw new AppError('M? sinh vi?n kh?ng ???c ?? tr?ng.', 400);
  }
  if (!STUDENT_CODE_REGEX.test(studentCode)) {
    throw new AppError('M? sinh vi?n ph?i g?m 6 ??n 20 k? t? ch? v? s?.', 400);
  }
  return studentCode;
}
