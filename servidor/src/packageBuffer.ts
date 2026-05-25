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

  setData(data: Buffer): void {
    this.bufferRcv = ByteBuffer.wrap(data, 'utf8', true);
  }

  getPackageID(): number {
    return this.getByte();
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
    return signed ? this.bufferRcv.readInt8() : this.bufferRcv.readUint8();
  }

  getShort(signed = false): number {
    return signed ? this.bufferRcv.readInt16() : this.bufferRcv.readUint16();
  }

  getInt(signed = false): number {
    return signed ? this.bufferRcv.readInt32() : this.bufferRcv.readUint32();
  }

  getFloat(): number {
    return this.bufferRcv.readFloat();
  }

  getDouble(): number {
    return this.bufferRcv.readDouble();
  }

  getString(): string {
    const length = this.getShort();
    return this.bufferRcv.readString(length, ByteBuffer.METRICS_CHARS);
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
