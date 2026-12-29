import { useState } from 'react';
import { Check, Copy, Play, Shield, Users } from 'lucide-react';
import { BMW_CARS, getBmwCar } from '../game/cars';
import { ConnectionStatus } from '../game/multiplayer';
import { getTrack, TRACKS } from '../game/tracks';
import {
  BmwModelId,
  COUNTRY_ROADS,
  CountryRoadId,
  PlayerRole,
  PlayMode,
  PublicRoomInfo,
  RoomSnapshot,
  TrackId,
  TrafficMode,
} from '../game/types';

interface LobbyPanelProps {
  connectionStatus: ConnectionStatus;
  room: RoomSnapshot | null;
  youId: string | null;
  driverName: string;
  selectedCarId: BmwModelId;
  playMode: PlayMode;
  dragDistance: number;
  countryRoad: CountryRoadId;
  trafficMode: TrafficMode;
  playerRole: PlayerRole;
  publicRooms: PublicRoomInfo[];
  errorMessage: string | null;
  initialJoinCode: string;
  onChangeName: (name: string) => void;
  onSelectCar: (carId: BmwModelId) => void;
  onChangePlayMode: (playMode: PlayMode) => void;
  onChangeDragDistance: (distanceM: number) => void;
  onChangeCountry: (country: CountryRoadId) => void;
  onChangeTrafficMode: (mode: TrafficMode) => void;
  onChangeRole: (role: PlayerRole) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (settings: {
    trackId?: TrackId;
    laps?: number;
    fillWithAi?: boolean;
    playMode?: PlayMode;
    dragDistance?: number;
    country?: CountryRoadId;
    trafficMode?: TrafficMode;
  }) => void;
  onToggleReady: (ready: boolean) => void;
  onStartRace: () => void;
  onBack: () => void;
}

