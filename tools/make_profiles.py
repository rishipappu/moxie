#!/usr/bin/env python3
"""Generate src/core/profiles.json from locally built pret decompilations.

Developer-only: end users never need this. It records *addresses* of data tables
(plus the places in the ROM that point at them, so repointed tables in binary
hacks can be followed) and map labels. No game data is copied.

usage: make_profiles.py CODE:REV:SYMSRC ... where SYMSRC is a decomp dir with a built .elf/.gba
"""
import glob, json, re, struct, subprocess, sys

TABLES = {
    'speciesInfo': ['gSpeciesInfo', 'gBaseStats'], 'speciesNames': ['gSpeciesNames'],
    'moveNames': ['gMoveNames'], 'moves': ['gBattleMoves'],
    'moveDescriptions': ['gMoveDescriptionPointers', 'gMoveDescriptions'],
    'items': ['gItems'], 'abilityNames': ['gAbilityNames'],
    'abilityDescriptions': ['gAbilityDescriptionPointers', 'gAbilityDescriptions'],
    'typeNames': ['gTypeNames'], 'learnsets': ['gLevelUpLearnsets'],
    'tmhmLearnsets': ['gTMHMLearnsets', 'sTMHMLearnsets'], 'tmhmMoves': ['sTMHMMoves', 'TMHMMoves', 'gTMHMMoves'],
    'tutorMoves': ['gTutorMoves', 'sTutorMoves'], 'tutorLearnsets': ['sTutorLearnsets'],
    'eggMoves': ['gEggMoves'], 'evolutions': ['gEvolutionTable'],
    'trainers': ['gTrainers'], 'trainerClassNames': ['gTrainerClassNames'],
    'mapGroups': ['gMapGroups'], 'wildHeaders': ['gWildMonHeaders'],
    'regionMap': ['gRegionMapEntries', 'sMapNames'], 'dexEntries': ['gPokedexEntries'],
    'natDex': ['sSpeciesToNationalPokedexNum', 'gSpeciesToNationalPokedexNum'],
    'frontPics': ['gMonFrontPicTable'], 'monPalettes': ['gMonPaletteTable'],
    'shinyPalettes': ['gMonShinyPaletteTable'], 'monIcons': ['gMonIconTable'], 'monIconPalettes': ['gMonIconPaletteTable'],
    'monIconPalIdx': ['gMonIconPaletteIndices'], 'itemIcons': ['gItemIconTable', 'sItemIconTable'],
    'trainerPics': ['gTrainerFrontPicTable'], 'trainerPalettes': ['gTrainerFrontPicPaletteTable'],
    'trades': ['sIngameTrades', 'sInGameTrades', 'gIngameTrades'],
    'pickup': ['sPickupItems'], 'rarePickup': ['sRarePickupItems'],
}

def label(name):
    s = name.replace('_Frlg', '')
    parts = s.split('_')
    def words(p):
        p = re.sub(r'(?<=[a-z])(?=[A-Z0-9])|(?<=[A-Z])(?=[A-Z][a-z])', ' ', p)
        return re.sub(r'(?<=[0-9])(?=[A-Z][a-z])', ' ', p)
    return ', '.join([words(parts[0])] + ([' '.join(words(p) for p in parts[1:])] if parts[1:] else []))

def main():
    profiles, maps = {}, {}
    for a in sys.argv[2:]:
        code, rev, family, d = a.split(':')
        elf = sorted(glob.glob(d + '/*.elf'), key=len)[-1]
        rom = open(sorted(glob.glob(d + '/poke*.gba'), key=len)[-1], 'rb').read()
        syms, order = {}, []
        for l in subprocess.check_output(['arm-none-eabi-nm', '-n', elf], text=True).splitlines():
            f = l.split()
            if len(f) == 3 and int(f[0], 16) >> 24 == 8:
                syms.setdefault(f[2], int(f[0], 16)); order.append(int(f[0], 16))
        words = struct.unpack('<%dI' % (len(rom) // 4), rom)
        where = {}
        wanted = {syms[s] for ss in TABLES.values() for s in ss if s in syms}
        for i, w in enumerate(words):
            if w in wanted: where.setdefault(w, []).append(i * 4)
        t = {}
        for key, names in TABLES.items():
            s = next((n for n in names if n in syms), None)
            if s: t[key] = [syms[s] - 0x8000000] + where.get(syms[s], [])[:8]
            else: print(code, rev, 'missing', key)
        profiles[f'{code}{rev}'] = {'family': family, 'tables': t}
        if family not in maps:
            g = json.load(open(d + '/data/maps/map_groups.json'))
            base = t['mapGroups'][0]; out = {}
            for gi, gn in enumerate(g['group_order']):
                gp = struct.unpack_from('<I', rom, base + gi * 4)[0] - 0x8000000
                for mi, mn in enumerate(g[gn]):
                    h = struct.unpack_from('<I', rom, gp + mi * 4)[0] - 0x8000000
                    layout, sec = struct.unpack_from('<HB', rom, h + 0x12)
                    out[f'{gi}.{mi}'] = [label(mn), sec, layout]
            maps[family] = out
    json.dump({'profiles': profiles, 'maps': maps}, open(sys.argv[1], 'w'), separators=(',', ':'))

main()
