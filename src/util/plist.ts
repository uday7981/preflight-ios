/**
 * A small, dependency-free property list reader: XML plists (Info.plist, entitlements, .xcprivacy)
 * and binary plists ("bplist00", which is how Info.plist ships inside a built .app).
 */

export type PlistValue = string | number | boolean | Date | Buffer | PlistValue[] | { [k: string]: PlistValue };

export function parsePlist(data: Buffer | string): PlistValue {
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  if (buf.subarray(0, 8).toString('latin1') === 'bplist00') return parseBinary(buf);
  return parseXml(buf.toString('utf8'));
}

/** Parses, and returns undefined instead of throwing on a malformed file. */
export function tryParsePlist(data: Buffer | string): PlistValue | undefined {
  try {
    return parsePlist(data);
  } catch {
    return undefined;
  }
}

// ---------- XML ----------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });
}

interface Tok {
  kind: 'open' | 'close' | 'empty' | 'text';
  name: string;
  text?: string;
}

function* tokens(xml: string): Generator<Tok> {
  const body = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  const re = /<(\/?)([A-Za-z][\w:-]*)[^>]*?(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m[4] !== undefined) {
      yield { kind: 'text', name: '', text: m[4] };
    } else if (m[1]) {
      yield { kind: 'close', name: m[2] };
    } else {
      yield { kind: m[3] ? 'empty' : 'open', name: m[2] };
    }
  }
}

function parseXml(xml: string): PlistValue {
  const it = tokens(xml);
  let cur = it.next();
  const next = () => (cur = it.next());
  const skipWs = () => {
    while (!cur.done && cur.value.kind === 'text' && !cur.value.text!.trim()) next();
  };

  const readText = (name: string): string => {
    let out = '';
    next();
    while (!cur.done && !(cur.value.kind === 'close' && cur.value.name === name)) {
      if (cur.value.kind === 'text') out += cur.value.text;
      next();
    }
    next();
    return decode(out);
  };

  const value = (): PlistValue => {
    skipWs();
    if (cur.done) throw new Error('plist: unexpected end');
    const t = cur.value;
    if (t.kind === 'empty') {
      next();
      switch (t.name) {
        case 'true':
          return true;
        case 'false':
          return false;
        case 'string':
          return '';
        case 'array':
          return [];
        case 'dict':
          return {};
        case 'data':
          return Buffer.alloc(0);
        default:
          throw new Error(`plist: unexpected <${t.name}/>`);
      }
    }
    if (t.kind !== 'open') throw new Error(`plist: unexpected ${t.kind}`);
    switch (t.name) {
      case 'plist': {
        next();
        const v = value();
        skipWs();
        return v;
      }
      case 'dict': {
        next();
        const obj: Record<string, PlistValue> = {};
        for (;;) {
          skipWs();
          if (cur.done) throw new Error('plist: unclosed dict');
          if (cur.value.kind === 'close' && cur.value.name === 'dict') {
            next();
            return obj;
          }
          if (cur.value.kind !== 'open' || cur.value.name !== 'key') throw new Error('plist: expected <key>');
          const k = readText('key');
          obj[k] = value();
        }
      }
      case 'array': {
        next();
        const arr: PlistValue[] = [];
        for (;;) {
          skipWs();
          if (cur.done) throw new Error('plist: unclosed array');
          if (cur.value.kind === 'close' && cur.value.name === 'array') {
            next();
            return arr;
          }
          arr.push(value());
        }
      }
      case 'string':
        return readText('string');
      case 'integer':
        return Number(readText('integer').trim());
      case 'real':
        return Number(readText('real').trim());
      case 'date':
        return new Date(readText('date').trim());
      case 'data':
        return Buffer.from(readText('data').replace(/\s+/g, ''), 'base64');
      default:
        throw new Error(`plist: unknown <${t.name}>`);
    }
  };

  return value();
}

// ---------- binary ----------

