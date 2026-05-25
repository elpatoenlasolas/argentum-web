import ByteBuffer from 'bytebuffer';
import { clientPacketID, serverPacketID } from '@ao/protocol';

// Client-side ByteBuffer wrapper — mirrors cliente/engine/connection/package.js
// Packet IDs imported from @ao/protocol (single source of truth).
export class Package {
  readonly clientPacketID: typeof clientPacketID;
  readonly serverPacketID: typeof serverPacketID;

  private bufferRcv: ByteBuffer;
  private bufferSnd: ByteBuffer;

  constructor() {
    this.clientPacketID = clientPacketID;
    this.serverPacketID = serverPacketID;

    this.bufferRcv = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);
    this.bufferSnd = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);
  }

  setData = (data: ArrayBuffer): void => {
    this.bufferRcv = ByteBuffer.wrap(data, 'utf8', true) as ByteBuffer;
  };

  getPackageID = (): number => {
    return this.getByte();
  };

  setPackageID = (packageID: number): void => {
    this.bufferSnd = new ByteBuffer(ByteBuffer.DEFAULT_CAPACITY, true);
    this.writeByte(packageID);
  };

  writeByte = (numByte?: number, signed?: boolean): void => {
    const n = parseInt(String(numByte ?? 0));
    if (signed) {
      this.bufferSnd.writeInt8(n);
    } else {
      this.bufferSnd.writeUint8(n);
    }
  };

  writeShort = (numShort?: number, signed?: boolean): void => {
    const n = parseInt(String(numShort ?? 0));
    if (signed) {
      this.bufferSnd.writeInt16(n);
    } else {
      this.bufferSnd.writeUint16(n);
    }
  };

  writeInt = (numInt?: number, signed?: boolean): void => {
    const n = parseInt(String(numInt ?? 0));
    if (signed) {
      this.bufferSnd.writeInt32(n);
    } else {
      this.bufferSnd.writeUint32(n);
    }
  };

  writeFloat = (numFloat?: number): void => {
    this.bufferSnd.writeFloat(parseInt(String(numFloat ?? 0)));
  };

  writeDouble = (numDouble?: number): void => {
    this.bufferSnd.writeDouble(parseInt(String(numDouble ?? 0)));
  };

  writeString = (dataString?: string): void => {
    const s = dataString ?? '';
    this.writeShort(ByteBuffer.calculateUTF8Chars(s));
    this.bufferSnd.writeString(s);
  };

  getByte = (signed?: boolean): number => {
    return signed ? this.bufferRcv.readInt8() : this.bufferRcv.readUint8();
  };

  getShort = (signed?: boolean): number => {
    return signed ? this.bufferRcv.readInt16() : this.bufferRcv.readUint16();
  };

  getInt = (signed?: boolean): number => {
    return signed ? this.bufferRcv.readInt32() : this.bufferRcv.readUint32();
  };

  getFloat = (): number => {
    return this.bufferRcv.readFloat();
  };

  getDouble = (): number => {
    return this.bufferRcv.readDouble();
  };

  getString = (): string => {
    const lengthStr = this.getShort();
    return this.bufferRcv.readString(lengthStr, ByteBuffer.METRICS_CHARS);
  };

  dataSend = (): ArrayBuffer => {
    this.bufferSnd.flip();
    return this.bufferSnd.toArrayBuffer();
  };
}

export default Package;
