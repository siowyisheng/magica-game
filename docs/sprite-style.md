# Sprite style

What the unit sprites aim for, and why. The procedural sprite renderer lives in
`src/render/spritegen/`.

## Masters: what makes classic tactics sprites read well

Compared side by side with hand-pixelled 90s tactics sprites, our Masters looked
toy-like. The gaps, in order of impact:

1. **Proportions.** The classic figures stand 4½–5 heads tall, with long legs and a
   defined torso. Ours were 2½-head chibis, mostly head. Now `heroic()` (in
   `model.ts`) stretches everything below the neck and shrinks the head, so a figure
   stands about five heads tall. The figure is shrunk to fit if a hat would leave the
   sprite.
2. **Small faces; the costume carries the character.** At this scale a face is a few
   pixels: a lash line and an iris. Expression comes from brows and pose, not big
   eyes. Big anime eyes with whites made our people look like dolls; `glint` and
   `snake` are the person-sized versions of the creature eyes.
3. **Costume detail and accent colour.** Classic sprites break each garment with
   trims, belts, collars and cuffs in an accent colour (gold on blue, for example).
   Ours were one Side Colour from neck to hem. `figure()` now adds a belt, a collar
   and cuffs (`trim`, gold by default).
4. **Form shading.** Four tones rather than three: the core shadow (`deep`) on the
   side turned fully away from the light gives limbs and folds volume. The steps stay
   gentle so the colours don't clash.
5. **Pose.** Contrapposto and a fighting stance: one foot forward with the knee
   bent, weapon arms out from the body, skirts swept back as if moving.
6. **Silhouette.** Capes, hats, weapons and hair break the outline, so each Master
   is recognisable as a shape before any colour is read.

## Familiars

Familiars are always creatures (beasts, monsters, elementals), never people. Each one:

- is posed mid-motion (a stride, a pounce, a rear, a strike), with its head turned a
  little toward the camera so the side view shows its face and depth;
- has a fierce read: narrowed or glowing eyes under a brow ridge, open jaws, horns,
  spikes, claws;
- carries one element-wild feature (flame tails, storm mane, crystal plates, an ice
  tusk).

Helpers live in `creature.ts`: curved tubes, horns, claws, jointed legs, a stride-posed
four-legged body (`quad`), feathered and leathery wings, and spike rows.

## Attacks

Every kind attacks in its own way (`src/render/attackStyles.ts`), always with the same
three beats: a windup, the blow landing at the same moment as before, and a
follow-through.

- **Lunge**: the melee motion. A pounce leaps in an arc, a charge backs off and dashes
  low, a strike rears up and snaps down, a slam rises and drops with a heavy squash, a
  swoop climbs and dives, a roll spins in, a puff swells and darts, a bite feints then
  snaps. Weapon fighters slash. Squash and stretch keep the feet on the ground, and the
  sprite leans toward its target.
- **Mark**: what appears on the target as the blow lands: claw streaks, fangs, a
  starburst, a snowflake, flames, petals, a holy cross. It snaps in, swells and fades
  while bits fly off (`marks.tsx`). Burst casters fling their mark around the wave.
- **Missile**: what a ranged kind shoots (`missiles.ts`): pixel-art pictures that form
  during the windup, then fly, turning, spinning or wobbling, with a glow and a trail.
