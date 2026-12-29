import { AlertTriangle, Trophy } from 'lucide-react';
import { getBmwCar } from '../game/cars';
import { formatOrdinal, formatRaceTime } from '../game/physics';
import { PlayMode, StandingEntry, TrafficMode } from '../game/types';

interface ResultsModalProps {
  standings: StandingEntry[];
  youId: string;
  trackName: string;
  countryLabel?: string;
  trafficMode?: TrafficMode;
  playMode: PlayMode;
  dragDistance?: number;
  isMultiplayer: boolean;
  isHost: boolean;
  onRaceAgain: () => void;
  onBackToLobby: () => void;
  onGarage: () => void;
  onTitle: () => void;
}

export function ResultsModal({
  standings,
  youId,
  trackName,
  countryLabel,
  trafficMode = 'race',
  playMode,
  dragDistance = 400,
  isMultiplayer,
  isHost,
  onRaceAgain,
  onBackToLobby,
  onGarage,
  onTitle,
}: ResultsModalProps) {
  const localEntry = standings.find((s) => s.id === youId) ?? standings[0];
  const crashedOffRoad = Boolean(localEntry?.crashed);
  const won = !crashedOffRoad && localEntry?.position === 1;
  const podium = !crashedOffRoad && (localEntry?.position ?? 6) <= 3;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070a0f]/86 overflow-y-auto">
      <div className="retro-panel w-full max-w-2xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#232d3c] pb-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-12 h-12 flex items-center justify-center border-2"
              style={{
                backgroundColor: crashedOffRoad
                  ? '#361215'
                  : won
                  ? '#3b2b0a'
                  : podium
                  ? '#16273b'
                  : '#1b222e',
                borderColor: crashedOffRoad
                  ? '#d9252a'
                  : won
                  ? '#f59e0b'
                  : podium
                  ? '#0093d0'
                  : '#435166',
              }}
            >
              {crashedOffRoad ? (
                <AlertTriangle size={24} color="#ff6b6e" />
              ) : (
                <Trophy
                  size={24}
                  color={won ? '#f59e0b' : podium ? '#59c9f7' : '#9eb0c7'}
                />
              )}
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl text-[#f4f1ea]" data-testid="results-heading">
                {crashedOffRoad
                  ? 'Off Road — Game Over'
                  : won
                  ? playMode === 'drag'
                    ? 'Drag Strip Victory'
                    : 'Checkered Flag Victory'
                  : `Finished ${formatOrdinal(localEntry?.position ?? 1)}`}
              </h2>
              <p className="font-pixel text-[10px] text-[#9eb0c7] mt-1">
                {crashedOffRoad
                  ? `${trackName} · Left Track On Lap ${localEntry?.lap ?? 1}`
                  : playMode === 'drag'
                  ? `${countryLabel ? `${countryLabel} · ` : ''}Munich Drag Strip · ${dragDistance}m${trafficMode === 'traffic' ? ' · Traffic' : ''}`
                  : `${countryLabel ? `${countryLabel} · ` : ''}${trackName}${trafficMode === 'traffic' ? ' · Traffic Mode' : ' · Official Classification'}`}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="font-pixel text-[10px] text-[#8f9fb5] border-b border-[#283344]">
                <th className="py-2 pr-2">POS</th>
                <th className="py-2 px-2">DRIVER</th>
                <th className="py-2 px-2 hidden sm:table-cell">BMW</th>
                {playMode === 'cops' && (
                  <th className="py-2 px-2 text-right">SCORE</th>
                )}
                <th className="py-2 px-2 text-right">TIME / STATUS</th>
                <th className="py-2 pl-2 text-right hidden sm:table-cell">
                  {playMode === 'drag' ? 'ELAPSED' : 'BEST LAP'}
                </th>
              </tr>
            </thead>
            <tbody>
              {standings.map((entry) => {
                const car = getBmwCar(entry.carId);
                const isSelf = entry.id === youId;
                return (
                  <tr
                    key={entry.id}
                    className={`border-b border-[#1c2431] ${
                      isSelf ? 'bg-[#172335] text-[#f4f1ea]' : 'text-[#cfd8e3]'
                    }`}
                  >
                    <td className="py-2.5 pr-2 font-pixel text-xs tabular-nums">
                      <span
                        style={{
                          color: entry.crashed
                            ? '#ff6b6e'
                            : entry.position === 1
                            ? '#f59e0b'
                            : entry.position === 2
                            ? '#d8dee6'
                            : entry.position === 3
                            ? '#e07a5f'
                            : '#9eb0c7',
                        }}
                      >
                        {entry.crashed ? 'DNF' : formatOrdinal(entry.position)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-pixel text-[11px] whitespace-nowrap">
                      {entry.name} {isSelf ? '(YOU)' : entry.isAi ? '· AI' : ''}
                      {playMode === 'cops' && entry.isCop ? (
                        <span className="ml-1.5 text-[9px] text-[#60a5fa]">COP</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-[#9eb0c7] hidden sm:table-cell whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block w-2.5 h-2.5 border border-white/30"
                          style={{ backgroundColor: car.primaryColor }}
                        />
                        {car.shortName}
                      </span>
                    </td>
                    {playMode === 'cops' && (
                      <td className="py-2.5 px-2 font-pixel text-[11px] text-right text-[#fde68a] tabular-nums whitespace-nowrap">
                        {entry.score ?? 0}
                        {(entry.busts ?? 0) > 0 ? ` (${entry.busts})` : ''}
                      </td>
                    )}
                    <td className="py-2.5 px-2 font-pixel text-[11px] text-right tabular-nums whitespace-nowrap">
                      {entry.crashed ? (
                        <span className="text-[#ff6b6e]">OFF ROAD</span>
                      ) : entry.position === 1 && entry.finishTimeMs !== null ? (
                        formatRaceTime(entry.finishTimeMs)
                      ) : entry.finished && entry.finishTimeMs !== null ? (
                        `+${(entry.gapMs / 1000).toFixed(1)}s`
                      ) : (
                        'RACING'
                      )}
                    </td>
                    <td className="py-2.5 pl-2 font-pixel text-[11px] text-right text-[#9eb0c7] tabular-nums hidden sm:table-cell">
                      {entry.bestLapMs !== null ? formatRaceTime(entry.bestLapMs) : '--:--.-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onTitle}
            className="retro-button-secondary px-4 py-2.5 text-xs font-pixel cursor-pointer"
          >
            Title
          </button>
          {isMultiplayer ? (
            <>
              <button
                type="button"
                onClick={onBackToLobby}
                className="retro-button-secondary px-4 py-2.5 text-xs font-pixel cursor-pointer"
              >
                Lobby
              </button>
              {isHost && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRaceAgain}
                  className="retro-button-primary px-5 py-2.5 text-xs font-pixel cursor-pointer"
                >
                  Rematch
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onGarage}
                className="retro-button-secondary px-4 py-2.5 text-xs font-pixel cursor-pointer"
              >
                Garage
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRaceAgain}
                className="retro-button-primary px-5 py-2.5 text-xs font-pixel cursor-pointer"
              >
                {crashedOffRoad ? 'Try Again' : 'Race Again'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
