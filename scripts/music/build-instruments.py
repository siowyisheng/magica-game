"""Build src/audio/instruments/ from the FluidR3 GM wavetables of WebAudioFont.

The wavetables are JavaScript files holding an object literal; they are read as text
(never run): each zone's numbers and its base64 MP3 are picked out with patterns.

    python3 scripts/music/build-instruments.py
"""
import base64
import json
import os
import re
import urllib.request

SOURCE = 'https://raw.githubusercontent.com/surikov/webaudiofontdata/master/sound/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'audio', 'instruments')

# id: (General MIDI program, wavetable number)
MELODIC = {
    'celesta': (8, '0080'), 'cello': (42, '0420'), 'contrabass': (43, '0430'), 'pizzicato': (45, '0450'),
    'harp': (46, '0460'), 'timpani': (47, '0470'), 'strings': (48, '0480'), 'choir': (52, '0520'),
    'trombone': (57, '0570'), 'horn': (60, '0600'), 'brass': (61, '0610'), 'oboe': (68, '0680'),
    'clarinet': (71, '0710'), 'flute': (73, '0730'), 'sitar': (104, '1040'), 'taiko': (116, '1160'),
}
# General MIDI kit keys: kick, snare, low floor tom, closed hat, low tom, crash, tambourine, crash 2, low conga
DRUMS = [36, 38, 41, 42, 45, 49, 54, 57, 64]

FIELDS = ['originalPitch', 'keyRangeLow', 'keyRangeHigh', 'loopStart', 'loopEnd', 'coarseTune', 'fineTune', 'sampleRate']


def zones_of(name):
    src = urllib.request.urlopen(SOURCE + name + '_FluidR3_GM_sf2_file.js').read().decode('ascii')
    zones = []
    for block in re.findall(r'\{([^{}]*)\}', src):
        z = {}
        for f in FIELDS:
            m = re.search(r'\b%s:(-?[0-9.]+)' % f, block)
            if m:
                z[f] = float(m.group(1))
        m = re.search(r"\bfile:'([A-Za-z0-9+/=]*)'", block)
        if m and 'keyRangeLow' in z:
            z['file'] = m.group(1)
            zones.append(z)
    return zones


def emit(manifest, name, program, zones):
    blob = bytearray()
    out = []
    seen = set()
    for z in zones:
        key = (z['keyRangeLow'], z['keyRangeHigh'])
        if key in seen:  # stereo pairs: keep one side
            continue
        seen.add(key)
        data = base64.b64decode(z['file'])
        out.append({
            'lo': int(z['keyRangeLow']), 'hi': int(z['keyRangeHigh']),
            'pitch': z['originalPitch'] - 100 * z.get('coarseTune', 0) - z.get('fineTune', 0),
            'loopStart': int(z.get('loopStart', 0)), 'loopEnd': int(z.get('loopEnd', 0)),
            'rate': int(z['sampleRate']), 'at': len(blob), 'len': len(data),
        })
        blob += data
    with open(os.path.join(OUT, name + '.bin'), 'wb') as fh:
        fh.write(blob)
    manifest[name] = {'program': program, 'zones': out}
    print(name, len(out), 'zones', len(blob) // 1024, 'KB')


def main():
    manifest = {}
    for name, (program, number) in MELODIC.items():
        emit(manifest, name, program, zones_of(number))
    kit = []
    for key in DRUMS:
        kit += zones_of('128%d_0' % key)
    emit(manifest, 'drums', -1, kit)
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'))


if __name__ == '__main__':
    main()
