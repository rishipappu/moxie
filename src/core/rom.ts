/** Bounds-safe little-endian view over a GBA ROM. All offsets are file offsets. */
export class Rom {
  readonly view: DataView;
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  get size() { return this.bytes.length; }
  u8(o: number) { return o >= 0 && o < this.size ? this.bytes[o] : 0; }
  s8(o: number) { return (this.u8(o) << 24) >> 24; }
  u16(o: number) { return o >= 0 && o + 2 <= this.size ? this.view.getUint16(o, true) : 0; }
  s16(o: number) { return (this.u16(o) << 16) >> 16; }
  u32(o: number) { return o >= 0 && o + 4 <= this.size ? this.view.getUint32(o, true) : 0; }
  /** Follow a pointer stored at `o`; -1 when it does not point into the ROM. */
  ptr(o: number) { return this.toOffset(this.u32(o)); }
  toOffset(address: number) {
    const v = address - 0x08000000;
    return v >= 0 && v < this.size && v < 0x02000000 ? v : -1;
  }
  isPtr(o: number) { return this.ptr(o) >= 0; }
  ascii(o: number, n: number) { return String.fromCharCode(...this.bytes.subarray(o, o + n)); }
}
