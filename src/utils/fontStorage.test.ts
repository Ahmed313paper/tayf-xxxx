import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanFontFamilyName,
  detectArabicSupportFromSfnt,
  detectFontLanguage,
  formatFontImportToast,
  isSupportedFontFilename,
} from './fontStorage';

function buildMinimalSfntWithOs2UnicodeRange1(unicodeRange1: number): Uint8Array {
  // 12-byte header + 16-byte table record + 48-byte OS/2 table = 76 bytes
  const buf = new Uint8Array(76);
  const view = new DataView(buf.buffer);
  view.setUint32(0, 0x00010000, false); // TrueType sfnt
  view.setUint16(4, 1, false); // numTables = 1
  // Table record 'OS/2' at offset 12
  buf[12] = 'O'.charCodeAt(0);
  buf[13] = 'S'.charCodeAt(0);
  buf[14] = '/'.charCodeAt(0);
  buf[15] = '2'.charCodeAt(0);
  view.setUint32(20, 28, false); // offset = 28
  view.setUint32(24, 48, false); // length = 48
  // ulUnicodeRange1 sits at tableOffset + 42 = 70
  view.setUint32(28 + 42, unicodeRange1, false);
  return buf;
}

test('isSupportedFontFilename accepts valid font files and ignores macOS metadata', () => {
  assert.equal(isSupportedFontFilename('Cairo-Bold.ttf'), true);
  assert.equal(isSupportedFontFilename('fonts/Tajawal.OTF'), true);
  assert.equal(isSupportedFontFilename('Inter.woff2'), true);
  assert.equal(isSupportedFontFilename('__MACOSX/._Cairo.ttf'), false);
  assert.equal(isSupportedFontFilename('.DS_Store'), false);
  assert.equal(isSupportedFontFilename('readme.txt'), false);
});

test('cleanFontFamilyName normalizes underscores and preserves Arabic and Latin characters', () => {
  assert.equal(cleanFontFamilyName('fonts/GE_SS_Two_Bold.otf'), 'GE SS Two Bold');
  assert.equal(cleanFontFamilyName('خط_الرقعة_الجميل.ttf'), 'خط الرقعة الجميل');
});

test('detectArabicSupportFromSfnt inspects OS/2 Arabic Unicode range bit 13', () => {
  const arabicSfnt = buildMinimalSfntWithOs2UnicodeRange1(1 << 13);
  const latinSfnt = buildMinimalSfntWithOs2UnicodeRange1(1 << 0);
  assert.equal(detectArabicSupportFromSfnt(arabicSfnt), true);
  assert.equal(detectArabicSupportFromSfnt(latinSfnt), false);
  assert.equal(detectArabicSupportFromSfnt(new Uint8Array([1, 2, 3])), null);
});

test('detectFontLanguage classifies Arabic vs English fonts accurately', () => {
  const latinSfnt = buildMinimalSfntWithOs2UnicodeRange1(1 << 0);
  const arabicSfnt = buildMinimalSfntWithOs2UnicodeRange1(1 << 13);

  assert.equal(detectFontLanguage('خط_الديواني.ttf', latinSfnt, 'en'), 'ar');
  assert.equal(detectFontLanguage('Almarai-Bold.ttf', latinSfnt, 'en'), 'ar');
  assert.equal(detectFontLanguage('UnknownFont.ttf', arabicSfnt, 'en'), 'ar');
  assert.equal(detectFontLanguage('Montserrat-SemiBold.ttf', latinSfnt, 'ar'), 'en');
});

test('formatFontImportToast formats Arabic pluralization and English counts', () => {
  assert.equal(formatFontImportToast(0, 'ar'), 'لم يتم العثور على ملفات خطوط صالحة');
  assert.equal(formatFontImportToast(1, 'ar'), 'تم إضافة خط واحد بنجاح');
  assert.equal(formatFontImportToast(2, 'ar'), 'تم إضافة خطين بنجاح');
  assert.equal(formatFontImportToast(6, 'ar'), 'تم إضافة 6 خطوط بنجاح');
  assert.equal(formatFontImportToast(14, 'ar'), 'تم إضافة 14 خطاً بنجاح');
  assert.equal(formatFontImportToast(3, 'en'), 'Added 3 fonts successfully');
});
