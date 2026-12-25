import { AppError } from '../types/models';

const FORMULA_CHAR_REGEX = /[=+\-@]/;
const CONTROL_CHAR_REGEX = /[\x00-\x1F\x7F]/;
const PHONE_REGEX = /^\d{10}$/;
const STUDENT_CODE_REGEX = /^[A-Za-z0-9]{6,20}$/;

export function validateFullName(raw: string | undefined | null): string {
  const fullName = (raw ?? '').trim();
  if (!fullName) {
    throw new AppError('Họ tên không được để trống.', 400);
  }
  if (fullName.length < 2 || fullName.length > 100) {
    throw new AppError('Họ tên phải có độ dài từ 2 đến 100 ký tự.', 400);
  }
  if (CONTROL_CHAR_REGEX.test(fullName)) {
    throw new AppError('Họ tên không được chứa ký tự điều khiển.', 400);
  }
  if (FORMULA_CHAR_REGEX.test(fullName)) {
    throw new AppError('Họ tên không được chứa ký tự công thức (=, +, -, @).', 400);
  }
  return fullName;
}

export function validatePhone(raw: string | undefined | null): string {
  const phone = (raw ?? '').trim();
  if (!phone) {
    throw new AppError('Số điện thoại không được để trống.', 400);
  }
  if (!PHONE_REGEX.test(phone)) {
    throw new AppError('Số điện thoại phải gồm đúng 10 chữ số.', 400);
  }
  return phone;
}

export function validateStudentCode(raw: string | undefined | null): string {
  const studentCode = (raw ?? '').trim().toUpperCase();
  if (!studentCode) {
    throw new AppError('Mã sinh viên không được để trống.', 400);
  }
  if (!STUDENT_CODE_REGEX.test(studentCode)) {
    throw new AppError('Mã sinh viên phải gồm 6 đến 20 ký tự chữ và số.', 400);
  }
  return studentCode;
}
