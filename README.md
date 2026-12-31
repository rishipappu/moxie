# Moxie

**Try it: https://rishipappu.github.io/moxie/**

Reads a Pokémon GBA ROM on your own device and turns it into a Pokédex, region map, walkthrough, item and encounter index, gym and boss guide, and damage calculator. One Expo codebase runs on iOS, Android and the web.

No ROM ships with this code, and ROMs you add stay on your device. No game art is included either: every sprite you see is read from your ROM.

## Run it on your phone (Windows, Mac or Linux)

1. Install [Node.js](https://nodejs.org) 22 or newer and the Expo Go app on your phone.
2. In this folder, run `npm install`.
3. Run `npx expo login`, and sign in to the same Expo account in Expo Go. iPhones need this.
4. Run `npx expo start` and scan the QR code. Phone and computer must be on the same Wi-Fi. If they cannot see each other, use `npx expo start --tunnel`.

The project uses Expo SDK 57, the newest that Expo Go on the App Store could open in December 2026.

## Make a standalone app

`npx eas-cli build -p ios` builds in Expo's cloud, so you do not need a Mac. Installing on an iPhone this way needs a paid Apple Developer account. Change `com.example.moxie` in `app.json` to an id of your own first. Use `-p android` for Android, which needs no paid account.

## Web

- `npm run web` starts a local copy.
- `npm run build:web` writes `build/web` for any static host, and `build/Moxie.html`, a single file that works on its own. It also writes `build/Prototype.html`, the same app inside a drawn phone.
- The live site is a copy of `build/Moxie.html`, saved as `moxie/index.html` in [rishipappu.github.io](https://github.com/rishipappu/rishipappu.github.io), whose build publishes it.

## Checks

- `npm run types`
- `ROM_DIR=/folder/with/roms npm test` (expects `emerald.gba`, `firered.gba`, `imperium.gba`, `unbound.gba`; skips any that are missing)
- `npm run check:native` bundles the iOS and Android code.

## Where things are

- `src/core`: the ROM reader, in plain TypeScript with no screen code. `atlas.ts` stitches the region map, `badges.ts` finds badge names in what leaders say and badge pictures on the trainer card, `bosses.ts` groups teams and finds level caps, `forms.ts` names forms and pairs mega stones, `damage.ts` is the calculator, `thumb.ts` runs small pieces of a game's own code when a hack hides its tables.
- `src/guides`: the walkthroughs, and `order.ts` with the story order of areas. Unknown hacks get one built from their boss battles.
- `src/ui`: the screens. `wordmark.tsx` draws the name. `theme.ts` holds the Scrafty colors in a light and a dark version, and `covers.ts` the library covers. `files.ts` stores ROMs on phones and `files.web.ts` stores them in browsers.
- `tools`: scripts that made the data files, and the single-file web build.

## Good to know

- Level cap: the highest level on the leader's team. Emerald Imperium also stores caps for its other story battles, and those are used where they exist.
- A gym leader's type is worked out from the team when the game does not store it.
- The damage calculator covers common items and abilities, not all of them.

## Credits

Hanken Grotesk and, on type tags, Fira Sans (both SIL Open Font License). Button icons from Material Design Icons (Apache 2.0). Type and stat colors, and the Pokémon page layout follow [Pokémon Database](https://pokemondb.net). The library follows [Delta](https://faq.deltaemulator.com). Walkthrough order checked against [Unbound Wiki](https://unboundwiki.com) and [Bulbapedia](https://bulbapedia.bulbagarden.net). Pokémon names and images are © Nintendo, Creatures Inc. and GAME FREAK inc. Moxie is a free fan project, not affiliated with or endorsed by them.
