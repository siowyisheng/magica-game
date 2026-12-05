// Write every Track's MIDI file (src/audio/music/<id>.mid) from its score.
//   npx tsx scripts/music/export-midi.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SONGS } from '../../src/audio/score/tracks';
import { compileSong, writeMidi } from '../../src/audio/score/song';

for (const s of SONGS) {
  const c = compileSong(s);
  const file = fileURLToPath(new URL(`../../src/audio/music/${s.id}.mid`, import.meta.url));
  writeFileSync(file, writeMidi(c, s.name));
  const sec = (c.endTick - c.loopTick) / 480 * 60 / s.bpm;
  console.log(`${s.id.padEnd(12)} ${Math.round(sec)}s loop, ${c.parts.length} parts, ${c.parts.reduce((a, p) => a + p.notes.length, 0)} notes`);
}