export function LobbyPanel({
  connectionStatus,
  room,
  youId,
  driverName,
  selectedCarId,
  playMode,
  dragDistance,
  countryRoad,
  trafficMode,
  playerRole,
  publicRooms,
  errorMessage,
  initialJoinCode,
  onChangeName,
  onSelectCar,
  onChangePlayMode,
  onChangeDragDistance,
  onChangeCountry,
  onChangeTrafficMode,
  onChangeRole,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateSettings,
  onToggleReady,
  onStartRace,
  onBack,
}: LobbyPanelProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(room && youId && room.hostId === youId);
  const yourPlayer = room?.players.find((p) => p.id === youId);

  const copyInviteLink = async () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked in sandbox
    }
  };

  const statusLabel =
    connectionStatus === 'connected'
      ? 'Connected'
      : connectionStatus === 'connecting'
      ? 'Connecting...'
      : 'Offline';

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 md:p-6 bg-[#080b10]/88 overflow-y-auto">
      <div className="retro-panel w-full max-w-4xl p-5 md:p-7 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#232d3c] pb-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl md:text-3xl tracking-tight text-[#f4f1ea]">
                Multiplayer Paddock
              </h2>
              <span
                className={`font-pixel text-[10px] flex items-center gap-1.5 ${
                  connectionStatus === 'connected'
                    ? 'text-[#39d98a]'
                    : connectionStatus === 'connecting'
                    ? 'text-[#f59e0b]'
                    : 'text-[#d9252a]'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{
                    backgroundColor:
                      connectionStatus === 'connected'
                        ? '#39d98a'
                        : connectionStatus === 'connecting'
                        ? '#f59e0b'
                        : '#d9252a',
                  }}
                />
                {statusLabel}
              </span>
            </div>
            <p className="font-pixel text-[10px] text-[#9eb0c7] mt-1">
              Up to 6 BMW Drivers · Real-Time Server Sync
            </p>
          </div>
          <button
            type="button"
            onClick={room ? onLeaveRoom : onBack}
            className="retro-button-secondary px-4 py-2 text-xs font-pixel cursor-pointer whitespace-nowrap"
          >
            {room ? 'Leave Room' : 'Back'}
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="border-2 border-[#d9252a] bg-[#361215] px-4 py-2.5 font-pixel text-[11px] text-[#ff9ea1]"
          >
            {errorMessage}
          </div>
        )}

        {!room ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Profile & BMW Selection */}
            <div className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="driver-name-input"
                  className="font-pixel text-[10px] text-[#9eb0c7] block mb-2"
                >
                  Driver Name
                </label>
                <input
                  id="driver-name-input"
                  type="text"
                  maxLength={14}
                  value={driverName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="ENTER NAME"
                  className="w-full bg-[#0c1118] border-2 border-[#2c384b] focus:border-[#0093d0] focus:outline-none px-3.5 py-2.5 text-sm font-pixel text-[#f4f1ea] tracking-wider uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                    Game Mode
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['race', 'cops', 'drag'] as PlayMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangePlayMode(m)}
                        className={`py-2 font-pixel text-[8px] border-2 cursor-pointer ${
                          playMode === m
                            ? m === 'cops'
                              ? 'bg-[#132645] border-[#3b82f6] text-[#93c5fd]'
                              : m === 'drag'
                              ? 'bg-[#3b1f0a] border-[#f97316] text-[#fed7aa]'
                              : 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                        }`}
                      >
                        {m === 'cops' ? 'COPS' : m === 'drag' ? 'DRAG' : 'RACE'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                    Your Role
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['racer', 'cop'] as PlayerRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onChangeRole(r)}
                        className={`py-2 font-pixel text-[9px] border-2 cursor-pointer flex items-center justify-center gap-1 ${
                          playerRole === r
                            ? r === 'cop'
                              ? 'bg-[#132645] border-[#3b82f6] text-[#93c5fd]'
                              : 'bg-[#36260d] border-[#f59e0b] text-[#fde68a]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                        }`}
                      >
                        {r === 'cop' && <Shield size={11} />}
                        {r === 'cop' ? 'COP' : 'RACER'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {playMode === 'drag' && (
                <div className="bg-[#231409] border-2 border-[#f97316]/60 p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-pixel text-[9px] text-[#fed7aa]">Drag Distance</span>
                    <span className="font-pixel text-[10px] text-[#fb923c] tabular-nums">
                      {dragDistance}M
                    </span>
                  </div>
                  <input
                    type="range"
                    min={400}
                    max={1500}
                    step={50}
                    value={dragDistance}
                    onChange={(e) => onChangeDragDistance(Number(e.target.value))}
                    className="w-full accent-[#f97316] cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {[400, 800, 1200, 1500].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onChangeDragDistance(d)}
                        className={`py-1 font-pixel text-[8px] border cursor-pointer ${
                          dragDistance === d
                            ? 'bg-[#52260a] border-[#f97316] text-[#fed7aa]'
                            : 'bg-[#101620] border-[#253042] text-[#9eb0c7]'
                        }`}
                      >
                        {d}M
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                    Country Road
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {COUNTRY_ROADS.map((c) => {
                      const active = countryRoad === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onChangeCountry(c.id)}
                          className={`overflow-hidden border-2 cursor-pointer text-center ${
                            active
                              ? 'bg-[#192333] text-[#f4f1ea]'
                              : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                          }`}
                          style={{ borderColor: active ? c.accent : undefined }}
                        >
                          <div className="flex h-1.5 w-full">
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[0] }} />
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[1] }} />
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[2] }} />
                          </div>
                          <div className="py-1.5 font-pixel text-[8px]">{c.label}</div>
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
                      onClick={() => onChangeTrafficMode(tm)}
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
              </div>

              <div>
                <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-2">
                  Select Your BMW
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {BMW_CARS.map((car) => {
                    const active = car.id === selectedCarId;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => onSelectCar(car.id)}
                        className={`px-3 py-2 text-left border-2 cursor-pointer flex items-center gap-2.5 transition-colors ${
                          active
                            ? 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#9eb0c7] hover:border-[#495a73]'
                        }`}
                      >
                        <span
                          className="w-3 h-5 shrink-0 border border-white/30"
                          style={{ backgroundColor: car.primaryColor }}
                        />
                        <div className="min-w-0">
                          <div className="font-pixel text-[10px] truncate">{car.shortName}</div>
                          <div className="text-[10px] text-[#7e91a9]">{car.year}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Online Rooms, Create or Join Actions */}
            <div className="flex flex-col justify-between gap-4 md:border-l-2 md:border-[#232d3c] md:pl-6">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg text-[#f4f1ea]">Live Online Rooms</h3>
                  <span className="font-pixel text-[10px] text-[#39d98a] tabular-nums">
                    {publicRooms.length} {publicRooms.length === 1 ? 'OPEN' : 'ACTIVE'}
                  </span>
                </div>
                {publicRooms.length === 0 ? (
                  <div className="bg-[#0c1118] border-2 border-[#232d3c] px-3.5 py-4 text-center">
                    <p className="font-pixel text-[10px] text-[#8f9fb5]">
                      No open rooms yet on this Wi-Fi / server.
                    </p>
                    <p className="text-[11px] text-[#6d7f96] mt-1">
                      Create one below and others will see it instantly.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[168px] overflow-y-auto pr-1" data-testid="live-rooms-list">
                    {publicRooms.map((r) => {
                      const full = r.playerCount >= r.maxPlayers;
                      const busy = r.phase === 'racing' || r.phase === 'countdown';
                      const trackName = getTrack(r.trackId).name;
                      return (
                        <div
                          key={r.code}
                          className="bg-[#0c1118] border-2 border-[#253042] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-pixel text-[11px] text-[#f59e0b]">
                                {r.code}
                              </span>
                              <span className="font-pixel text-[9px] text-[#cfd8e3] truncate">
                                {r.hostName}
                              </span>
                              <span
                                className={`font-pixel text-[8px] ${
                                  r.playMode === 'cops'
                                    ? 'text-[#60a5fa]'
                                    : r.playMode === 'drag'
                                    ? 'text-[#fb923c]'
                                    : 'text-[#9eb0c7]'
                                }`}
                              >
                                {r.playMode === 'cops'
                                  ? 'COPS'
                                  : r.playMode === 'drag'
                                  ? `DRAG ${r.dragDistance ?? 400}M`
                                  : 'RACE'}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#7e91a9] truncate">
                              {(r.country ?? 'india').toUpperCase()} · {r.trafficMode === 'traffic' ? 'TRAFFIC' : trackName} · {r.playerCount}/{r.maxPlayers} ·{' '}
                              {busy ? 'RACING' : 'OPEN'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={full || busy}
                            onClick={() => onJoinRoom(r.code)}
                            className="retro-button-blue px-3 py-1.5 text-[10px] font-pixel cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            Join
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 pt-3 border-t border-[#232d3c]">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="retro-button-primary px-5 py-3 text-sm font-pixel flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users size={16} />
                  Create {playMode === 'cops' ? 'Cops Chase' : playMode === 'drag' ? 'Drag Race' : 'Race'} Room
                </button>
              </div>

              <div className="flex flex-col gap-2 pt-3 border-t border-[#232d3c]">
                <span className="font-pixel text-[10px] text-[#9eb0c7]">
                  Or Join With Room Code
                </span>
                <div className="flex gap-2">
                  <label htmlFor="room-code-input" className="sr-only">
                    Room code
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="E30M"
                    className="flex-1 bg-[#0c1118] border-2 border-[#2c384b] focus:border-[#0093d0] focus:outline-none px-3 py-2 text-base font-pixel text-[#f59e0b] tracking-widest uppercase text-center"
                  />
                  <button
                    type="button"
                    disabled={joinCode.trim().length < 4}
                    onClick={() => onJoinRoom(joinCode.trim())}
                    className="retro-button-secondary px-4 py-2 text-xs font-pixel cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Room Code & Roster */}
            <div className="md:col-span-7 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4 bg-[#0b1017] border-2 border-[#2a3648] p-4">
                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block">
                    Room Code
                  </span>
                  <span
                    className="font-pixel text-2xl md:text-3xl text-[#f59e0b] tracking-[0.22em]"
                    data-testid="room-code-value"
                  >
                    {room.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="retro-button-secondary px-3.5 py-2 text-[11px] font-pixel flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              <div>
                <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-2">
                  Grid ({room.players.length}/6 Humans{room.fillWithAi ? ' · AI Rivals ON' : ''})
                </span>
                <div className="flex flex-col gap-2">
                  {room.players.map((p) => {
                    const car = getBmwCar(p.carId);
                    const isSelf = p.id === youId;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 border-2 ${
                          isSelf
                            ? 'bg-[#172233] border-[#0093d0]'
                            : 'bg-[#101620] border-[#253042]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3.5 h-6 shrink-0 border border-white/40"
                            style={{ backgroundColor: car.primaryColor }}
                          />
                          <div className="min-w-0">
                            <div className="font-pixel text-xs text-[#f4f1ea] truncate flex items-center gap-1.5">
                              <span>
                                {p.name} {isSelf ? '(YOU)' : ''}
                              </span>
                              {room.playMode === 'cops' && p.role === 'cop' && (
                                <span className="text-[9px] text-[#60a5fa]">COP</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#9eb0c7] truncate">
                              {car.name}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`font-pixel text-[10px] whitespace-nowrap ${
                            p.isHost
                              ? 'text-[#f59e0b]'
                              : p.ready
                              ? 'text-[#39d98a]'
                              : 'text-[#8f9fb5]'
                          }`}
                        >
                          {p.isHost ? 'HOST' : p.ready ? 'READY' : 'WAITING'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Settings & Start / Ready */}
            <div className="md:col-span-5 flex flex-col justify-between gap-4 md:border-l-2 md:border-[#232d3c] md:pl-5">
              <div className="flex flex-col gap-4">
                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-2">
                    Your BMW
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BMW_CARS.map((car) => (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => onSelectCar(car.id)}
                        className={`px-2 py-1.5 font-pixel text-[9px] border-2 cursor-pointer truncate ${
                          selectedCarId === car.id
                            ? 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                        }`}
                      >
                        {car.shortName}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-2">
                    Circuit {isHost ? '' : '(Host Controls)'}
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {TRACKS.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ trackId: track.id })}
                        className={`px-3 py-2 text-left font-pixel text-[10px] border-2 flex justify-between items-center ${
                          room.trackId === track.id
                            ? 'bg-[#192333] border-[#d9252a] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                        } ${isHost ? 'cursor-pointer' : 'opacity-75 cursor-default'}`}
                      >
                        <span>{track.name}</span>
                        <span className="text-[9px] text-[#7a8ca3]">{track.difficulty}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                      Mode {isHost ? '' : '(Host)'}
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['race', 'cops', 'drag'] as PlayMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ playMode: m })}
                          className={`py-1.5 font-pixel text-[8px] border-2 ${
                            room.playMode === m
                              ? m === 'cops'
                                ? 'bg-[#132645] border-[#3b82f6] text-[#93c5fd]'
                                : m === 'drag'
                                ? 'bg-[#3b1f0a] border-[#f97316] text-[#fed7aa]'
                                : 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                              : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                          } ${isHost ? 'cursor-pointer' : 'opacity-75 cursor-default'}`}
                        >
                          {m === 'cops' ? 'COPS' : m === 'drag' ? 'DRAG' : 'RACE'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                      Your Role
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(['racer', 'cop'] as PlayerRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onChangeRole(r)}
                          className={`py-1.5 font-pixel text-[9px] border-2 cursor-pointer ${
                            playerRole === r
                              ? r === 'cop'
                                ? 'bg-[#132645] border-[#3b82f6] text-[#93c5fd]'
                                : 'bg-[#36260d] border-[#f59e0b] text-[#fde68a]'
                              : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                          }`}
                        >
                          {r === 'cop' ? 'COP' : 'RACER'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {room.playMode === 'drag' && (
                  <div className="bg-[#231409] border-2 border-[#f97316]/60 p-2 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-pixel text-[9px] text-[#fed7aa]">
                        Distance {isHost ? '' : '(Host)'}
                      </span>
                      <span className="font-pixel text-[10px] text-[#fb923c] tabular-nums">
                        {room.dragDistance ?? dragDistance}M
                      </span>
                    </div>
                    <input
                      type="range"
                      min={400}
                      max={1500}
                      step={50}
                      disabled={!isHost}
                      value={room.dragDistance ?? dragDistance}
                      onChange={(e) => onUpdateSettings({ dragDistance: Number(e.target.value) })}
                      className="w-full accent-[#f97316] disabled:opacity-60"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {[400, 800, 1200, 1500].map((d) => (
                        <button
                          key={d}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ dragDistance: d })}
                          className={`py-1 font-pixel text-[8px] border ${
                            (room.dragDistance ?? dragDistance) === d
                              ? 'bg-[#52260a] border-[#f97316] text-[#fed7aa]'
                              : 'bg-[#101620] border-[#253042] text-[#9eb0c7]'
                          } ${isHost ? 'cursor-pointer' : 'opacity-65 cursor-default'}`}
                        >
                          {d}M
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <span className="font-pixel text-[10px] text-[#9eb0c7] block mb-1.5">
                    Country Road {isHost ? '' : '(Host)'}
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {COUNTRY_ROADS.map((c) => {
                      const active = (room.country ?? countryRoad) === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ country: c.id })}
                          className={`overflow-hidden border-2 text-center ${
                            active
                              ? 'bg-[#192333] text-[#f4f1ea]'
                              : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                          } ${isHost ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
                          style={{ borderColor: active ? c.accent : undefined }}
                        >
                          <div className="flex h-1 w-full">
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[0] }} />
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[1] }} />
                            <span className="flex-1" style={{ backgroundColor: c.flagColors[2] }} />
                          </div>
                          <div className="py-1 font-pixel text-[7px]">{c.shortLabel}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-1 mt-1.5">
                    {(['race', 'traffic'] as TrafficMode[]).map((tm) => (
                      <button
                        key={tm}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ trafficMode: tm })}
                        className={`py-1 font-pixel text-[8px] border-2 ${
                          (room.trafficMode ?? trafficMode) === tm
                            ? tm === 'traffic'
                              ? 'bg-[#332208] border-[#f59e0b] text-[#fde68a]'
                              : 'bg-[#192333] border-[#0093d0] text-[#f4f1ea]'
                            : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                        } ${isHost ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
                      >
                        {tm === 'traffic' ? 'TRAFFIC' : 'RACE'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-pixel text-[10px] text-[#9eb0c7]">LAPS</span>
                    {[1, 2, 3].map((l) => (
                      <button
                        key={l}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ laps: l })}
                        className={`w-8 h-8 font-pixel text-[11px] border-2 ${
                          room.laps === l
                            ? 'bg-[#0093d0] text-[#090c11] border-[#59c9f7]'
                            : 'bg-[#101620] text-[#8f9fb5] border-[#253042]'
                        } ${isHost ? 'cursor-pointer' : 'opacity-75 cursor-default'}`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ fillWithAi: !room.fillWithAi })}
                    className={`px-2.5 py-1.5 font-pixel text-[9px] border-2 ${
                      room.fillWithAi
                        ? 'bg-[#1a3327] border-[#39d98a] text-[#a7f3ce]'
                        : 'bg-[#101620] border-[#253042] text-[#8f9fb5]'
                    } ${isHost ? 'cursor-pointer' : 'opacity-75 cursor-default'}`}
                  >
                    AI Rivals: {room.fillWithAi ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onStartRace}
                  className="retro-button-primary w-full py-3 text-sm font-pixel flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play size={16} />
                  Start Race
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleReady(!yourPlayer?.ready)}
                  className={`w-full py-3 text-sm font-pixel cursor-pointer ${
                    yourPlayer?.ready ? 'retro-button-secondary' : 'retro-button-blue'
                  }`}
                >
                  {yourPlayer?.ready ? 'Cancel Ready' : 'Ready Up'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
