---
status: superseded by ADR-0003
---

# Turns of several steps, ending at End Turn

A Turn used to be one atomic record: a move, then one Command (Wait, Act or Summon). It is now a list of steps: any number of moves drawn from one pool of Move Points, at most one Act, and for a Master at most one Summon, in any order. Then End Turn records the Facing the player chose. We made this change so Units can move in, hit and step back out, and so a Master can Summon and attack on the same turn, all without a command menu. The rules expose the steps on their own (`applyStep`, `endTurn`), and `applyTurn` plays a whole recorded Turn. Replays and Online Matches store whole Turns. Online, the steps a player has committed (everything up to their last Act or Summon) are also sent as they happen.

## Consequences

- The Replay format moved to version 4 and the online protocol to version 3. Replays recorded under one-move-one-Command can no longer be watched (they also predate 20-HP Masters and Upkeep being off), and this is deliberate; nothing converts them.
- Moves can be undone until the next Act or Summon, because the map holds no hidden information: an undone move reveals nothing. An Act or a Summon reveals its result, so it commits everything before it. An online Timeout ends the Turn where it stands.
- Movement split across steps keeps the old Turn Delay: all moving in a Turn counts as one Move. A Unit may enter enemy ZOC only once per Turn (the move stops there), so it can attack and retreat but cannot slide along a ZOC line.
