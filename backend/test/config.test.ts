import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('update check config', () => {
  it('defaults to on without a token', () => {
    const c = loadConfig({});
    expect(c.updateCheck).toBe(true);
    expect(c.updateCheckToken).toBeUndefined();
  });
  it('turns off with false or 0 and trims the token', () => {
    expect(loadConfig({ UPDATE_CHECK: 'false' }).updateCheck).toBe(false);
    expect(loadConfig({ UPDATE_CHECK: ' 0 ' }).updateCheck).toBe(false);
    expect(loadConfig({ UPDATE_CHECK: 'true' }).updateCheck).toBe(true);
    expect(loadConfig({ UPDATE_CHECK_TOKEN: '  tok  ' }).updateCheckToken).toBe('tok');
    expect(loadConfig({ UPDATE_CHECK_TOKEN: '   ' }).updateCheckToken).toBeUndefined();
  });
});
