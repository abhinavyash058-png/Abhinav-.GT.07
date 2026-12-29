import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { BMW_CARS } from '../game/cars';
import { drawGarageHeroPreview } from '../game/sprites';
import { TRACKS } from '../game/tracks';
import { COUNTRY_ROADS, CountryRoadId, TrackId, TrafficMode, BmwModelId } from '../game/types';

interface GaragePanelProps {
  selectedCarId: BmwModelId;
  selectedTrackId: TrackId;
  selectedLaps: number;
  selectedCountry: CountryRoadId;
  trafficMode: TrafficMode;
  onSelectCar: (id: BmwModelId) => void;
  onSelectTrack: (id: TrackId) => void;
  onSelectLaps: (laps: number) => void;
  onSelectCountry: (country: CountryRoadId) => void;
  onSelectTrafficMode: (mode: TrafficMode) => void;
  onStartRace: () => void;
  onBack: () => void;
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-pixel text-[11px] text-[#9eb0c7] w-24 shrink-0">{label}</span>
      <div className="flex gap-1 flex-1" aria-label={`${label}: ${value} of 10`}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="h-3 flex-1"
            style={{
              backgroundColor:
                i < value
                  ? i >= 8
                    ? '#d9252a'
                    : i >= 5
                    ? '#0093d0'
                    : '#f4f1ea'
                  : '#1d2532',
            }}
          />
        ))}
      </div>
      <span className="font-pixel text-[11px] text-[#f4f1ea] w-5 text-right tabular-nums">
        {value}
      </span>
    </div>
  );
}

