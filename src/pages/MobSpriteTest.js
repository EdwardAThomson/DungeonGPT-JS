// MobSpriteTest.js  (/debug/mob-sprites)
// Preview harness for the site-mob sprites (utils/mobSprites.js + components/MobToken.js):
// the baked walk strip at zoom, and mobs on real cave tiles in each alert state and
// threat tier, next to the current emoji-in-a-ring style for comparison.

import React, { useEffect, useState } from 'react';
import { tileBackground } from '../utils/siteTileArt';
import { mobStrip, MOB_SPRITE_KINDS } from '../utils/mobSprites';
import MobToken, { MOB_TOKEN_KEYFRAMES } from '../components/MobToken';

const TILE = 30;
const COLS = 12;
const ROWS = 6;
const THREATS = {
  trivial: { tier: 'trivial', color: '#2ecc71', label: 'Trivial' },
  fair: { tier: 'fair', color: '#f1c40f', label: 'Fair' },
  tough: { tier: 'tough', color: '#e67e22', label: 'Tough' },
  deadly: { tier: 'deadly', color: '#e74c3c', label: 'Deadly' },
};
const RAT_ENC = { name: 'Giant Rat Pack', icon: '🐀' };

// A small cave pocket: rock border, open floor, a little rubble.
const caveGrid = () => {
  const g = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      const edge = y === 0 || y === ROWS - 1 || x === 0 || x === COLS - 1;
      row.push({ x, y, type: edge ? 'wall' : ((x * 7 + y * 3) % 11 === 0 ? 'rubble' : 'floor') });
    }
    g.push(row);
  }
  return g;
};

const CaveBoard = ({ mobs: baseMobs, zoom = 1, oldStyle = false, theme = 'cave', kind }) => {
  const mobs = kind ? baseMobs.map((m) => ({ ...m, spriteKind: kind })) : baseMobs;
  const grid = caveGrid();
  const typeAt = (x, y) => (grid[y] && grid[y][x] ? grid[y][x].type : null);
  return (
    <div style={{ width: COLS * TILE * zoom, height: ROWS * TILE * zoom }}>
      <div style={{ position: 'relative', width: COLS * TILE, height: ROWS * TILE, transform: `scale(${zoom})`, transformOrigin: '0 0' }}>
        {grid.flat().map((t) => (
          <div key={`${t.x},${t.y}`} style={{
            position: 'absolute', left: t.x * TILE, top: t.y * TILE, width: TILE, height: TILE,
            backgroundImage: tileBackground(t, { n: typeAt(t.x, t.y - 1), e: typeAt(t.x + 1, t.y), s: typeAt(t.x, t.y + 1), w: typeAt(t.x - 1, t.y) }, t.x, t.y, theme),
            backgroundSize: '100% 100%',
          }} />
        ))}
        {mobs.map((m) => (
          <div key={m.id} style={{
            position: 'absolute', left: 0, top: 0, width: TILE, height: TILE,
            transform: `translate(${m.x * TILE}px, ${m.y * TILE}px)`, transition: 'transform 400ms linear',
          }}>
            {oldStyle ? <OldGlyph mob={m} /> : <MobToken mob={m} tile={TILE} threat={m.threat} isHunter={m.hunter} />}
          </div>
        ))}
      </div>
    </div>
  );
};

// The current live style (SiteMapDisplay), reproduced for side-by-side comparison.
const OldGlyph = ({ mob }) => {
  const ring = mob.state === 'aggro'
    ? { boxShadow: '0 0 6px 2px rgba(220,40,40,0.9)', border: '2px solid #e23b3b' }
    : mob.state === 'alerted' ? { boxShadow: '0 0 5px 1px rgba(255,180,60,0.85)', border: '2px solid #ffb23c' } : { border: '2px solid rgba(30,28,34,0.6)' };
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ position: 'absolute', left: 1, top: 1, width: TILE - 2, height: TILE - 2, borderRadius: '50%', border: `2px solid ${mob.threat.color}`, boxShadow: `0 0 4px 1px ${mob.threat.color}`, boxSizing: 'border-box' }} />
      <span style={{ width: TILE - 8, height: TILE - 8, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: TILE * 0.55, lineHeight: 1, background: 'rgba(20,18,24,0.55)', ...ring }}>{mob.encounter.icon}</span>
    </div>
  );
};

const MobSpriteTest = () => {
  const [zoom, setZoom] = useState(2);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 700);
    return () => clearInterval(t);
  }, []);
  // The chaser paces back and forth along row 3; the others hold still.
  const span = 7;
  const p = tick % (span * 2);
  const runX = 2 + (p < span ? p : span * 2 - p);
  const mobs = [
    { id: 'idle', x: 2, y: 1, state: 'idle', threat: THREATS.trivial, encounter: RAT_ENC },
    { id: 'alert', x: 5, y: 1, state: 'alerted', threat: THREATS.fair, encounter: RAT_ENC },
    { id: 'hunter', x: 8, y: 1, state: 'aggro', threat: THREATS.deadly, hunter: true, encounter: RAT_ENC },
    { id: 'chase', x: runX, y: 3, state: 'aggro', threat: THREATS.tough, encounter: RAT_ENC },
    { id: 'walk', x: 11 - runX, y: 4, state: 'idle', threat: THREATS.fair, encounter: RAT_ENC },
  ];
  const label = { fontSize: 13, opacity: 0.8, margin: '14px 0 6px' };
  return (
    <div style={{ padding: 16, color: 'var(--text, #eee)' }}>
      <style>{MOB_TOKEN_KEYFRAMES}</style>
      <h2 style={{ marginTop: 0 }}>Site mob sprites (prototype)</h2>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        Zoom:
        {[1, 2, 3].map((z) => (
          <button key={z} type="button" onClick={() => setZoom(z)} style={{ fontWeight: zoom === z ? 700 : 400 }}>{z}x</button>
        ))}
      </div>

      {MOB_SPRITE_KINDS.map((kind) => {
        const s = mobStrip(kind);
        return (
          <div key={kind}>
            <div style={label}>{kind}: walk strip ({s.frames} frames) at 6x</div>
            <div style={{ width: s.w * Math.min(s.frames, 4) * 6, height: s.h * 6, backgroundPosition: '0 0', backgroundRepeat: 'no-repeat', backgroundImage: s.url, backgroundSize: `${(s.frames / Math.min(s.frames, 4)) * 100}% 100%`, backgroundColor: '#3a3530', outline: '1px dashed #555' }} />
          </div>
        );
      })}

      <div style={label}>Sprites. Top row: idle (trivial), alerted "!" (fair), chasing hunter (deadly). Lower rows: a chaser (tough) and a calm walker (fair).</div>
      {MOB_SPRITE_KINDS.map((kind) => (
        <div key={kind}>
          <div style={label}>{kind}</div>
          <CaveBoard mobs={mobs} zoom={zoom} kind={kind} />
        </div>
      ))}
      <div style={label}>Same mobs in the current live style</div>
      <CaveBoard mobs={mobs} zoom={zoom} oldStyle />
      <div style={label}>Ruins and forest tiles</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <CaveBoard mobs={mobs} zoom={1} theme="ruins" />
        <CaveBoard mobs={mobs} zoom={1} theme="forest" />
      </div>
    </div>
  );
};

export default MobSpriteTest;
