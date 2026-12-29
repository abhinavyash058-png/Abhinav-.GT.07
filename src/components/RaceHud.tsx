import { Pause, RotateCcw, Video, Volume2, VolumeX } from 'lucide-react';
import { formatOrdinal, formatRaceTime } from '../game/physics';
import { CAMERA_MODES, CameraMode, PlayMode, RacerState, TrackDefinition } from '../game/types';

export interface HudSnapshot {
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeMs: number;
  speedKmh: number;
  gear: number;
  rpm: number; // 0..1
  nitro: number; // 0..100
  isDrifting: boolean;
  isBoosting: boolean;
  isOffRoad: boolean;
  countdownSec: number; // 3, 2, 1, 0
  flashBanner: string | null;
  carShortName: string;
  driftBonus: number;
  playMode: PlayMode;
  isCop: boolean;
  score: number;
  busts: number;
  dragDistanceM?: number;
  dragTotalM?: number;
  racersForMap: Array<{ id: string; z: number; progress?: number; isLocal: boolean; color: string }>;
}

interface RaceHudProps {
  hud: HudSnapshot;
  track: TrackDefinition;
  muted: boolean;
  cameraMode: CameraMode;
  isMultiplayer: boolean;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTouchControl: (key: 'left' | 'right' | 'throttle' | 'drift' | 'nitro', active: boolean) => void;
}