export function GaragePanel({
  selectedCarId,
  selectedTrackId,
  selectedLaps,
  selectedCountry,
  trafficMode,
  onSelectCar,
  onSelectTrack,
  onSelectLaps,
  onSelectCountry,
  onSelectTrafficMode,
  onStartRace,
  onBack,
}: GaragePanelProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const carIdx = Math.max(
    0,
    BMW_CARS.findIndex((c) => c.id === selectedCarId)
  );
  const car = BMW_CARS[carIdx];

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      drawGarageHeroPreview(ctx, canvas.width, canvas.height, car, (now - start) / 1000);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [car]);

  const cycleCar = (dir: -1 | 1) => {
    const nextIdx = (carIdx + dir + BMW_CARS.length) % BMW_CARS.length;
    onSelectCar(BMW_CARS[nextIdx].id);
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 md:p-6 bg-[#080b10]/88 overflow-y-auto">
      <div className="retro-panel w-full max-w-5xl p-5 md:p-7 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#232d3c] pb-4">
          <div>
            <h2 className="text-2xl md:text-3xl tracking-tight text-[#f4f1ea]">
              BMW Motorsport Garage
            </h2>
            <p className="font-pixel text-[11px] text-[#9eb0c7] mt-1">
              {BMW_CARS.length} Classic Models · Select Car &amp; Circuit
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="retro-button-secondary px-4 py-2 text-xs font-pixel cursor-pointer whitespace-nowrap"
          >
            Back
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Live Hero Turntable Preview */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="relative border-2 border-[#2d394b] bg-[#0a0f18] overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                width={480}
                height={260}
                className="w-full h-56 md:h-64 block retro-canvas"
                aria-label={`${car.name} retro preview`}
              />
              <button
                type="button"
                onClick={() => cycleCar(-1)}
                aria-label="Previous BMW model"
                className="retro-button-secondary absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={() => cycleCar(1)}
                aria-label="Next BMW model"
                className="retro-button-secondary absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={20} />
              </button>
              <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#0b0f16]/90 px-2.5 py-1 border border-[#2d394b]">
                <span
                  className="w-3 h-3 inline-block border border-white/40"
                  style={{ backgroundColor: car.primaryColor }}
                />
                <span className="font-pixel text-[10px] text-[#f4f1ea]">{car.year}</span>
                <span className="text-[#5c6d82]">·</span>
                <span className="font-pixel text-[10px] text-[#0093d0]">{car.chassis}</span>
              </div>
            </div>

            {/* 9 BMW Model Selector Grid */}
            <div className="grid grid-cols-3 gap-2" role="listbox" aria-label="BMW Models">
              {BMW_CARS.map((model) => {
                const active = model.id === selectedCarId;
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => onSelectCar(model.id)}
                    className={`p-2 text-left cursor-pointer border-2 transition-colors ${
                      active
                        ? 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                        : 'bg-[#101620] border-[#253042] text-[#8f9fb5] hover:border-[#495a73]'
                    }`}
                  >
                    <div
                      className="h-2 w-full mb-1.5"
                      style={{ backgroundColor: model.primaryColor }}
                    />
                    <div className="font-pixel text-[9px] leading-tight truncate">
                      {model.shortName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Specs & Track Selection */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-xl md:text-2xl text-[#f4f1ea]">{car.name}</h3>
                <p className="font-pixel text-[10px] text-[#9eb0c7] mt-0.5">
                  {car.engine} · {car.exhaustCount}x Exhaust · Rear-Wheel Drive
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2 border-t border-[#232d3c]">
                <StatBar label="SPEED" value={car.stats.speed} />
                <StatBar label="ACCEL" value={car.stats.accel} />
                <StatBar label="HANDLING" value={car.stats.handling} />
                <StatBar label="DRIFT" value={car.stats.drift} />
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-3 border-t border-[#232d3c]">
              <div>
                <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                  COUNTRY ROAD
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {COUNTRY_ROADS.map((c) => {
                    const active = c.id === selectedCountry;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCountry(c.id)}
                        className={`overflow-hidden border-2 text-center cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#192333] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5] hover:border-[#495a73]'
                        }`}
                        style={{ borderColor: active ? c.accent : undefined }}
                      >
                        <div className="flex h-1.5 w-full">
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[0] }} />
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[1] }} />
                          <span className="flex-1" style={{ backgroundColor: c.flagColors[2] }} />
                        </div>
                        <div className="py-1.5 font-pixel text-[9px]">{c.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['race', 'traffic'] as TrafficMode[]).map((tm) => (
                  <button
                    key={tm}
                    type="button"
                    onClick={() => onSelectTrafficMode(tm)}
                    className={`py-1.5 font-pixel text-[9px] border-2 cursor-pointer ${
                      trafficMode === tm
                        ? tm === 'traffic'
                          ? 'bg-[#332208] border-[#f59e0b] text-[#fde68a]'
                          : 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                        : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                    }`}
                  >
                    {tm === 'traffic' ? 'TRAFFIC ON' : 'RACE ONLY'}
                  </button>
                ))}
              </div>

              <div>
                <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-2">
                  CIRCUIT
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {TRACKS.map((track) => {
                    const active = track.id === selectedTrackId;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onSelectTrack(track.id)}
                        className={`p-2 text-left border-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#192333] border-[#d9252a] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#9eb0c7] hover:border-[#495a73]'
                        }`}
                      >
                        <div className="font-pixel text-[9px] truncate">{track.name}</div>
                        <div className="text-[10px] text-[#7a8ca3] mt-0.5">
                          {track.difficulty}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="font-pixel text-[10px] text-[#9eb0c7]">LAPS</span>
                  {[1, 2, 3].map((lapCount) => (
                    <button
                      key={lapCount}
                      type="button"
                      onClick={() => onSelectLaps(lapCount)}
                      className={`w-9 h-9 font-pixel text-xs border-2 cursor-pointer ${
                        selectedLaps === lapCount
                          ? 'bg-[#0093d0] text-[#090c11] border-[#59c9f7]'
                          : 'bg-[#101620] text-[#9eb0c7] border-[#253042] hover:border-[#495a73]'
                      }`}
                    >
                      {lapCount}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-start="true"
                  onClick={onStartRace}
                  className="retro-button-primary px-5 py-2.5 text-sm font-pixel flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Flag size={15} />
                  Race Now
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
