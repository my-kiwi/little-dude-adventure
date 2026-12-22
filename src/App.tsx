import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Menu,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  PixelAcornIcon,
  PixelBerryIcon,
  PixelFlowerIcon,
  PixelLanternIcon,
  PixelPebbleIcon,
  PixelRibbonIcon,
} from './components/HudIcons';
import { WindmeadowEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  counts: { berry: 0, acorn: 0, flower: 0, pebble: 0, ribbon: 0 },
  totals: { berry: 8, acorn: 8, flower: 8, pebble: 6, ribbon: 3, lanterns: 4 },
  lanternsLit: 0,
  campfireLit: false,
  kiteActive: true,
  kiteStyle: 'flame',
  unlockedKites: ['flame'],
  windAngle: -0.32,
  windStrength: 0.72,
  timeOfDay: 'morning',
  muted: false,
  nearbyPrompt: null,
  toast: null,
  allCollected: false,
  stepsTaken: 0,
  isTouchDevice: false,
};

const TIME_LABELS = {
  morning: 'Morning',
  golden: 'Golden Hour',
  dusk: 'Dusk',
};

const KITE_LABELS = {
  flame: 'Flame',
  swallow: 'Swallow',
  pennant: 'Pennant',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WindmeadowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new WindmeadowEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const totalGathered =
    hud.counts.berry +
    hud.counts.acorn +
    hud.counts.flower +
    hud.counts.pebble +
    hud.counts.ribbon;
  const totalGoal =
    hud.totals.berry +
    hud.totals.acorn +
    hud.totals.flower +
    hud.totals.pebble +
    hud.totals.ribbon;

  const TimeIcon =
    hud.timeOfDay === 'morning' ? Sun : hud.timeOfDay === 'golden' ? Sunrise : Moon;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#2f5c31]">
      {/* Live full-viewport crisp pixel-art canvas */}
      <canvas
        ref={canvasRef}
        className="pixel-canvas block w-full h-full cursor-pointer"
        aria-label="Windmeadow green meadow exploration game canvas"
      />

      {/* TITLE OVERLAY — floats cleanly above the live sunlit meadow */}
      {hud.phase === 'TITLE' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between py-10 px-6 sm:py-14 bg-gradient-to-b from-[#17301b]/55 via-transparent to-[#17301b]/65">
          <div className="flex flex-col items-center text-center mt-2">
            <h1
              className="font-display text-5xl sm:text-6xl md:text-7xl font-bold tracking-tight text-[#fff9e6] drop-shadow-[0_4px_18px_rgba(15,36,18,0.65)]"
              style={{ textWrap: 'balance' }}
            >
              Windmeadow
            </h1>
            <p className="mt-3 max-w-md text-sm sm:text-base text-[#edf7e4]/95 drop-shadow-[0_2px_8px_rgba(15,36,18,0.8)]">
              Wander a sunlit valley, fly your kite on the breeze, gather keepsakes, and wake the meadow lanterns.
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-4 mb-2">
            <button
              type="button"
              onClick={() => engineRef.current?.beginPlay()}
              className="px-8 py-3.5 rounded-lg bg-[#f2c14e] text-[#1f2e1f] font-semibold text-base tracking-tight shadow-[0_10px_28px_rgba(15,32,18,0.45)] hover:bg-[#ffd268] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf] whitespace-nowrap"
            >
              Start Exploring
            </button>
            <div className="text-xs sm:text-[13px] text-[#f0f7e8]/90 drop-shadow-[0_1px_6px_rgba(12,28,14,0.9)] flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <span>WASD / Click to walk</span>
              <span aria-hidden="true">·</span>
              <span>Space to hop</span>
              <span aria-hidden="true">·</span>
              <span>E to interact</span>
              <span aria-hidden="true">·</span>
              <span>K for kite</span>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE HUD — clean unboxed counters + minimal functional buttons */}
      {hud.phase !== 'TITLE' && (
        <>
          <header className="pointer-events-none absolute top-0 inset-x-0 flex items-start justify-between gap-4 p-3 sm:p-5 bg-gradient-to-b from-[#132917]/65 via-[#132917]/25 to-transparent">
            {/* Top-left: Quiet unboxed collection ledger */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[#fff8e6] drop-shadow-[0_1px_4px_rgba(10,24,12,0.85)] text-xs sm:text-sm font-medium tabular-nums">
              <span className="inline-flex items-center gap-1" title="Dewberries">
                <PixelBerryIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.counts.berry}/{hud.totals.berry}
              </span>
              <span aria-hidden="true" className="text-[#dce8d2]/50">·</span>
              <span className="inline-flex items-center gap-1" title="Sun Acorns">
                <PixelAcornIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.counts.acorn}/{hud.totals.acorn}
              </span>
              <span aria-hidden="true" className="text-[#dce8d2]/50">·</span>
              <span className="inline-flex items-center gap-1" title="Wildflowers">
                <PixelFlowerIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.counts.flower}/{hud.totals.flower}
              </span>
              <span aria-hidden="true" className="text-[#dce8d2]/50">·</span>
              <span className="inline-flex items-center gap-1" title="River Pebbles">
                <PixelPebbleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.counts.pebble}/{hud.totals.pebble}
              </span>
              <span aria-hidden="true" className="text-[#dce8d2]/50">·</span>
              <span className="inline-flex items-center gap-1" title="Wind Ribbons">
                <PixelRibbonIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.counts.ribbon}/{hud.totals.ribbon}
              </span>
              <span aria-hidden="true" className="text-[#dce8d2]/50 hidden sm:inline">·</span>
              <span className="inline-flex items-center gap-1" title="Stone Lanterns">
                <PixelLanternIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {hud.lanternsLit}/{hud.totals.lanterns}
              </span>
            </div>

            {/* Top-right: Minimal functional controls */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleKite()}
                title={hud.kiteActive ? 'Reel in kite (K)' : 'Launch kite (K)'}
                aria-label={hud.kiteActive ? 'Reel in kite' : 'Launch kite'}
                className={`h-9 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf] ${
                  hud.kiteActive
                    ? 'bg-[#f2c14e]/90 text-[#1d2c1e] hover:bg-[#ffd268]'
                    : 'bg-[#17301c]/70 text-[#f2f7ec] hover:bg-[#1f3f25]/85'
                }`}
              >
                <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{hud.kiteActive ? 'Kite Up' : 'Kite Down'}</span>
              </button>

              {hud.unlockedKites.length > 1 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleKiteStyle()}
                  title="Switch kite style (C)"
                  aria-label="Switch kite style"
                  className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#17301c]/70 text-[#f2f7ec] hover:bg-[#1f3f25]/85 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf]"
                >
                  <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">{KITE_LABELS[hud.kiteStyle]}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => engineRef.current?.cycleTimeOfDay()}
                title={`Change light: ${TIME_LABELS[hud.timeOfDay]} (T)`}
                aria-label="Change time of day"
                className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#17301c]/70 text-[#f2f7ec] hover:bg-[#1f3f25]/85 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf]"
              >
                <TimeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">{TIME_LABELS[hud.timeOfDay]}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                title={hud.muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
                className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-[#17301c]/70 text-[#f2f7ec] hover:bg-[#1f3f25]/85 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf]"
              >
                {hud.muted ? (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  engineRef.current?.togglePause();
                }}
                title="Menu & controls (P)"
                aria-label="Open menu"
                className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-[#17301c]/70 text-[#f2f7ec] hover:bg-[#1f3f25]/85 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff6cf]"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Subtle wind compass arrow (bottom-left) */}
          <div
            className="pointer-events-none absolute bottom-4 left-4 hidden sm:flex items-center gap-2 text-xs text-[#f0f7e6]/85 drop-shadow-[0_1px_4px_rgba(10,24,12,0.85)]"
            title="Wind direction"
          >
            <Compass
              className="w-4 h-4 transition-transform duration-300"
              style={{ transform: `rotate(${(hud.windAngle * 180) / Math.PI + 45}deg)` }}
              aria-hidden="true"
            />
            <span>Breeze</span>
          </div>

          {/* Discovery / signpost toast notification (bottom-center) */}
          {hud.toast && (
            <div
              key={hud.toast.id}
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute bottom-5 sm:bottom-6 inset-x-0 flex justify-center px-4"
            >
              <div className="px-4 py-2 rounded-md bg-[#162b1b]/90 text-[#fff9e8] text-xs sm:text-sm font-medium shadow-[0_8px_22px_rgba(10,24,12,0.45)] border border-[#f5e6c4]/20 max-w-md text-center">
                {hud.toast.text}
              </div>
            </div>
          )}

          {/* Mobile / touch quick action buttons */}
          {hud.isTouchDevice && hud.phase === 'PLAYING' && (
            <div className="absolute bottom-5 right-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.triggerHop()}
                className="min-h-[44px] px-4 rounded-lg bg-[#17301c]/80 text-[#fff8e6] text-sm font-medium border border-[#f5e6c4]/20 active:scale-95 transition-transform"
              >
                Hop
              </button>
              {hud.nearbyPrompt && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerInteract()}
                  className="min-h-[44px] px-4 rounded-lg bg-[#f2c14e] text-[#1d2c1e] text-sm font-semibold shadow-lg active:scale-95 transition-transform"
                >
                  {hud.nearbyPrompt}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* PAUSE & FIELD GUIDE MODAL */}
      {hud.phase === 'PAUSED' && (
        <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#102414]/60 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-xl bg-[#1c3322] border border-[#dce8d2]/15 text-[#f6f8f1] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#fff8e2]">
                  Windmeadow
                </h2>
                <p className="mt-1 text-xs text-[#cadbc2] tabular-nums">
                  {totalGathered} of {totalGoal} keepsakes gathered · {hud.stepsTaken} steps
                </p>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label="Close menu"
                className="h-9 w-9 inline-flex items-center justify-center rounded-md text-[#dce8d2] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-[#dce8d2]/12 space-y-2 text-xs text-[#deebd6]">
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Move</span>
                <span>WASD, Arrows, or Click</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Trot faster</span>
                <span>Hold Shift</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Hop / lift kite</span>
                <span>Space</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Interact</span>
                <span>E or tap nearby prop</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Kite launch / style</span>
                <span>K / C</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#b5c9ac]">Time of day</span>
                <span>T</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#f2c14e] text-[#1d2c1e] font-semibold text-sm hover:bg-[#ffd268] transition-colors cursor-pointer"
              >
                Resume Exploring
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full py-2 px-4 rounded-lg bg-white/6 hover:bg-white/12 text-[#dce8d2] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Meadow Progress
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      engineRef.current?.resetProgress();
                      engineRef.current?.togglePause();
                    }}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#d9483b] hover:bg-[#e85a4d] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Yes, Start Fresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[#eef5e8] text-xs font-medium transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
