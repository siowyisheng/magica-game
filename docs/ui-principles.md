# UI principles

The checklist the game's screens are reviewed against. Sources at the end.

## Visual hierarchy
- **One main action per screen or dialog**, in END TURN's gold (`button.primary`). Everything else is a plain button; destructive ones (`button.danger`) turn red on hover.
- **Size first, then contrast, then colour** to rank elements: the most important thing is the largest or the brightest, never both competing. Reduce the contrast of what is secondary (muted text, passive panels) rather than adding weight to everything else.
- **Proximity groups, space separates**: related controls sit close (a label and its field, the match buttons in the menu); unrelated groups get a visible gap or a section heading (small caps, muted).
- **Alignment**: labels in a form share a column; numbers right-align; nothing sits a few pixels off a line it nearly follows.
- **Whitespace signals importance**: the game-over result, the Game ID and the PAUSED banner get room around them.

## Targets (Fitts's law)
- Every clickable target is **at least 24×24 CSS px** (WCAG 2.2 SC 2.5.8, AA), or has 24 px of clear space around it. Frequent or important controls aim for **44×44** (SC 2.5.5, AAA): END TURN, Summon tiles, the menu.
- Targets used together sit together (the replay transport row; Summon tiles next to the Info card that describes them).
- Close and collapse buttons are not 12 px glyphs: pad them out to 24 px.

## Contrast and colour
- Text: **4.5:1** against its background (SC 1.4.3), **3:1** for large text (≥ 24 px, or ≥ 18.7 px bold). Muted text is still text: it meets 4.5:1 too.
- Controls, focus rings and the graphics needed to read the game (bars, badges, outlines): **3:1** against what is next to them (SC 1.4.11).
- Disabled controls are exempt, but must still look disabled rather than vanish.
- **Never colour alone**: each meaning carried by colour has a second cue (shape, icon, text or position). Green and Red Sides are the main risk for red-green colour blindness (about 1 in 12 men): the Side also shows by position (left/right HUD), the Turn Marker, and the Unit's own outline or badge.
- Check screens under a deuteranopia/protanopia simulation.

## Feedback and state
- Every interactive element has visible **hover**, **focus** (keyboard: a gold ring) and **disabled** states; active/selected states differ from hover.
- Every control works from the keyboard: Tab reaches it in reading order, Enter uses it (Space stays END TURN everywhere), and it has a name a screen reader can say (not just a glyph like ▾).
- Questions use the game's own confirm dialog, never the browser's `confirm()` (it freezes the page, Online clocks included). A destructive answer is red and is never the one Enter picks.
- A state that blocks input (Pause, the other Side's turn) shows on the controls it blocks, not only in a banner.

## Sources
- W3C, [Understanding SC 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) and [What's new in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- Smashing Magazine, [Minimum WCAG-conformant interactive element size](https://smashingmagazine.com/2024/07/getting-bottom-minimum-wcag-conformant-interactive-element-size/)
- Nielsen Norman Group, [Principles of visual design](https://www.nngroup.com/articles/principles-visual-design/)
- Figma, [What is visual hierarchy](https://figma.com/resource-library/what-is-visual-hierarchy/)
- Game Accessibility Guidelines, [No essential information by a fixed colour alone](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/)
- Xbox Accessibility Guidelines, [XAG 103: additional channels for visual elements](https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/103)
