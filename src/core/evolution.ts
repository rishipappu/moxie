export interface EvoNames { item(i: number): string; move(i: number): string; species(i: number): string; type(i: number): string; section(i: number): string }

const VANILLA: Record<number, (p: number, n: EvoNames) => string> = {
  1: () => 'High friendship', 2: () => 'High friendship, daytime', 3: () => 'High friendship, night',
  4: (p) => `Level ${p}`, 5: () => 'Trade', 6: (p, n) => `Trade holding ${n.item(p)}`, 7: (p, n) => `Use ${n.item(p)}`,
  8: (p) => `Level ${p}, Attack higher than Defense`, 9: (p) => `Level ${p}, Attack equal to Defense`, 10: (p) => `Level ${p}, Attack lower than Defense`,
  11: (p) => `Level ${p}, depends on personality`, 12: (p) => `Level ${p}, depends on personality`, 13: (p) => `Level ${p}`,
  14: (p) => `Level ${p} with a free party slot and a Poké Ball`, 15: (p) => `Level up with Beauty at least ${p}`,
};
const EXPANSION: typeof VANILLA = {
  16: (p) => `Level ${p}, female`, 17: (p) => `Level ${p}, male`, 18: (p) => `Level ${p}, night`, 19: (p) => `Level ${p}, daytime`, 20: (p) => `Level ${p}, dusk`,
  21: (p, n) => `Level up holding ${n.item(p)}, daytime`, 22: (p, n) => `Level up holding ${n.item(p)}, night`, 23: (p, n) => `Level up knowing ${n.move(p)}`,
  24: (p, n) => `High friendship knowing a ${n.type(p)} move`, 25: (p, n) => `Level up in ${n.section(p)}`, 26: (p, n) => `Use ${n.item(p)}, male`, 27: (p, n) => `Use ${n.item(p)}, female`,
  28: (p) => `Level ${p} in the rain`, 29: (p, n) => `Level up with ${n.species(p)} in the party`, 30: (p) => `Level ${p} with a Dark-type in the party`, 31: (p, n) => `Trade for ${n.species(p)}`,
  32: () => 'Level up in a specific place', 33: (p) => `Level ${p}, Amped nature`, 34: (p) => `Level ${p}, Low Key nature`, 35: (p) => `${p} critical hits in one battle`,
  36: (p) => `Lose ${p} HP, then visit a specific place`, 37: () => 'Scroll of Darkness', 38: () => 'Scroll of Waters', 39: (p, n) => `Use ${n.item(p)}, night`, 40: (p, n) => `Use ${n.item(p)}, daytime`,
  41: (p, n) => `Level up holding ${n.item(p)}`, 42: (p) => `Level ${p} in fog`, 43: (p, n) => `Level up knowing ${n.move(p)}`, 44: (p, n) => `Level up knowing ${n.move(p)}`,
  45: (p) => `Level ${p} in battle`, 46: (p) => `Level ${p} in battle`, 47: (p, n) => `Use ${n.move(p)} 20 times`, 48: (p) => `Take ${p} recoil damage, male`, 49: (p) => `Take ${p} recoil damage, female`,
  50: (p, n) => `Collect 999 ${n.item(p)}`, 51: (p, n) => `Defeat three of its kind holding ${n.item(p)}`, 52: (p) => `Walk ${p} steps`,
};
const CFRU: typeof VANILLA = {
  16: (p) => `Level ${p} in rain or fog`, 17: (p, n) => `High friendship knowing a ${n.type(p)} move`, 18: (p) => `Level ${p} with a certain type in the party`, 19: () => 'Level up in a specific place',
  20: (p) => `Level ${p}, male`, 21: (p) => `Level ${p}, female`, 22: (p) => `Level ${p}, night`, 23: (p) => `Level ${p}, daytime`, 24: (p, n) => `Level up holding ${n.item(p)}, night`, 25: (p, n) => `Level up holding ${n.item(p)}, daytime`,
  26: (p, n) => `Level up knowing ${n.move(p)}`, 27: (p, n) => `Level up with ${n.species(p)} in the party`, 28: (p) => `Level ${p} at a specific time`, 29: () => 'Special event', 30: () => '3 critical hits in one battle',
  31: (p) => `Level ${p}, depends on nature`, 32: (p) => `Level ${p}, depends on nature`, 33: () => 'Take heavy damage, then visit a specific place', 34: (p, n) => `Use ${n.item(p)} in a specific place`,
  35: (p) => `Level ${p} under a special condition`, 36: (p, n) => `Use ${n.item(p)} under a special condition`, 37: () => 'Special condition', 38: () => 'Special condition', 39: (p, n) => `Use ${n.item(p)}`,
  0xfd: () => 'Gigantamax', 0xfe: (p, n) => (p ? `Mega Evolve with ${n.item(p)}` : 'Mega Evolve'),
};
export function evolutionText(engine: 'vanilla' | 'expansion' | 'cfru', method: number, param: number, n: EvoNames): string {
  const f = VANILLA[method] ?? (engine === 'expansion' ? EXPANSION : engine === 'cfru' ? CFRU : {})[method];
  return f ? f(param, n) : `Special condition (method ${method})`;
}
