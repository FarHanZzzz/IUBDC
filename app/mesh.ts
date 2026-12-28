export type MeshPeer = {
  peer_id: string;
  uid: string;
  display: string;
  club_role: string;
  room_role: string;
  mic: boolean;
  cam: boolean;
};

export type OutgoingSignal = {
  to: string;
  kind: "offer" | "answer" | "ice";
  sdp: string;
};

export type IncomingSignal = {
  id: number;
  from_peer: string;
  kind: "offer" | "answer" | "ice";
  sdp: string;
};

type PeerConn = {
  pc: RTCPeerConnection;
  stream: MediaStream;
  transceivers: RTCRtpTransceiver[];
  directionMode: "sendrecv" | "sendonly" | "recvonly";
  createdAt: number;
  disconnectedAt: number;
  localDescSent: boolean;
  bufferedLocalIce: string[];
  pendingRemoteIce: RTCIceCandidateInit[];
  makingOffer: boolean;
  localCands: number;
  remoteCands: number;
};

export type MeshStats = {
  total: number;
  connected: number;
  connecting: number;
  failed: number;
  detail: string;
};

const DEFAULT_ICE: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

function isConnHealthy(pc: RTCPeerConnection): boolean {
  return (
    pc.connectionState === "connected" ||
    pc.iceConnectionState === "connected" ||
    pc.iceConnectionState === "completed"
  );
}

function isConnFailed(pc: RTCPeerConnection): boolean {
  return (
    pc.connectionState === "failed" ||
    pc.connectionState === "closed" ||
    pc.iceConnectionState === "failed" ||
    pc.iceConnectionState === "closed"
  );
}

export class RoomMesh {
  private conns = new Map<string, PeerConn>();
  private queue: OutgoingSignal[] = [];
  private ice: RTCIceServer[] = DEFAULT_ICE;
  private closed = false;
  private localStream?: MediaStream;
  private myPeerId = "";
  private peerFirstSeen = new Map<string, number>();
  private earlyRemoteIce = new Map<string, RTCIceCandidateInit[]>();
  private sendFilter: (remotePeerId: string) => boolean = () => true;

  constructor(
    private onChange: () => void,
    private onSignalReady: () => void,
  ) {}

  setIce(ice: RTCIceServer[]) {
    if (Array.isArray(ice) && ice.length) this.ice = ice;
  }

  hasPendingSignals(): boolean {
    return this.queue.length > 0;
  }

  async setSendFilter(fn: (remotePeerId: string) => boolean) {
    this.sendFilter = fn;
    await Promise.all(
      Array.from(this.conns.entries()).map(([pid, c]) =>
        this.attachLocalToConn(pid, c),
      ),
    );
  }

  drainSignals(): OutgoingSignal[] {
    if (!this.queue.length) return [];
    const copy = this.queue.slice(0, 40);
    this.queue = this.queue.slice(copy.length);
    return copy;
  }

  requeueSignals(sigs: OutgoingSignal[]) {
    if (!sigs.length || this.closed) return;
    this.queue = [...sigs, ...this.queue].slice(0, 80);
  }

  private pushSignal(sig: OutgoingSignal) {
    if (this.closed) return;
    if (sig.kind !== "ice") {
      // Replace any unsent stale offer/answer for the same peer, keeping order intact
      this.queue = this.queue.filter(
        (q) => !(q.to === sig.to && q.kind === sig.kind),
      );
    }
    this.queue.push(sig);
    if (this.queue.length > 80) {
      this.queue = this.queue.slice(this.queue.length - 80);
    }
    this.onSignalReady();
  }

  private flushLocalIce(remotePeerId: string, conn: PeerConn) {
    if (!conn.localDescSent || !conn.bufferedLocalIce.length) return;
    const list = conn.bufferedLocalIce.splice(0);
    for (const candStr of list) {
      this.pushSignal({ to: remotePeerId, kind: "ice", sdp: candStr });
    }
  }

  private async attachLocalToConn(remotePeerId: string, conn: PeerConn) {
    if (conn.directionMode === "recvonly") return;
    const allowed = this.sendFilter(remotePeerId);
    const audio = allowed
      ? this.localStream
          ?.getAudioTracks()
          .find((t) => t.readyState === "live") || null
      : null;
    const video = allowed
      ? this.localStream
          ?.getVideoTracks()
          .find((t) => t.readyState === "live") || null
      : null;

    const transceivers =
      conn.transceivers.length > 0
        ? conn.transceivers
        : conn.pc.getTransceivers();

    for (const tr of transceivers) {
      if (tr.direction === "recvonly" || tr.direction === "inactive") continue;
      const kind = tr.receiver?.track?.kind || tr.sender?.track?.kind;
      if (kind !== "audio" && kind !== "video") continue;
      const nextTrack = kind === "audio" ? audio : video;
      // NEVER touch an already-attached live audio track when only camera toggles!
      if (tr.sender.track === nextTrack) continue;
      try {
        await tr.sender.replaceTrack(nextTrack);
      } catch {}
    }
  }

