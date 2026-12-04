// Builds web/src/generated/emoji.json (the full emoji list, compact) from
// the unicode-emoji-json package. Run after upgrading that package:
//   node scripts/gen-emoji.mjs
import { readFileSync, writeFileSync } from 'node:fs';

// Emoji newer than this may show as blank boxes on older phones.
const MAX_EMOJI_VERSION = 15.0;

const groups = JSON.parse(readFileSync('node_modules/unicode-emoji-json/data-by-group.json', 'utf8'));
const out = groups.map((g) => ({
  label: g.name,
  items: g.emojis
    .filter((e) => Number(e.emoji_version) <= MAX_EMOJI_VERSION)
    .map((e) => [e.emoji, e.name.replace(/^flag: /, '')]),
}));
writeFileSync('web/src/generated/emoji.json', JSON.stringify(out));
console.log(out.map((g) => `${g.label}: ${g.items.length}`).join(', '));
