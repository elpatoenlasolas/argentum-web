import pkg from '../packageBuffer';
import { describe, it, expect } from 'vitest';

describe('packageBuffer safety', () => {
  it('getPackageID returns 0 for empty buffer', () => {
    pkg.setData(Buffer.alloc(0));
    expect(pkg.getPackageID()).toBe(0);
  });

  it('getShort throws on truncated buffer', () => {
    // buffer with only 1 byte (not enough for short)
    pkg.setData(Buffer.from([0x01]));
    // getPackageID consumes one byte, so next getShort should throw
    const id = pkg.getPackageID();
    expect(id).toBe(1);
    expect(() => pkg.getShort()).toThrowError(RangeError);
  });

  it('getString throws on truncated length', () => {
    // buffer with only 1 byte for length (short needs 2)
    pkg.setData(Buffer.from([0x02]));
    expect(() => pkg.getString()).toThrowError(RangeError);
  });
});