function parseBinary(buf: Buffer): PlistValue {
  const trailer = buf.subarray(buf.length - 32);
  const offsetSize = trailer.readUInt8(6);
  const refSize = trailer.readUInt8(7);
  const numObjects = Number(trailer.readBigUInt64BE(8));
  const topObject = Number(trailer.readBigUInt64BE(16));
  const tableOffset = Number(trailer.readBigUInt64BE(24));

  const readUInt = (pos: number, size: number): number => {
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 256 + buf[pos + i];
    return v;
  };
  const offsets: number[] = [];
  for (let i = 0; i < numObjects; i++) offsets.push(readUInt(tableOffset + i * offsetSize, offsetSize));

  const seen = new Set<number>();
  const read = (ref: number): PlistValue => {
    if (seen.has(ref)) throw new Error('bplist: cycle');
    seen.add(ref);
    try {
      return readObject(offsets[ref]);
    } finally {
      seen.delete(ref);
    }
  };

  const lengthAt = (pos: number, info: number): [number, number] => {
    if (info !== 0xf) return [info, pos + 1];
    const marker = buf[pos + 1];
    const size = 1 << (marker & 0xf);
    return [readUInt(pos + 2, size), pos + 2 + size];
  };

  const readObject = (pos: number): PlistValue => {
    const marker = buf[pos];
    const type = marker >> 4;
    const info = marker & 0xf;
    switch (type) {
      case 0x0:
        if (info === 0x8) return false;
        if (info === 0x9) return true;
        return '';
      case 0x1: {
        const size = 1 << info;
        if (size === 8) return Number(buf.readBigInt64BE(pos + 1));
        return readUInt(pos + 1, size);
      }
      case 0x2:
        return info === 2 ? buf.readFloatBE(pos + 1) : buf.readDoubleBE(pos + 1);
      case 0x3:
        return new Date((buf.readDoubleBE(pos + 1) + 978307200) * 1000);
      case 0x4: {
        const [len, start] = lengthAt(pos, info);
        return Buffer.from(buf.subarray(start, start + len));
      }
      case 0x5: {
        const [len, start] = lengthAt(pos, info);
        return buf.subarray(start, start + len).toString('latin1');
      }
      case 0x6: {
        const [len, start] = lengthAt(pos, info);
        const chars = Buffer.from(buf.subarray(start, start + len * 2));
        chars.swap16();
        return chars.toString('utf16le');
      }
      case 0x8:
        return readUInt(pos + 1, info + 1);
      case 0xa: {
        const [len, start] = lengthAt(pos, info);
        const arr: PlistValue[] = [];
        for (let i = 0; i < len; i++) arr.push(read(readUInt(start + i * refSize, refSize)));
        return arr;
      }
      case 0xd: {
        const [len, start] = lengthAt(pos, info);
        const obj: Record<string, PlistValue> = {};
        for (let i = 0; i < len; i++) {
          const k = read(readUInt(start + i * refSize, refSize));
          obj[String(k)] = read(readUInt(start + (len + i) * refSize, refSize));
        }
        return obj;
      }
      default:
        throw new Error(`bplist: unsupported object 0x${marker.toString(16)}`);
    }
  };

  return read(topObject);
}

/** Pulls the embedded XML plist out of a signed blob (embedded.mobileprovision is CMS-wrapped XML). */
export function plistFromSignedBlob(blob: Buffer): PlistValue | undefined {
  const s = blob.toString('latin1');
  const a = s.indexOf('<?xml');
  const b = s.indexOf('</plist>');
  if (a < 0 || b < 0) return undefined;
  return tryParsePlist(Buffer.from(s.slice(a, b + 8), 'latin1'));
}

export function asDict(v: PlistValue | undefined): Record<string, PlistValue> {
  return v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !Buffer.isBuffer(v)
    ? (v as Record<string, PlistValue>)
    : {};
}
