import assert from 'node:assert/strict';

const escapeCsv = (value: unknown): string => {
  let str = String(value ?? '');
  if (/^[ \t\r\n]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
};

// 1. Ký tự nguy hiểm ở đầu chuỗi (=, +, -, @)
assert.equal(escapeCsv('=CMD()'), `"'=CMD()"`);
assert.equal(escapeCsv('+1+1'), `"'+1+1"`);
assert.equal(escapeCsv('-20+SUM(A1:A5)'), `"'-20+SUM(A1:A5)"`);
assert.equal(escapeCsv('@SUM(1+1)'), `"'@SUM(1+1)"`);

// 2. Có khoảng trắng, tab hoặc xuống dòng đứng trước ký tự nguy hiểm
assert.equal(escapeCsv('  =HYPERLINK("http://evil.com")'), `"  '=HYPERLINK(""http://evil.com"")"`);
assert.equal(escapeCsv('\t+cmd'), `"\t'+cmd"`);
assert.equal(escapeCsv('\n-10'), `"\n'-10"`);

// 3. Dữ liệu bình thường, dấu ngoặc kép, dấu phẩy và null/undefined
assert.equal(escapeCsv('25S1020047'), `"25S1020047"`);
assert.equal(escapeCsv('Nguyễn "Văn" A, K49'), `"Nguyễn ""Văn"" A, K49"`);
assert.equal(escapeCsv(null), `""`);
assert.equal(escapeCsv(undefined), `""`);

console.log('All CSV injection & escaping test cases passed.');
