'use client';

import React, { useMemo } from 'react';
import { FirstStoreLogo } from './FirstStoreLogo';

const KEYBOARD_ROWS = [
  'esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ⏻',
  '~|` !|1 @|2 #|3 $|4 %|5 ^|6 &|7 *|8 (|9 )|0 _|- +|= delete:1.6',
  'tab:1.6 Q W E R T Y U I O P {|[ }|] \\||\\',
  'caps~lock:1.9 A S D F G H J K L :|; "|\' return:1.9',
  'shift:2.5 Z X C V B N M <|, >|. ?|/ shift:2.5',
  'fn control option command:1.3 :5.2 command:1.3 option ARROWS',
];

const MOD_SYMBOLS: Record<string, string> = {
  control: '⌃',
  option: '⌥',
  command: '⌘',
  fn: 'fn',
  tab: '⇥',
  'caps lock': '•',
  shift: '⇧',
  return: '↩',
  delete: '⌫',
};

function renderKey(token: string, keyIdx: number) {
  if (token === 'ARROWS') {
    return (
      <div key={`arrows-${keyIdx}`} className="mb-arrows">
        {['▲', '◀', '▼', '▶'].map((arrow, i) => (
          <div key={i} className="mb-key">
            {[0, 1, 2, 3, 4, 5].map((z) => (
              <b key={z} style={{ ['--z' as string]: z }} />
            ))}
            <span className="mb-cap">
              <span>{arrow}</span>
            </span>
          </div>
        ))}
      </div>
    );
  }

  const hasSize = token.length > 1 && /:[\d.]+$/.test(token);
  const label = hasSize ? token.slice(0, token.lastIndexOf(':')) : token;
  const size = hasSize ? Number(token.slice(token.lastIndexOf(':') + 1)) : 1;
  const isPower = label === '⏻';
  const normalized = label.replace('~lock', ' lock');
  const modSym = MOD_SYMBOLS[normalized];

  const parts =
    label.length > 1 && label.includes('|')
      ? [label.slice(0, label.indexOf('|', 1)), label.slice(label.indexOf('|', 1) + 1)]
      : [normalized];

  return (
    <div
      key={`k-${keyIdx}`}
      className={`mb-key ${isPower ? 'mb-id' : ''}`}
      style={{ flexGrow: size }}
    >
      {[0, 1, 2, 3, 4, 5].map((z) => (
        <b key={z} style={{ ['--z' as string]: z }} />
      ))}
      <span className="mb-cap">
        {modSym && !isPower ? (
          <span>{modSym}</span>
        ) : (
          parts.map((part, pIdx) => (
            <span key={pIdx} className={pIdx === 0 && parts.length > 1 ? 'text-[0.72em] opacity-75' : ''}>
              {part}
            </span>
          ))
        )}
      </span>
    </div>
  );
}

export default function MacbookClose({
  screen,
  progress = 0,
}: {
  screen: React.ReactNode;
  progress?: number;
}) {
  const lidSlabs = useMemo(() => [7, 6, 5, 4, 3, 2, 1], []);
  const deckSlabs = useMemo(() => [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], []);

  return (
    <div className="mx-auto flex justify-center">
      <div className="mb-view">
        <div
          className="mb-laptop"
          style={{ ['--p' as string]: progress }}
        >
          {/* 3D Lid with stacked aluminum slabs */}
          <div className="mb-lid">
            {lidSlabs.map((i) => (
              <div
                key={`ls-${i}`}
                aria-hidden="true"
                className="mb-slab"
                style={{ transform: `translateZ(-${i + 1}px)` }}
              />
            ))}

            <div className="mb-face mb-screen">
              <div className="h-full w-full overflow-hidden rounded-[6px] bg-white">
                {screen}
              </div>
            </div>

            <div
              aria-hidden="true"
              className="mb-face mb-back"
            >
              <span style={{ transform: 'rotate(180deg)' }}>
                <FirstStoreLogo size="lg" tone="dark" />
              </span>
            </div>
          </div>

          {/* 3D Keyboard Deck */}
          <div aria-hidden="true" className="mb-deck">
            {deckSlabs.map((i) => (
              <div
                key={`ds-${i}`}
                className="mb-slab"
                style={{ transform: `translateZ(-${i + 1}px)` }}
              />
            ))}
            <div className="mb-surface" />
            <div className="mb-hinge" />
            <div className="mb-kb">
              {KEYBOARD_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="mb-row">
                  {row.split(' ').map((tok, kIdx) => renderKey(tok, kIdx))}
                </div>
              ))}
            </div>
            <div className="mb-pad" />
          </div>

          {/* Front Lip */}
          <div aria-hidden="true" className="mb-front" />
        </div>
      </div>
    </div>
  );
}
