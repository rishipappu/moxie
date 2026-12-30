#!/usr/bin/env python3
"""Dev tool: builds src/core/forms.json, {engine: {speciesId: CONSTANT}}, for species that have several forms.
Usage: make_forms.py <pokeemerald-expansion>/include/constants/species.h <DPE>/include/species.h"""
import json, re, sys
out = {}
for engine, path in (('expansion', sys.argv[1]), ('cfru', sys.argv[2])):
    ids, alias = {}, {}
    for k, v in re.findall(r'#define SPECIES_(\w+)\s+(\w+)', open(path).read()):
        if re.fullmatch(r'0x[0-9A-Fa-f]+|\d+', v): ids.setdefault(int(v, 0), k)
        elif v.startswith('SPECIES_'): alias[k] = v[8:]
    names = set(ids.values()) | set(alias)
    out[engine] = {i: k for i, k in ids.items() if i < 5000 and any(k[:p] in names for p in range(2, len(k)) if k[p] == '_')}
json.dump(out, open('src/core/forms.json', 'w'), separators=(',', ':'))
print({k: len(v) for k, v in out.items()})
