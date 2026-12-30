import { zipSync } from 'fflate';
import { describe, it } from 'node:test';
import { expect } from 'expect';
import { calcStats, damage, natureEffect, parseRom, RomError, type Side } from '../src/core';
import { lz77 } from '../src/core/gfx';
import { Rom } from '../src/core/rom';
import { defaultMoves } from '../src/core/stats';
import { decodeText, encodeText } from '../src/core/text';
import { Thumb } from '../src/core/thumb';
import { matcher, monLabel } from '../src/ui/dex';
import { heading, tidy, unpack } from '../src/ui/library';

describe('small pieces', () => {
  it('round-trips game text', () => expect(decodeText(new Uint8Array([...encodeText('Route 101'), 0xff]), 0)).toBe('Route 101'));
  it('unpacks LZ77, including overlapping copies', () => {
    // 1 literal "A", then a copy of 7 bytes from 1 back.
    const rom = new Rom(new Uint8Array([0x10, 8, 0, 0, 0x40, 0x41, 0x40, 0x00]));
    expect([...lz77(rom, 0)!]).toEqual(Array(8).fill(0x41));
  });
  it('calculates stats like the games do', () => {
    // Published worked example: level 78 Adamant Garchomp.
    expect(calcStats([108, 130, 95, 80, 85, 102], [24, 12, 30, 16, 23, 5], [74, 190, 91, 48, 84, 23], 78, 3)).toEqual([289, 278, 193, 135, 171, 171]);
    expect(natureEffect(3)).toEqual({ up: 1, down: 3 });
    expect(natureEffect(0)).toBeNull();
  });
  it('gives fresh Pokémon their last four moves', () => expect(defaultMoves([1, 2, 3, 4, 5, 6].map((n) => ({ level: n, move: n })), 5)).toEqual([2, 3, 4, 5]));
  it('ignores accents and word order when searching', () => { const m = matcher('mr flabebe'); expect(m('Flabébé Mr.')).toBe(true); expect(m('Flabébé')).toBe(false); });
});

describe('library names', () => {
  it('tidies file names', () => {
    expect(tidy('Pokémon Unbound (v2.1.1.1).gba', 'Pokémon FireRed hack')).toBe('Pokémon Unbound v2.1.1.1');
    expect(tidy('Pokemon Emerald Imperium (World) (v1.3.1).gba', 'Pokémon Emerald hack')).toBe('Pokémon Emerald Imperium v1.3.1');
    expect(tidy('emerald.gba', 'Pokémon Emerald')).toBe('Pokémon Emerald');
  });
  it('splits the page title from the version', () => {
    expect(heading({ name: 'Pokémon Unbound v2.1.1.1', game: 'Pokémon FireRed hack', theme: 'unbound' })).toEqual({ title: 'Pokemon: Unbound', version: 'Version 2.1.1.1' });
    expect(heading({ name: 'Pokémon Emerald Imperium v1.3.1', game: 'Pokémon Emerald hack', theme: 'imperium' })).toEqual({ title: 'Pokemon Emerald Imperium', version: 'Version 1.3.1' });
    expect(heading({ name: 'Pokémon Emerald', game: 'Pokémon Emerald', theme: 'emerald', version: '1.0' })).toEqual({ title: 'Pokemon Emerald', version: 'Version 1.0' });
    expect(heading({ name: 'Pokémon Glazed', game: 'Pokémon Emerald hack', theme: 'emerald', version: '' })).toEqual({ title: 'Pokemon Glazed', version: '' });
  });
});