  async setLocalStream(stream?: MediaStream) {
    this.localStream = stream;
    await Promise.all(
      Array.from(this.conns.entries()).map(([pid, c]) =>
        this.attachLocalToConn(pid, c),
      ),
    );
  }

  private makeConn(
    remotePeerId: string,
    directionMode: "sendrecv" | "sendonly" | "recvonly",
  ): PeerConn {
    const existing = this.conns.get(remotePeerId);
    if (existing) {
      try {
        existing.pc.close();
      } catch {}
      this.conns.delete(remotePeerId);
    }
    const pc = new RTCPeerConnection({
      iceServers: this.ice,
      iceCandidatePoolSize: 2,
    });
    const stream = new MediaStream();
    const early = this.earlyRemoteIce.get(remotePeerId) || [];
    this.earlyRemoteIce.delete(remotePeerId);

    const conn: PeerConn = {
      pc,
      stream,
      transceivers: [],
      directionMode,
      createdAt: Date.now(),
      disconnectedAt: 0,
      localDescSent: false,
      bufferedLocalIce: [],
      pendingRemoteIce: early,
      makingOffer: false,
      localCands: 0,
      remoteCands: 0,
    };

    pc.onicecandidate = (e) => {
      if (this.closed || this.conns.get(remotePeerId) !== conn) return;
      if (!e.candidate || !e.candidate.candidate) return;
      try {
        const serialized = JSON.stringify(e.candidate.toJSON());
        conn.localCands++;
        if (conn.localDescSent) {
          this.pushSignal({ to: remotePeerId, kind: "ice", sdp: serialized });
        } else {
          // Hold local ICE until AFTER the offer/answer is queued so ICE never overtakes SDP!
          conn.bufferedLocalIce.push(serialized);
        }
      } catch {}
    };

    pc.ontrack = (e) => {
      if (this.conns.get(remotePeerId) !== conn) return;
      const incomingTrack = e.track;
      if (!stream.getTracks().some((t) => t.id === incomingTrack.id)) {
        stream.addTrack(incomingTrack);
      }
      incomingTrack.onunmute = () => this.onChange();
      incomingTrack.onmute = () => this.onChange();
      incomingTrack.onended = () => {
        try {
          stream.removeTrack(incomingTrack);
        } catch {}
        this.onChange();
      };
      this.onChange();
    };

    const handleState = () => {
      if (this.conns.get(remotePeerId) !== conn) return;
      if (isConnHealthy(pc)) {
        conn.disconnectedAt = 0;
        void this.attachLocalToConn(remotePeerId, conn);
        this.onChange();
        return;
      }
      if (
        pc.connectionState === "disconnected" ||
        pc.iceConnectionState === "disconnected"
      ) {
        if (!conn.disconnectedAt) conn.disconnectedAt = Date.now();
        this.onChange();
        return;
      }
      if (isConnFailed(pc)) {
        try {
          pc.close();
        } catch {}
        if (this.conns.get(remotePeerId) === conn) {
          this.conns.delete(remotePeerId);
        }
        this.onChange();
      }
    };

    pc.onconnectionstatechange = handleState;
    pc.oniceconnectionstatechange = handleState;
    this.conns.set(remotePeerId, conn);
    return conn;
  }

  private async flushPendingRemoteIce(conn: PeerConn) {
    if (!conn.pc.remoteDescription || !conn.pendingRemoteIce.length) return;
    const list = conn.pendingRemoteIce.splice(0);
    for (const cand of list) {
      try {
        await conn.pc.addIceCandidate(cand);
        conn.remoteCands++;
      } catch {}
    }
  }

  private startOffer(remotePeerId: string, mode: "sendrecv" | "sendonly") {
    const conn = this.makeConn(remotePeerId, mode);
    conn.makingOffer = true;
    const allowed = this.sendFilter(remotePeerId);
    const audioTrack = allowed
      ? this.localStream
          ?.getAudioTracks()
          .find((t) => t.readyState === "live") || null
      : null;
    const videoTrack = allowed
      ? this.localStream
          ?.getVideoTracks()
          .find((t) => t.readyState === "live") || null
      : null;

    const audioTr = conn.pc.addTransceiver("audio", { direction: mode });
    const videoTr = conn.pc.addTransceiver("video", { direction: mode });
    conn.transceivers = [audioTr, videoTr];

    void (async () => {
      try {
        if (audioTrack) {
          await audioTr.sender.replaceTrack(audioTrack).catch(() => {});
        }
        if (videoTrack) {
          await videoTr.sender.replaceTrack(videoTrack).catch(() => {});
        }
        const offer = await conn.pc.createOffer();
        await conn.pc.setLocalDescription(offer);
        const sdp = conn.pc.localDescription?.sdp || offer.sdp || "";
        if (this.closed || this.conns.get(remotePeerId) !== conn || !sdp) return;
        // Queue OFFER first, then immediately flush any buffered Trickle ICE candidates behind it!
        this.pushSignal({ to: remotePeerId, kind: "offer", sdp });
        conn.localDescSent = true;
        this.flushLocalIce(remotePeerId, conn);
      } catch {
        if (this.conns.get(remotePeerId) === conn) {
          try {
            conn.pc.close();
          } catch {}
          this.conns.delete(remotePeerId);
        }
      } finally {
        conn.makingOffer = false;
      }
    })();
  }

