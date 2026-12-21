import { describe, it, expect } from 'vitest';
import { escapeCsvCell } from '../src/utils/helpers';

describe('escapeCsvCell — chống CSV injection', () => {
  it('thêm dấu nháy đơn trước chuỗi bắt đầu bằng =, +, -, @', () => {
    const inputs = ['=1+1', '+84901234567', '-2+3', '@SUM(A1)'];
    const outputs = inputs.map((v) => escapeCsvCell(v));
    expect(outputs).toEqual(["'=1+1", "'+84901234567", "'-2+3", "'@SUM(A1)"]);
  });

  it('thêm dấu nháy đơn khi có khoảng trắng hoặc tab đứng trước ký tự công thức', () => {
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1");
    expect(escapeCsvCell('\t=1')).toBe("'\t=1");
  });

  it('bọc nháy kép và nhân đôi nháy kép với công thức chứa dấu phẩy hoặc nháy kép', () => {
    const value = '=HYPERLINK("http://evil","bam")';
    const result = escapeCsvCell(value);
    expect(result).toBe('"\'=HYPERLINK(""http://evil"",""bam"")"');
  });

  it('giữ nguyên chuỗi bình thường và xử lý null/undefined/số', () => {
    expect(escapeCsvCell('Nguyễn Văn A')).toBe('Nguyễn Văn A');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell(5)).toBe('5');
  });
});