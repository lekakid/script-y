import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATE } from '../src/features/downloader/filename';
import { getGifConvert, getTemplate, previewFilename } from '../src/features/downloader/settings';
import type { ScopedStorage } from '../src/lib/storage';

describe('previewFilename', () => {
  it('기본 템플릿 예시', () => {
    expect(previewFilename(DEFAULT_TEMPLATE)).toBe('XDevelopers_1234567890123456789_1.jpg');
  });
  it('날짜 토큰과 하위 폴더', () => {
    expect(previewFilename('{user}/{date}-{index}.{ext}')).toBe('XDevelopers/20250305-1.jpg');
  });
  it('금지 문자만 있는 템플릿은 기본값으로', () => {
    expect(previewFilename('///')).toBe('XDevelopers_1234567890123456789_1.jpg');
  });
});

describe('getTemplate', () => {
  const mk = (v: unknown) => ({ get: (_k: string, d: unknown) => v ?? d }) as unknown as ScopedStorage;
  it('공백이면 기본값', () => {
    expect(getTemplate(mk('   '))).toBe(DEFAULT_TEMPLATE);
    expect(getTemplate(mk(undefined))).toBe(DEFAULT_TEMPLATE);
  });
  it('값이 있으면 그대로', () => {
    expect(getTemplate(mk('{id}.{ext}'))).toBe('{id}.{ext}');
  });
});

describe('getGifConvert', () => {
  const mk = (v: unknown) => ({ get: (_k: string, d: unknown) => v ?? d }) as unknown as ScopedStorage;
  it('기본값 true, 잘못된 값도 true', () => {
    expect(getGifConvert(mk(undefined))).toBe(true);
    expect(getGifConvert(mk('x'))).toBe(true);
    expect(getGifConvert(mk(false))).toBe(false);
  });
});
