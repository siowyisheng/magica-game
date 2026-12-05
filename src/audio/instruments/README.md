# Instrument samples

Sampled instruments for the music, taken from the **FluidR3 GM** SoundFont by Frank Wen
(MIT licence, see https://github.com/musescore/MuseScore/blob/master/share/sound/FluidR3Mono_License.md),
by way of the WebAudioFont wavetable export (https://github.com/surikov/webaudiofontdata).

Each `<id>.bin` holds an instrument's samples as MP3 files laid end to end; `manifest.json`
gives, per instrument, its General MIDI program and its zones: the key range, the sample's
pitch in cents, its loop points (in samples, 0 for one-shots), its sample rate, and where
its MP3 lies in the `.bin`. `drums` is a General MIDI kit (channel 10), one zone per key.

Rebuild with `python3 scripts/music/build-instruments.py` (it downloads the wavetables).
