'use client';

import { useSyncExternalStore } from 'react';
import { COLORS, DEFAULT_LOOK, MODES, onLookChange, savedMode, saveColors, saveMode, shownColors } from '@/lib/look';
import { sentenceCase } from '@/lib/labels';

/** The colors of the page, in the top bar. The browser opens and closes the window by itself. */
export function LookSetting() {
  const colors = useSyncExternalStore(onLookChange, shownColors, () => DEFAULT_LOOK.colors);
  const mode = useSyncExternalStore(onLookChange, savedMode, () => DEFAULT_LOOK.mode);
  return (
    <>
      <button type="button" className="look-open" popoverTarget="look">Colors</button>
      <div id="look" popover="auto" role="dialog" aria-label="Colors" className="look">
        <div className="look-colors" role="group" aria-label="Colors">
          {COLORS.map(({ id, name, swatch }) => (
            <button key={id} type="button" className={id === colors ? 'chip chip-active' : 'chip'} aria-pressed={id === colors} onClick={() => saveColors(id)}>
              <span aria-hidden className="swatch">{swatch.map((color) => <i key={color} style={{ background: color }} />)}</span>
              {name}
            </button>
          ))}
        </div>
        <p className="surface-label" id="look-mode">Light or dark</p>
        <div className="view-toggle" role="group" aria-labelledby="look-mode">
          {MODES.map((one) => (
            <button key={one} type="button" className={one === mode ? 'active' : ''} aria-pressed={one === mode} onClick={() => saveMode(one)}>{sentenceCase(one)}</button>
          ))}
        </div>
      </div>
    </>
  );
}
