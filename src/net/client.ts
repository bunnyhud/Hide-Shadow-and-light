import { computeProximityAudio, countOccludingWalls } from '../shared/collision';
import type {
  ClientMessage,
  HidingSpotKind,
  PlayerSkin,
  PlayerState,
  RoomListItem,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  VoiceMode,
} from '../shared/types';

export interface NetworkCallbacks {
  onWelcome: (playerId: string, rooms: RoomListItem[]) => void;
  onRoomList: (rooms: RoomListItem[]) => void;
  onRoomJoined: (room: RoomSnapshot, youId: string) => void;
  onRoomState: (room: RoomSnapshot) => void;
  onError: (message: string) => void;
  onCaught: (seekerName: string, hiderName: string, isYouCaught: boolean) => void;
  onPhaseChange: (phase: RoomSnapshot['phase'], timeLeft: number) => void;
  onSpotAdded: () => void;
  onChat: (msg: RoomSnapshot['chat'][number]) => void;
  onConnectionChange: (connected: boolean) => void;
  onSignal: (fromId: string, signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) => void;
}

export class NetworkClient {
  private ws: WebSocket | null = null;
  private callbacks: NetworkCallbacks;
  private shouldReconnect = true;
  private reconnectTimer = 0;
  private youId = '';

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    this.shouldReconnect = true;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.callbacks.onConnectionChange(true);
    };

    this.ws.onmessage = (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'welcome':
          this.youId = msg.playerId;
          this.callbacks.onWelcome(msg.playerId, msg.rooms);
          break;
        case 'room:list':
          this.callbacks.onRoomList(msg.rooms);
          break;
        case 'room:joined':
          this.youId = msg.youId;
          this.callbacks.onRoomJoined(msg.room, msg.youId);
          break;
        case 'room:state':
          this.callbacks.onRoomState(msg.room);
          break;
        case 'room:error':
          this.callbacks.onError(msg.message);
          break;
        case 'event:caught':
          this.callbacks.onCaught(msg.seekerName, msg.hiderName, msg.hiderId === this.youId);
          break;
        case 'event:phase':
          this.callbacks.onPhaseChange(msg.phase, msg.phaseTimeLeft);
          break;
        case 'event:spot_added':
          this.callbacks.onSpotAdded();
          break;
        case 'event:chat':
          this.callbacks.onChat(msg.message);
          break;
        case 'rtc:signal':
          this.callbacks.onSignal(msg.fromId, msg.signal);
          break;
      }
    };

    this.ws.onclose = () => {
      this.callbacks.onConnectionChange(false);
      if (this.shouldReconnect) this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private scheduleReconnect(): void {
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      if (this.shouldReconnect) this.connect();
    }, 1800);
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(playerName: string, skin: PlayerSkin, roomName?: string, settings?: Partial<RoomSettings>): void {
    this.send({ type: 'room:create', playerName, skin, roomName, settings });
  }

  public joinRoom(code: string, playerName: string, skin: PlayerSkin): void {
    this.send({ type: 'room:join', code, playerName, skin });
  }

  public placeSpot(kind: HidingSpotKind, x: number, z: number, yaw: number, color: string): void {
    this.send({ type: 'spot:place', kind, x, z, yaw, color });
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    window.clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}

interface RemotePeer {
  pc: RTCPeerConnection;
  gain: GainNode | null;
  filter: BiquadFilterNode | null;
  panner: PannerNode | null;
  audioEl: HTMLAudioElement;
}

/**
 * Real WebRTC mesh voice chat with Web Audio API 3D spatial proximity attenuation
 * and wall-occlusion low-pass filtering.
 */