  syncPeers(peers: MeshPeer[], myPeerId: string, myRole: string) {
    if (this.closed || !myPeerId) return;
    this.myPeerId = myPeerId;
    const now = Date.now();
    const activeSet = new Set(peers.map((p) => p.peer_id));

    for (const pid of this.peerFirstSeen.keys()) {
      if (!activeSet.has(pid)) {
        this.peerFirstSeen.delete(pid);
        this.earlyRemoteIce.delete(pid);
      }
    }

    for (const [pid, conn] of this.conns.entries()) {
      if (!activeSet.has(pid)) {
        try {
          conn.pc.close();
        } catch {}
        this.conns.delete(pid);
        this.onChange();
      }
    }

    const iAmAudience = myRole === "audience";
    for (const peer of peers) {
      if (peer.peer_id === myPeerId) continue;
      const remoteAudience = peer.room_role === "audience";
      if (iAmAudience && remoteAudience) continue;

      if (!this.peerFirstSeen.has(peer.peer_id)) {
        this.peerFirstSeen.set(peer.peer_id, now);
      }

      const expectedMode: "sendrecv" | "sendonly" | "recvonly" = iAmAudience
        ? "recvonly"
        : remoteAudience
          ? "sendonly"
          : "sendrecv";

      const existing = this.conns.get(peer.peer_id);
      if (existing) {
        const failed = isConnFailed(existing.pc);
        const staleDisconnected =
          existing.disconnectedAt > 0 && now - existing.disconnectedAt > 5000;
        const stuckConnecting =
          !isConnHealthy(existing.pc) &&
          !existing.makingOffer &&
          now - existing.createdAt > 15000;
        const roleChanged = existing.directionMode !== expectedMode;

        if (!failed && !staleDisconnected && !stuckConnecting && !roleChanged) {
          continue;
        }
        try {
          existing.pc.close();
        } catch {}
        this.conns.delete(peer.peer_id);
        this.onChange();
      }

      // Deterministic offerer rule prevents glare:
      // 1) Non-audience offers to audience (sendonly)
      // 2) Between two non-audience peers, lexicographically smaller peer_id offers immediately
      // 3) Fallback recovery: if non-offerer still has NO connection after 12s, it offers too
      const firstSeenAt = this.peerFirstSeen.get(peer.peer_id) || now;
      const fallbackRecovery =
        !iAmAudience && !remoteAudience && now - firstSeenAt > 12000;

      const shouldOffer =
        (!iAmAudience && remoteAudience) ||
        (!iAmAudience && !remoteAudience && myPeerId < peer.peer_id) ||
        fallbackRecovery;

      if (!shouldOffer) continue;

      const mode: "sendrecv" | "sendonly" = remoteAudience
        ? "sendonly"
        : "sendrecv";
      this.startOffer(peer.peer_id, mode);
    }
  }

  reconnectAll(peers: MeshPeer[], myPeerId: string, myRole: string) {
    if (this.closed) return;
    for (const conn of this.conns.values()) {
      try {
        conn.pc.close();
      } catch {}
    }
    this.conns.clear();
    this.queue = [];
    this.peerFirstSeen.clear();
    this.earlyRemoteIce.clear();
    this.syncPeers(peers, myPeerId, myRole);
    this.onChange();
  }

