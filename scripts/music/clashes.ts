// List sustained semitone clashes between parts (both notes held together for at least
// a beat), which usually mean a wrong note against the harmony.
//   npx tsx scripts/music/clashes.ts [id]
import { SONGS } from '../../src/audio/score/tracks';
import { compileSong } from '../../src/audio/score/song';
import { midiToNote, PPQ } from '../../src/audio/score/notation';

const only = process.argv[2];
for (const s of SONGS) {
  if (only && s.id !== only) continue;
  const c = compileSong(s);
  const bar = s.beats * PPQ;
  const notes = c.parts.flatMap((p) => (p.instrument === 'drums' || p.instrument === 'taiko' ? [] : p.notes.map((n) => ({ ...n, part: p.name }))));
  const found: string[] = [];
  for (let i = 0; i < notes.length; i++)
    for (let j = i + 1; j < notes.length; j++) {
      const a = notes[i], b = notes[j];
      if (a.part === b.part) continue;
      const overlap = Math.min(a.tick + a.len, b.tick + b.len) - Math.max(a.tick, b.tick);
      if (overlap < PPQ) continue;
      const iv = Math.abs(a.midi - b.midi) % 12;
      if (iv === 1 || iv === 11 || (iv === 6 && overlap >= 2 * PPQ && false)) {
        found.push(`bar ${Math.floor(Math.max(a.tick, b.tick) / bar) + 1}: ${a.part} ${midiToNote(a.midi)} vs ${b.part} ${midiToNote(b.midi)} (${overlap / PPQ} beats)`);
      }
    }
  console.log(`${s.id}: ${found.length} clashes`);
  for (const f of [...new Set(found)].slice(0, 40)) console.log('  ' + f);
}