export class ProximityVoiceManager {
  private net: NetworkClient;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));
  private peers = new Map<string, RemotePeer>();
  private micEnabled = false;
  private outputVolume = 0.9;
  private voiceMode: VoiceMode = 'proximity';
  private youId = '';
  public isSpeaking = false;
  public micLevel = 0;
  public statusText = 'Микрофон выкл.';

  constructor(net: NetworkClient) {
    this.net = net;
  }

  public setYouId(id: string): void {
    this.youId = id;
  }

  public setMode(mode: VoiceMode): void {
    this.voiceMode = mode;
  }

  public setVolume(vol: number): void {
    this.outputVolume = Math.max(0, Math.min(1.5, vol));
  }

  public async toggleMic(): Promise<boolean> {
    if (this.micEnabled && this.localStream) {
      this.micEnabled = false;
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      this.isSpeaking = false;
      this.statusText = 'Микрофон выкл.';
      return false;
    }

    if (!this.localStream) {
      if (!navigator.mediaDevices?.getUserMedia) {
        this.statusText = 'Браузер не поддерживает микрофон';
        return false;
      }
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        this.initAnalyser(this.localStream);
        // Attach tracks to any existing peers
        for (const peer of this.peers.values()) {
          this.localStream.getTracks().forEach((track) => {
            peer.pc.addTrack(track, this.localStream!);
          });
        }
      } catch {
        this.statusText = 'Нет доступа к микрофону';
        return false;
      }
    }

    this.micEnabled = true;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = true;
    });
    this.statusText = 'Микрофон активен';
    return true;
  }

  private initAnalyser(stream: MediaStream): void {
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.audioCtx) this.audioCtx = new Ctor();
      if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
      const src = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      src.connect(this.analyser);
    } catch {
      // Ignore analyser error
    }
  }

  public syncPeers(players: PlayerState[]): void {
    if (!this.youId) return;
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.youId || p.isBot) continue;
      activeIds.add(p.id);
      if (!this.peers.has(p.id)) {
        const isInitiator = this.youId < p.id;
        this.createPeer(p.id, isInitiator);
      }
    }
    for (const [id, peer] of this.peers.entries()) {
      if (!activeIds.has(id)) {
        peer.pc.close();
        peer.audioEl.remove();
        this.peers.delete(id);
      }
    }
  }

  private createPeer(peerId: string, initiator: boolean): RemotePeer {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    const peer: RemotePeer = { pc, gain: null, filter: null, panner: null, audioEl };
    this.peers.set(peerId, peer);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.net.send({ type: 'rtc:signal', toId: peerId, signal: { candidate: ev.candidate.toJSON() } });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      try {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!this.audioCtx) this.audioCtx = new Ctor();
        const src = this.audioCtx.createMediaStreamSource(stream);
        const filter = this.audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 18000;
        const panner = this.audioCtx.createPanner();
        panner.panningModel = 'equalpower';
        panner.distanceModel = 'linear';
        panner.maxDistance = 60;
        const gain = this.audioCtx.createGain();
        gain.gain.value = this.outputVolume;
        src.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(this.audioCtx.destination);
        audioEl.muted = true; // Route through Web Audio graph instead of duplicate direct playback
        peer.filter = filter;
        peer.panner = panner;
        peer.gain = gain;
      } catch {
        audioEl.muted = false;
      }
    };

    if (initiator) {
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          if (pc.localDescription) {
            this.net.send({ type: 'rtc:signal', toId: peerId, signal: { sdp: pc.localDescription.toJSON() } });
          }
        })
        .catch(() => {});
    }

    return peer;
  }

  public async handleSignal(
    fromId: string,
    signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit },
  ): Promise<void> {
    let peer = this.peers.get(fromId);
    if (!peer) {
      peer = this.createPeer(fromId, false);
    }
    try {
      if (signal.sdp) {
        await peer.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          if (peer.pc.localDescription) {
            this.net.send({ type: 'rtc:signal', toId: fromId, signal: { sdp: peer.pc.localDescription.toJSON() } });
          }
        }
      } else if (signal.candidate) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      // Ignore signaling race errors
    }
  }

  /**
   * Update local speaking detection and spatialize all remote peer audio streams.
   */
  public updateSpatialAudio(
    you: PlayerState | null,
    players: PlayerState[],
    proximityRadius: number,
  ): void {
    if (this.micEnabled && this.analyser) {
      this.analyser.getByteFrequencyData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) sum += this.analyserData[i];
      const avg = sum / this.analyserData.length / 255;
      this.micLevel = avg;
      this.isSpeaking = avg > 0.06;
    } else {
      this.micLevel = 0;
      this.isSpeaking = false;
    }

    if (!you || !this.audioCtx) return;

    const listener = this.audioCtx.listener;
    const fx = -Math.sin(you.yaw);
    const fz = -Math.cos(you.yaw);
    if (listener.positionX) {
      listener.positionX.value = you.x;
      listener.positionY.value = 1.6;
      listener.positionZ.value = you.z;
      listener.forwardX.value = fx;
      listener.forwardY.value = 0;
      listener.forwardZ.value = fz;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }

    for (const [peerId, peer] of this.peers.entries()) {
      const remote = players.find((p) => p.id === peerId);
      if (!remote || !peer.gain || !peer.filter || !peer.panner) continue;

      if (this.voiceMode === 'global') {
        peer.gain.gain.value = this.outputVolume;
        peer.filter.frequency.value = 18000;
      } else {
        const dist = Math.hypot(remote.x - you.x, remote.z - you.z);
        const walls = countOccludingWalls(you.x, you.z, remote.x, remote.z);
        const { gain, cutoffHz } = computeProximityAudio(dist, proximityRadius, walls);
        peer.gain.gain.value = gain * this.outputVolume;
        peer.filter.frequency.value = cutoffHz;
        if (peer.panner.positionX) {
          peer.panner.positionX.value = remote.x;
          peer.panner.positionY.value = 1.6;
          peer.panner.positionZ.value = remote.z;
        }
      }
    }
  }

  public dispose(): void {
    for (const peer of this.peers.values()) {
      peer.pc.close();
      peer.audioEl.remove();
    }
    this.peers.clear();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}
