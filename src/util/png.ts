import { readFileSync } from 'node:fs';

export interface PngInfo {
  width: number;
  height: number;
  /** True if the image can be transparent (RGBA, grey+alpha, or a tRNS chunk). */
  alpha: boolean;
}

/** Reads a PNG header without decoding pixels. */
export function readPng(path: string): PngInfo | undefined {
  let buf: Buffer;
  try {
    buf = readFileSync(path);
  } catch {
    return undefined;
  }
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return undefined;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  let alpha = colorType === 4 || colorType === 6;
  let pos = 8;
  while (!alpha && pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    if (type === 'tRNS') alpha = true;
    if (type === 'IDAT' || type === 'IEND') break;
    pos += 12 + len;
  }
  return { width, height, alpha };
}
