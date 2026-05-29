/**
 * packageBuffer.ts — Wrapper de ByteBuffer para el protocolo binario
 * Migrado desde package.js — importa IDs de @ao/protocol (fuente única)
 */
import ByteBuffer from 'bytebuffer';
import { clientPacketID, serverPacketID } from '@ao/protocol';

class PackageBuffer {
  readonly clientPacketID = clientPacketID;
  readonly serverPacketID = serverPacketID;

  private bufferRcv: ByteBuffer = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);
  private bufferSnd: ByteBuffer = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);

  // Helper to assert there are at least `bytes` available to read
  private ensureAvailable(bytes: number) {
    if (!this.bufferRcv) throw new RangeError('No buffer');
    // ByteBuffer.remaining() returns remaining bytes available to read
    const rem = (this.bufferRcv as any).remaining ? (this.bufferRcv as any).remaining() : ((this.bufferRcv as any).limit - (this.bufferRcv as any).offset);
    if (rem < bytes) throw new RangeError('Buffer underrun');
  }

  setData(data: Buffer): void {
    this.bufferRcv = ByteBuffer.wrap(data, 'utf8', true);
  }

  getPackageID(): number {
    try {
      if (!this.bufferRcv) return 0;
      const rem = (this.bufferRcv as any).remaining ? (this.bufferRcv as any).remaining() : ((this.bufferRcv as any).limit - (this.bufferRcv as any).offset);
      if (rem < 1) return 0;
      return this.getByte();
    } catch (err) {
      return 0;
    }
  }

  setPackageID(packageID: number): void {
    this.bufferSnd = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);
    this.writeByte(packageID);
  }

  writeByte(num: number | boolean, signed = false): void {
    let n = num === true ? 1 : num === false ? 0 : (num || 0);
    if (signed) this.bufferSnd.writeInt8(Math.trunc(n));
    else        this.bufferSnd.writeUint8(Math.trunc(n));
  }

  writeShort(num: number, signed = false): void {
    const n = num || 0;
    if (signed) this.bufferSnd.writeInt16(Math.trunc(n));
    else        this.bufferSnd.writeUint16(Math.trunc(n));
  }

  writeInt(num: number, signed = false): void {
    const n = num || 0;
    if (signed) this.bufferSnd.writeInt32(Math.trunc(n));
    else        this.bufferSnd.writeUint32(Math.trunc(n));
  }

  writeFloat(num: number): void {
    this.bufferSnd.writeFloat(Math.trunc(num || 0));
  }

  writeDouble(num: number | string): void {
    this.bufferSnd.writeDouble(parseInt(String(num || 0), 10));
  }

  writeString(str: string): void {
    const s = str || '';
    this.writeShort(ByteBuffer.calculateUTF8Chars(s));
    this.bufferSnd.writeString(s);
  }

  getByte(signed = false): number {
    this.ensureAvailable(1);
    return signed ? this.bufferRcv.readInt8() : this.bufferRcv.readUint8();
  }

  getShort(signed = false): number {
    this.ensureAvailable(2);
    return signed ? this.bufferRcv.readInt16() : this.bufferRcv.readUint16();
  }

  getInt(signed = false): number {
    this.ensureAvailable(4);
    return signed ? this.bufferRcv.readInt32() : this.bufferRcv.readUint32();
  }

  getFloat(): number {
    this.ensureAvailable(4);
    return this.bufferRcv.readFloat();
  }

  getDouble(): number {
    this.ensureAvailable(8);
    return this.bufferRcv.readDouble();
  }

  getString(): string {
    // Ensure at least two bytes to read the length
    this.ensureAvailable(2);
    const length = this.getShort();
    try {
      return this.bufferRcv.readString(length, ByteBuffer.METRICS_CHARS);
    } catch (err) {
      throw new RangeError('Buffer underrun');
    }
  }

  dataSend(): Buffer {
    this.bufferSnd.flip();
    return this.bufferSnd.toBuffer() as Buffer;
  }
}

// Singleton — mismo patrón que el original
const pkg = new PackageBuffer();
export default pkg;
module.exports = pkg;