describe('damage', () => {
  const side = (o: Partial<Side>): Side => ({ level: 50, types: ['Normal'], stats: [150, 100, 100, 100, 100, 100], ability: '', item: '', boosts: [0, 0, 0, 0, 0, 0], burned: false, hp: 1, canEvolve: false, ...o });
  const field = { weather: '' as const, crit: false, screen: false, doubles: false, modern: true };
  const hit = (a: Partial<Side>, d: Partial<Side>, f = {}, m = {}) => damage(side(a), side(d), { name: 'Test', type: 'Normal', category: 'Physical', power: 40, ...m }, { ...field, ...f });
  it('follows the formula', () => { // base (22*40*100/100)/50 + 2 = 19; same-type 28 at the top, 85% of 19 = 16 then 24 at the bottom
    const r = hit({}, {}).rolls; expect([r[0], r[r.length - 1]]).toEqual([24, 28]);
  });
  it('knows immunity, weakness, burn and Choice Band', () => {
    const top = (r: number[]) => r[r.length - 1], plain = top(hit({}, {}).rolls);
    expect(hit({}, { types: ['Ghost'] }).hits).toBeNull();
    expect(hit({}, { types: ['Fire', 'Flying'] }, {}, { type: 'Rock' }).effect).toBe(4);
    expect(top(hit({ burned: true }, {}).rolls)).toBeLessThan(plain * 0.6);
    expect(top(hit({ item: 'Choice Band' }, {}).rolls)).toBeGreaterThan(plain * 1.35);
    expect(hit({}, { ability: 'Levitate' }, {}, { type: 'Ground' }).hits).toBeNull();
  });
});

describe('Thumb interpreter', () => {
  const run = (code: number[], args: number[] = []) => { const b = new Uint8Array(0x400); code.forEach((h, i) => { b[i * 2] = h & 255; b[i * 2 + 1] = h >> 8; }); const c = new Thumb(new Rom(b), new Map()); return { ok: c.call(0x08000000, 200, args), r0: c.r0 }; };
  it('adds and returns', () => expect(run([0x1840, 0x4770], [2, 3])).toEqual({ ok: true, r0: 5 })); // adds r0,r0,r1; bx lr
  it('follows branches', () => expect(run([0x2805, 0xd001, 0x2001, 0x4770, 0x2009, 0x4770], [5])).toEqual({ ok: true, r0: 9 })); // cmp r0,#5; beq +2
  it('stops runaway loops', () => expect(run([0xe7fe]).ok).toBe(false)); // b .
});

describe('bad files', () => {
  const message = (f: () => unknown) => { try { f(); } catch (e) { expect(e).toBeInstanceOf(RomError); return (e as Error).message; } return 'no error'; };
  const header = (code: string, size = 0x1000) => { const b = new Uint8Array(size); b[0xb2] = 0x96; [...code].forEach((c, i) => { b[0xac + i] = c.charCodeAt(0); }); return b; };
  it('explains each problem', () => {
    expect(message(() => parseRom(new Uint8Array(10)))).toMatch(/too small/);
    expect(message(() => parseRom(new Uint8Array(0x1000)))).toMatch(/not look like a GBA ROM/);
    expect(message(() => parseRom(header('AGBE')))).toMatch(/not a Pokémon game/);
    expect(message(() => parseRom(header('BPEJ')))).toMatch(/non-English/);
    expect(message(() => parseRom(header('BPEE')))).toMatch(/incomplete/);
    expect(message(() => unpack(zipSync({ 'readme.txt': new Uint8Array(3) })))).toMatch(/no .gba file/);
  });
  it('finds a ROM inside a zip', () => expect(unpack(zipSync({ 'a/Game.GBA': header('BPEE') })).length).toBe(0x1000));
});

describe('names', () => it('puts the form in the name', () => {
  const n = (name: string, form: string) => monLabel({ name, form });
  expect([n('Sharpedo', ''), n('Sharpedo', 'Mega'), n('Charizard', 'Mega X'), n('Wooper', 'Paldean'), n('Unown', 'B'), n('Castform', 'Normal'), n('Pikachu', 'Electric / Water form')]).toEqual(['Sharpedo', 'Mega Sharpedo', 'Mega Charizard X', 'Paldean Wooper', 'Unown B', 'Castform', 'Pikachu (Electric / Water)']);
}));