  async handleSignals(signals: IncomingSignal[], myRole: string) {
    if (this.closed || !signals?.length) return;
    const iAmAudience = myRole === "audience";

    for (const sig of signals) {
      if (sig.kind === "offer") {
        const existing = this.conns.get(sig.from_peer);
        const polite = !this.myPeerId || this.myPeerId > sig.from_peer;
        if (
          existing &&
          !polite &&
          (existing.makingOffer || existing.pc.signalingState !== "stable")
        ) {
          continue;
        }

        const mode: "sendrecv" | "recvonly" = iAmAudience
          ? "recvonly"
          : "sendrecv";
        const conn = this.makeConn(sig.from_peer, mode);
        try {
          await conn.pc.setRemoteDescription({ type: "offer", sdp: sig.sdp });
          conn.transceivers = conn.pc.getTransceivers();
          for (const tr of conn.transceivers) {
            tr.direction = iAmAudience ? "recvonly" : "sendrecv";
          }
          await this.attachLocalToConn(sig.from_peer, conn);
          await this.flushPendingRemoteIce(conn);
          const answer = await conn.pc.createAnswer();
          await conn.pc.setLocalDescription(answer);
          const sdp = conn.pc.localDescription?.sdp || answer.sdp || "";
          if (this.closed || this.conns.get(sig.from_peer) !== conn || !sdp)
            continue;
          // Queue ANSWER first, then immediately flush buffered local ICE candidates behind it!
          this.pushSignal({ to: sig.from_peer, kind: "answer", sdp });
          conn.localDescSent = true;
          this.flushLocalIce(sig.from_peer, conn);
        } catch {
          if (this.conns.get(sig.from_peer) === conn) {
            try {
              conn.pc.close();
            } catch {}
            this.conns.delete(sig.from_peer);
          }
        }
      } else if (sig.kind === "answer") {
        const conn = this.conns.get(sig.from_peer);
        if (!conn || conn.pc.signalingState !== "have-local-offer") continue;
        try {
          await conn.pc.setRemoteDescription({ type: "answer", sdp: sig.sdp });
          await this.flushPendingRemoteIce(conn);
          await this.attachLocalToConn(sig.from_peer, conn);
          this.onChange();
        } catch {}
      } else if (sig.kind === "ice") {
        let parsed: RTCIceCandidateInit | null = null;
        try {
          parsed = JSON.parse(sig.sdp) as RTCIceCandidateInit;
        } catch {
          parsed = null;
        }
        if (!parsed || !parsed.candidate) continue;

        const conn = this.conns.get(sig.from_peer);
        if (!conn) {
          // Buffer early ICE arriving before offer so ZERO candidates are ever lost!
          const list = this.earlyRemoteIce.get(sig.from_peer) || [];
          list.push(parsed);
          this.earlyRemoteIce.set(sig.from_peer, list.slice(-30));
          continue;
        }
        if (conn.pc.remoteDescription) {
          try {
            await conn.pc.addIceCandidate(parsed);
            conn.remoteCands++;
          } catch {}
        } else {
          conn.pendingRemoteIce.push(parsed);
        }
      }
    }
  }

  getConnectionStats(
    myPeerId: string,
    peers: MeshPeer[],
    myRole: string,
  ): MeshStats {
    const iAmAudience = myRole === "audience";
    let total = 0;
    let connected = 0;
    let connecting = 0;
    let failed = 0;
    const notes: string[] = [];
    for (const p of peers) {
      if (p.peer_id === myPeerId) continue;
      if (iAmAudience && p.room_role === "audience") continue;
      total++;
      const conn = this.conns.get(p.peer_id);
      if (!conn) {
        connecting++;
        notes.push("waiting-offer");
      } else if (isConnHealthy(conn.pc)) {
        connected++;
        notes.push(`ok(${conn.localCands}/${conn.remoteCands})`);
      } else if (isConnFailed(conn.pc)) {
        failed++;
        notes.push(`fail(${conn.pc.iceConnectionState})`);
      } else {
        connecting++;
        notes.push(
          `${conn.pc.signalingState}/${conn.pc.iceConnectionState}(${conn.localCands}/${conn.remoteCands})`,
        );
      }
    }
    return { total, connected, connecting, failed, detail: notes.join(", ") };
  }

  getStream(peerId: string): MediaStream | undefined {
    return this.conns.get(peerId)?.stream;
  }

  getStreamForUid(uid: string, peers: MeshPeer[]): MediaStream | undefined {
    const matches = peers.filter(
      (p) => p.uid === uid && this.conns.has(p.peer_id),
    );
    const healthy = matches.find((p) => {
      const c = this.conns.get(p.peer_id);
      return c && isConnHealthy(c.pc);
    });
    const best = healthy || matches[0];
    return best ? this.conns.get(best.peer_id)?.stream : undefined;
  }

  allRemoteStreams(
    myPeerId: string,
  ): Array<{ peerId: string; stream: MediaStream }> {
    const list: Array<{ peerId: string; stream: MediaStream }> = [];
    for (const [peerId, conn] of this.conns.entries()) {
      if (peerId !== myPeerId) list.push({ peerId, stream: conn.stream });
    }
    return list;
  }

  closeAll() {
    this.closed = true;
    this.queue = [];
    this.peerFirstSeen.clear();
    this.earlyRemoteIce.clear();
    for (const conn of this.conns.values()) {
      try {
        conn.pc.close();
      } catch {}
    }
    this.conns.clear();
  }
}