export function RaceHud({
  hud,
  track,
  muted,
  cameraMode,
  isMultiplayer,
  onToggleMute,
  onCycleCamera,
  onPause,
  onRestart,
  onTouchControl,
}: RaceHudProps) {
  const activeCamLabel =
    CAMERA_MODES.find((m) => m.id === cameraMode)?.label ?? 'CHASE';
  const pathPoints = track.minimapPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const mapCount = track.minimapPoints.length;

  const getMapDot = (z: number) => {
    const wrapped = ((z % track.totalLength) + track.totalLength) % track.totalLength;
    const idx = Math.floor((wrapped / track.totalLength) * mapCount) % mapCount;
    return track.minimapPoints[idx] || { x: 50, y: 50 };
  };

  const rpmBars = 12;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row: Left Position/Lap/Time | Right Minimap + Utility Icons */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4 sm:gap-6">
          <div className="flex flex-col">
            <span className="font-pixel text-[10px] text-[#f59e0b] hud-text-shadow">POS</span>
            <div className="flex items-baseline gap-1 hud-text-shadow leading-none">
              <span
                className="font-display text-3xl sm:text-5xl text-[#f4f1ea] tabular-nums"
                data-testid="hud-position"
              >
                {formatOrdinal(hud.position)}
              </span>
              <span className="font-pixel text-xs text-[#b8c4d4]">/{hud.totalRacers}</span>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="font-pixel text-[10px] text-[#0093d0] hud-text-shadow">
              {hud.playMode === 'drag' ? 'DIST' : 'LAP'}
            </span>
            <span
              className="font-display text-2xl sm:text-4xl text-[#f4f1ea] hud-text-shadow leading-none tabular-nums"
              data-testid="hud-lap"
            >
              {hud.playMode === 'drag'
                ? `${Math.min(hud.dragTotalM ?? 400, Math.max(0, Math.round(hud.dragDistanceM ?? 0)))}/${hud.dragTotalM ?? 400}m`
                : `${hud.lap}/${hud.totalLaps}`}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="font-pixel text-[10px] text-[#b8c4d4] hud-text-shadow">TIME</span>
            <span
              className="font-pixel text-lg sm:text-2xl text-[#f4f1ea] hud-text-shadow leading-tight tabular-nums"
              data-testid="hud-time"
            >
              {formatRaceTime(hud.raceTimeMs)}
            </span>
          </div>

          {hud.playMode === 'cops' && (
            <div className="flex flex-col">
              <span className="font-pixel text-[10px] text-[#f59e0b] hud-text-shadow">
                {hud.isCop ? 'SCORE / BUST' : 'SCORE'}
              </span>
              <span
                className="font-pixel text-lg sm:text-2xl text-[#fde68a] hud-text-shadow leading-tight tabular-nums"
                data-testid="hud-score"
              >
                {hud.score}
                {hud.isCop ? ` (${hud.busts})` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 sm:gap-3">
          {/* Compact Minimap (vertical progress strip for Drag Race, closed loop otherwise) */}
          <div className="hidden sm:block w-24 h-24 bg-[#0b1017]/80 border-2 border-[#2d394b] p-1">
            {hud.playMode === 'drag' ? (
              <svg viewBox="0 0 100 100" className="w-full h-full" aria-label="Drag strip progress">
                <line x1="50" y1="88" x2="50" y2="12" stroke="#4a5b73" strokeWidth="10" strokeLinecap="round" />
                <line x1="50" y1="88" x2="50" y2="12" stroke="#dbe3ee" strokeWidth="2" strokeDasharray="5 5" />
                <line x1="32" y1="12" x2="68" y2="12" stroke="#f97316" strokeWidth="4" />
                {hud.racersForMap.map((r) => {
                  const pct = Math.min(1, Math.max(0, (r.progress ?? 0) / (hud.dragTotalM ?? 400)));
                  const cy = 88 - pct * 76;
                  return (
                    <circle
                      key={r.id}
                      cx={r.isLocal ? 42 : 58}
                      cy={cy}
                      r={r.isLocal ? 6 : 4.5}
                      fill={r.isLocal ? '#f97316' : r.color}
                      stroke="#090b10"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
            ) : (
              <svg viewBox="0 0 100 100" className="w-full h-full" aria-label="Track minimap">
                <polygon
                  points={pathPoints}
                  fill="none"
                  stroke="#4a5b73"
                  strokeWidth="7"
                  strokeLinejoin="round"
                />
                <polygon
                  points={pathPoints}
                  fill="none"
                  stroke="#dbe3ee"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {hud.racersForMap.map((r) => {
                  const pt = getMapDot(r.z);
                  return (
                    <circle
                      key={r.id}
                      cx={pt.x}
                      cy={pt.y}
                      r={r.isLocal ? 6 : 4}
                      fill={r.isLocal ? '#d9252a' : r.color}
                      stroke="#090b10"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
            )}
          </div>

          {/* Utility Buttons */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="retro-button-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="retro-button-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
            >
              <Pause size={16} />
            </button>
            {!isMultiplayer && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart race"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="retro-button-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw size={16} />
              </button>
            )}
          </div>

          {/* Camera Angle Switcher */}
          <div className="pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-camera-angle"
              title={`Camera: ${activeCamLabel} (C)`}
              aria-label={`Switch camera angle (${activeCamLabel})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="retro-button-secondary h-9 px-2.5 flex items-center gap-1.5 cursor-pointer"
            >
              <Video size={15} />
              <span className="hidden sm:inline font-pixel text-[9px] text-[#f4f1ea]">
                {activeCamLabel}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Center Countdown / Flash Banner */}
      <div className="flex flex-col items-center justify-center">
        {hud.countdownSec > 0 && (
          <div
            className="font-display text-7xl sm:text-8xl italic hud-text-shadow"
            style={{ color: hud.countdownSec === 1 ? '#f59e0b' : '#d9252a' }}
          >
            {hud.countdownSec}
          </div>
        )}
        {hud.countdownSec <= 0 && hud.flashBanner && (
          <div className="font-pixel text-2xl sm:text-4xl text-[#f4f1ea] hud-text-shadow tracking-wider">
            {hud.flashBanner}
          </div>
        )}
      </div>

      {/* Bottom Row: Left Event Status | Right Retro Cluster */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          {hud.isDrifting && hud.driftBonus > 10 && (
            <span className="font-pixel text-xs sm:text-sm text-[#f59e0b] hud-text-shadow tabular-nums">
              DRIFT +{Math.round(hud.driftBonus)}
            </span>
          )}
          {hud.isOffRoad && (
            <span className="font-pixel text-xs sm:text-sm text-[#f59e0b] hud-text-shadow">
              OFF ROAD
            </span>
          )}
          {hud.isBoosting && (
            <span className="font-pixel text-xs sm:text-sm text-[#59c9f7] hud-text-shadow">
              TURBO BOOST
            </span>
          )}
          {hud.playMode === 'cops' && hud.isCop && (
            <span className="font-pixel text-xs sm:text-sm text-[#60a5fa] hud-text-shadow">
              POLIZEI PURSUIT
            </span>
          )}
          <span className="hidden sm:inline font-pixel text-[10px] text-[#cfd8e3] hud-text-shadow">
            {hud.carShortName}
          </span>
        </div>

        {/* Speedometer / Gear / Tachometer / Nitro */}
        <div className="flex flex-col items-end gap-1.5 bg-[#0b1017]/82 border-2 border-[#2d394b] px-3.5 py-2.5 min-w-[175px] sm:min-w-[215px]">
          <div className="flex items-baseline justify-between w-full gap-3">
            <span className="font-pixel text-xs text-[#0093d0]">G{hud.gear}</span>
            <div className="flex items-baseline gap-1.5">
              <span
                className="font-display text-3xl sm:text-4xl leading-none text-[#f4f1ea] tabular-nums"
                data-testid="hud-speed"
              >
                {hud.speedKmh}
              </span>
              <span className="font-pixel text-[10px] text-[#9eb0c7]">KM/H</span>
            </div>
          </div>

          {/* Segmented RPM Tachometer */}
          <div className="flex gap-0.5 w-full h-2.5" aria-hidden="true">
            {Array.from({ length: rpmBars }).map((_, i) => {
              const threshold = (i + 1) / rpmBars;
              const lit = hud.rpm >= threshold - 0.04;
              const color =
                i >= 9 ? '#d9252a' : i >= 6 ? '#f59e0b' : '#f4f1ea';
              return (
                <div
                  key={i}
                  className="flex-1 h-full"
                  style={{ backgroundColor: lit ? color : '#1c2431' }}
                />
              );
            })}
          </div>

          {/* Nitro Charge Bar */}
          <div className="w-full flex items-center gap-2 pt-0.5">
            <span className="font-pixel text-[9px] text-[#59c9f7]">NOS</span>
            <div className="flex-1 h-2.5 bg-[#1a2230] border border-[#2d394b]">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.round(hud.nitro)}%`,
                  backgroundColor: hud.isBoosting
                    ? '#ffffff'
                    : hud.nitro >= 14
                    ? '#0093d0'
                    : '#4a5b73',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Touch Controls for Mobile Viewports */}
      <div className="md:hidden fixed bottom-20 left-3 right-3 flex justify-between items-end pointer-events-none">
        <div className="flex gap-2 pointer-events-auto">
          <button
            type="button"
            aria-label="Steer left"
            onPointerDown={() => onTouchControl('left', true)}
            onPointerUp={() => onTouchControl('left', false)}
            onPointerLeave={() => onTouchControl('left', false)}
            className="retro-button-secondary w-12 h-12 text-lg flex items-center justify-center"
          >
            &#9664;
          </button>
          <button
            type="button"
            aria-label="Steer right"
            onPointerDown={() => onTouchControl('right', true)}
            onPointerUp={() => onTouchControl('right', false)}
            onPointerLeave={() => onTouchControl('right', false)}
            className="retro-button-secondary w-12 h-12 text-lg flex items-center justify-center"
          >
            &#9654;
          </button>
        </div>
        <div className="flex gap-2 pointer-events-auto">
          <button
            type="button"
            aria-label="Drift"
            onPointerDown={() => onTouchControl('drift', true)}
            onPointerUp={() => onTouchControl('drift', false)}
            onPointerLeave={() => onTouchControl('drift', false)}
            className="retro-button-secondary px-3 h-12 font-pixel text-[10px]"
          >
            DRIFT
          </button>
          <button
            type="button"
            aria-label="Nitro boost"
            onPointerDown={() => onTouchControl('nitro', true)}
            onPointerUp={() => onTouchControl('nitro', false)}
            onPointerLeave={() => onTouchControl('nitro', false)}
            className="retro-button-blue px-3 h-12 font-pixel text-[10px]"
          >
            NOS
          </button>
          <button
            type="button"
            aria-label="Accelerate"
            onPointerDown={() => onTouchControl('throttle', true)}
            onPointerUp={() => onTouchControl('throttle', false)}
            onPointerLeave={() => onTouchControl('throttle', false)}
            className="retro-button-primary px-4 h-12 font-pixel text-[10px]"
          >
            GAS
          </button>
        </div>
      </div>
    </div>
  );
}

export function buildHudSnapshot(
  local: RacerState,
  racers: RacerState[],
  position: number,
  totalLaps: number,
  raceTimeMs: number,
  countdownSec: number,
  flashBanner: string | null,
  speedKmh: number,
  gear: number,
  rpm: number,
  carShortName: string,
  carColorById: (id: RacerState['carId']) => string,
  playMode: PlayMode = 'race',
  dragTotalM = 400
): HudSnapshot {
  return {
    position,
    totalRacers: racers.length,
    lap: local.lap,
    totalLaps,
    raceTimeMs,
    speedKmh,
    gear,
    rpm,
    nitro: local.nitro,
    isDrifting: local.isDrifting,
    isBoosting: local.isBoosting,
    isOffRoad: local.isOffRoad,
    countdownSec,
    flashBanner,
    carShortName,
    driftBonus: local.driftChargeAccum,
    playMode,
    isCop: Boolean(local.isCop),
    score: local.score ?? 0,
    busts: local.busts ?? 0,
    racersForMap: racers.map((r) => ({
      id: r.id,
      z: r.z,
      progress: r.totalProgress,
      isLocal: r.id === local.id,
      color: r.isCop ? '#3b82f6' : carColorById(r.carId),
    })),
    dragDistanceM: playMode === 'drag' ? local.totalProgress : undefined,
    dragTotalM: playMode === 'drag' ? dragTotalM : undefined,
  };
}
