import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parsePlist, plistFromSignedBlob } from '../src/util/plist.js';

const fx = (p: string) => new URL(`./fixtures/${p}`, import.meta.url);

describe('plist', () => {
  it('reads XML plists with every value type', () => {
    const v = parsePlist(`<?xml version="1.0"?><!DOCTYPE plist><plist version="1.0"><dict>
      <key>s</key><string>a &amp; b &lt;c&gt;</string><key>n</key><integer>42</integer><key>r</key><real>1.5</real>
      <key>t</key><true/><key>f</key><false/><key>e</key><string/><key>arr</key><array><string>x</string><integer>1</integer></array>
      <key>d</key><dict><key>k</key><string>v</string></dict><key>date</key><date>2030-01-01T00:00:00Z</date>
      <key>data</key><data>aGVsbG8=</data></dict></plist>`) as Record<string, any>;
    expect(v.s).toBe('a & b <c>');
    expect(v.n).toBe(42);
    expect(v.r).toBe(1.5);
    expect(v.t).toBe(true);
    expect(v.f).toBe(false);
    expect(v.e).toBe('');
    expect(v.arr).toEqual(['x', 1]);
    expect(v.d).toEqual({ k: 'v' });
    expect((v.date as Date).getUTCFullYear()).toBe(2030);
    expect((v.data as Buffer).toString()).toBe('hello');
  });

  it('reads binary plists (how Info.plist ships in a built app)', () => {
    const v = parsePlist(readFileSync(fx('ipa-parts/Info.bplist'))) as Record<string, any>;
    expect(v.CFBundleIdentifier).toBe('com.example.demo');
    expect(v.UIDeviceFamily).toEqual([1]);
    expect(v.Ratio).toBe(1.5);
    expect(v.Emoji).toBe('Café ☕️');
  });

  it('finds the plist inside a signed provisioning profile', () => {
    const xml = readFileSync(fx('ipa-parts/embedded.xml'));
    const blob = Buffer.concat([Buffer.from([0x30, 0x80, 0x06, 0x09, 0xff, 0x00]), xml, Buffer.from([0x00, 0x00, 0xa0])]);
    const v = plistFromSignedBlob(blob) as Record<string, any>;
    expect(v.Entitlements['get-task-allow']).toBe(true);
  });
});
