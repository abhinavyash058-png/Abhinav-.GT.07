import {
  BmwModelId,
  ClientMessage,
  ControlInput,
  CountryRoadId,
  PlayerRole,
  PlayMode,
  ServerMessage,
  TrackId,
  TrafficMode,
} from './types';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface MultiplayerCallbacks {
  onStatusChange?: (status: ConnectionStatus) => void;
  onMessage?: (msg: ServerMessage) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private callbacks: MultiplayerCallbacks;
  private shouldReconnect = false;
  private reconnectTimer: number | null = null;
  private reconnectDelayMs = 800;
  private pendingQueue: string[] = [];

  constructor(callbacks: MultiplayerCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  public connect() {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.shouldReconnect = true;
    this.setStatus('connecting');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectDelayMs = 800;
        this.setStatus('connected');
        while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = this.pendingQueue.shift();
          if (item) ws.send(item);
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          this.callbacks.onMessage?.(msg);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.ws = null;
        this.setStatus('disconnected');
        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // close event will follow
      };
    } catch {
      this.setStatus('disconnected');
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectDelayMs = Math.min(5000, this.reconnectDelayMs * 1.5);
      if (this.shouldReconnect) {
        this.connect();
      }
    }, this.reconnectDelayMs);
  }

  public disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.pendingQueue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private send(msg: ClientMessage) {
    const encoded = JSON.stringify(msg);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(encoded);
    } else if (msg.type !== 'input:send') {
      // Queue non-input room commands during handshake
      this.pendingQueue.push(encoded);
      this.connect();
    }
  }

  public createRoom(
    name: string,
    carId: BmwModelId,
    trackId?: TrackId,
    laps?: number,
    playMode?: PlayMode,
    role?: PlayerRole,
    dragDistance?: number,
    country?: CountryRoadId,
    trafficMode?: TrafficMode
  ) {
    this.send({
      type: 'room:create',
      name,
      carId,
      trackId,
      laps,
      playMode,
      role,
      dragDistance,
      country,
      trafficMode,
    });
  }

  public joinRoom(code: string, name: string, carId: BmwModelId, role?: PlayerRole) {
    this.send({ type: 'room:join', code, name, carId, role });
  }

  public leaveRoom() {
    this.send({ type: 'room:leave' });
  }

  public updateProfile(name?: string, carId?: BmwModelId, role?: PlayerRole) {
    this.send({ type: 'room:update_profile', name, carId, role });
  }

  public updateSettings(settings: {
    trackId?: TrackId;
    laps?: number;
    fillWithAi?: boolean;
    playMode?: PlayMode;
    dragDistance?: number;
    country?: CountryRoadId;
    trafficMode?: TrafficMode;
  }) {
    this.send({ type: 'room:update_settings', ...settings });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'room:set_ready', ready });
  }

  public startRace() {
    this.send({ type: 'room:start' });
  }

  public rematch() {
    this.send({ type: 'room:rematch' });
  }

  public sendInput(seq: number, input: ControlInput) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'input:send', seq, input }));
    }
  }
}
