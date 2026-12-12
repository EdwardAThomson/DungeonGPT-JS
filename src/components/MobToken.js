// MobToken.js
// PROTOTYPE (debug-only, /debug/mob-sprites): draws one roaming site mob as a sprite
// standing on a threat-tinted ground shadow, in place of the emoji in a ring.
//
// - Shadow colour = relative threat (green trivial .. red deadly), as the old outer ring.
// - Alert state: idle shows nothing extra, 'alerted' pops an amber "!" over the head,
//   'aggro' (chasing) pulses the shadow red.
// - Hunter (unavoidable chaser) keeps its corner chevron.
// - Facing and the walk cycle come from position changes: the sprite turns toward its
//   last step and plays its strip for one step's duration.
// Kinds without a sprite fall back to the emoji glyph on the same shadow.

import React, { useEffect, useRef, useState } from 'react';
import { mobStrip, mobKindFor } from '../utils/mobSprites';

export const MOB_TOKEN_KEYFRAMES = '@keyframes mobWalk { from { transform: translateX(0); } to { transform: translateX(-100%); } }'
  + ' @keyframes mobShadowAggro { 0%,100% { transform: translateX(-50%) scale(1); opacity: 0.95; } 50% { transform: translateX(-50%) scale(1.25); opacity: 0.55; } }'
  + ' @keyframes mobAlertPop { 0% { transform: translate(-50%, 4px) scale(0.4); opacity: 0; } 60% { transform: translate(-50%, -1px) scale(1.15); opacity: 1; } 100% { transform: translate(-50%, 0) scale(1); opacity: 1; } }';

const WALK_MS = 400;

const MobToken = ({ mob, tile, threat, isHunter = false, stepMs = WALK_MS }) => {
  const kind = mobKindFor(mob);
  const strip = kind ? mobStrip(kind) : null;
  const prev = useRef({ x: mob.x, y: mob.y });
  const [facingWest, setFacingWest] = useState(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const dx = mob.x - prev.current.x;
    const dy = mob.y - prev.current.y;
    prev.current = { x: mob.x, y: mob.y };
    if (!dx && !dy) return undefined;
    if (dx) setFacingWest(dx < 0);
    setMoving(true);
    const t = setTimeout(() => setMoving(false), stepMs);
    return () => clearTimeout(t);
  }, [mob.x, mob.y, stepMs]);

  const color = (threat && threat.color) || '#9a9a9a';
  const aggro = mob.state === 'aggro';
  const spriteW = (strip ? strip.w : 0) * (tile / 30); // sprite sizes are given for the live 30px tile
  const spriteH = (strip ? strip.h : 0) * (tile / 30);
  const feet = tile * 0.84; // ground line inside the tile

  return (
    <>
      {/* Ground shadow, threat-tinted. */}
      <span aria-hidden="true" style={{
        position: 'absolute', left: '50%', top: feet - tile * 0.15,
        width: tile * 0.86, height: tile * 0.3, borderRadius: '50%',
        transform: 'translateX(-50%)',
        background: `radial-gradient(closest-side, ${aggro ? '#e23b3b' : color} 0%, ${aggro ? '#e23b3b' : color}aa 45%, rgba(0,0,0,0.35) 80%, rgba(0,0,0,0) 100%)`,
        opacity: 0.95,
        animation: aggro ? 'mobShadowAggro 0.9s ease-in-out infinite' : undefined,
        pointerEvents: 'none',
      }} />
      {strip ? (
        <span aria-hidden="true" style={{
          position: 'absolute', left: (tile - spriteW) / 2, top: feet - spriteH + 1,
          width: spriteW, height: spriteH, overflow: 'hidden',
          transform: facingWest ? 'scaleX(-1)' : undefined,
          pointerEvents: 'none',
        }}>
          <span style={{
            display: 'block', width: spriteW * strip.frames, height: spriteH,
            backgroundImage: strip.url, backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat',
            animation: moving ? `mobWalk ${Math.round(stepMs * 0.75)}ms steps(${strip.frames}) infinite` : undefined,
            filter: 'drop-shadow(0 0 0.6px rgba(0,0,0,0.6))',
          }} />
        </span>
      ) : (
        <span aria-hidden="true" style={{
          position: 'absolute', left: 0, right: 0, top: feet - tile * 0.72, textAlign: 'center',
          fontSize: tile * 0.6, lineHeight: 1, textShadow: '0 0 3px #000', pointerEvents: 'none',
        }}>{(mob.encounter && mob.encounter.icon) || (mob.isBoss ? '👹' : '⚔️')}</span>
      )}
      {mob.state === 'alerted' && (
        <span aria-hidden="true" style={{
          position: 'absolute', left: '50%', top: Math.min(-tile * 0.28, feet - spriteH - tile * 0.42),
          width: tile * 0.4, height: tile * 0.4, borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#ffb23c', color: '#2a1a05', fontWeight: 900, fontSize: tile * 0.32, lineHeight: 1,
          border: '1px solid #2a1a05', transform: 'translateX(-50%)',
          animation: 'mobAlertPop 0.25s ease-out', pointerEvents: 'none',
        }}>!</span>
      )}
      {isHunter && (
        <span aria-hidden="true" style={{
          position: 'absolute', top: -2, right: -2,
          width: tile * 0.36, height: tile * 0.36, borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: tile * 0.32, lineHeight: 1, fontWeight: 700,
          color, background: 'rgba(20,18,24,0.85)', textShadow: '0 0 2px #000',
          pointerEvents: 'none',
        }}>»</span>
      )}
    </>
  );
};

export default MobToken;
