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
  kind: "offer" | "answer";
  sdp: string;
};

export type IncomingSignal = {
  id: number;
  from_peer: string;
  kind: "offer" | "answer";
  sdp: string;
};

type PeerConn = {
  pc: RTCPeerConnection;
  stream: MediaStream;
  transceivers: RTCRtpTransceiver[];
  directionMode: "sendrecv" | "sendonly" | "recvonly";
  createdAt: number;
};

async function gatherSdp(
  pc: RTCPeerConnection,
  desc: RTCSessionDescriptionInit,
): Promise<string> {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== "complete") {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 3200);
      const onChange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(t);
          pc.removeEventListener("icegatheringstatechange", onChange);
          resolve();
        }
      };
      pc.addEventListener("icegatheringstatechange", onChange);
    });
  }
  return pc.localDescription?.sdp || "";
}

export class RoomMesh {
  private conns = new Map<string, PeerConn>();
  private queue: OutgoingSignal[] = [];
  private ice: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  private closed = false;
  private localStream?: MediaStream;
  private sendFilter: (remotePeerId: string) => boolean = () => true;

  constructor(
    private onChange: () => void,
    private onSignalReady: () => void,
  ) {}

  setIce(ice: RTCIceServer[]) {
    if (Array.isArray(ice) && ice.length) this.ice = ice;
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
    const copy = this.queue.slice();
    this.queue = [];
    return copy;
  }

  requeueSignals(sigs: OutgoingSignal[]) {
    if (!sigs.length || this.closed) return;
    this.queue = [...sigs, ...this.queue].slice(0, 24);
  }

  private async attachLocalToConn(remotePeerId: string, conn: PeerConn) {
    if (conn.directionMode === "recvonly") return;
    const allowed = this.sendFilter(remotePeerId);
    const audio = allowed ? this.localStream?.getAudioTracks()[0] || null : null;
    const video = allowed ? this.localStream?.getVideoTracks()[0] || null : null;
    for (const tr of conn.transceivers) {
      if (tr.direction === "recvonly") continue;
      const track = tr.receiver.track.kind === "audio" ? audio : video;
      try {
        await tr.sender.replaceTrack(track);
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
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const stream = new MediaStream();
    const conn: PeerConn = {
      pc,
      stream,
      transceivers: [],
      directionMode,
      createdAt: Date.now(),
    };
    pc.ontrack = (e) => {
      if (!stream.getTracks().some((t) => t.id === e.track.id)) {
        stream.addTrack(e.track);
      }
      e.track.onunmute = () => this.onChange();
      e.track.onmute = () => this.onChange();
      this.onChange();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        if (this.conns.get(remotePeerId) === conn) {
          this.conns.delete(remotePeerId);
          this.onChange();
        }
      } else if (pc.connectionState === "connected") {
        this.onChange();
      }
    };
    this.conns.set(remotePeerId, conn);
    return conn;
  }

  syncPeers(peers: MeshPeer[], myPeerId: string, myRole: string) {
    if (this.closed || !myPeerId) return;
    const activeSet = new Set(peers.map((p) => p.peer_id));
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

      const existing = this.conns.get(peer.peer_id);
      if (
        existing &&
        !["failed", "closed", "disconnected"].includes(existing.pc.connectionState)
      ) {
        // Recreate if our role flipped between audience and active speaker
        const expectedMode = iAmAudience
          ? "recvonly"
          : remoteAudience
            ? "sendonly"
            : "sendrecv";
        if (existing.directionMode === expectedMode) continue;
      }

      // Deterministic offerer rule to prevent signaling glare:
      // 1) Non-audience always offers to audience (sendonly)
      // 2) Between two non-audience peers, lexicographically smaller peer_id offers (sendrecv)
      const shouldOffer =
        (!iAmAudience && remoteAudience) ||
        (!iAmAudience && !remoteAudience && myPeerId < peer.peer_id);

      if (!shouldOffer) continue;

      const mode: "sendrecv" | "sendonly" = remoteAudience ? "sendonly" : "sendrecv";
      const conn = this.makeConn(peer.peer_id, mode);
      const allowed = this.sendFilter(peer.peer_id);
      const audioTrack = allowed ? this.localStream?.getAudioTracks()[0] || null : null;
      const videoTrack = allowed ? this.localStream?.getVideoTracks()[0] || null : null;
      const audioTr = conn.pc.addTransceiver("audio", { direction: mode });
      const videoTr = conn.pc.addTransceiver("video", { direction: mode });
      conn.transceivers = [audioTr, videoTr];
      if (audioTrack) void audioTr.sender.replaceTrack(audioTrack).catch(() => {});
      if (videoTrack) void videoTr.sender.replaceTrack(videoTrack).catch(() => {});

      void (async () => {
        try {
          const offer = await conn.pc.createOffer();
          const sdp = await gatherSdp(conn.pc, offer);
          if (this.closed || this.conns.get(peer.peer_id) !== conn || !sdp) return;
          this.queue.push({ to: peer.peer_id, kind: "offer", sdp });
          this.onSignalReady();
        } catch {
          if (this.conns.get(peer.peer_id) === conn) {
            try {
              conn.pc.close();
            } catch {}
            this.conns.delete(peer.peer_id);
          }
        }
      })();
    }
  }

  async handleSignals(signals: IncomingSignal[], myRole: string) {
    if (this.closed || !signals?.length) return;
    const iAmAudience = myRole === "audience";
    for (const sig of signals) {
      if (sig.kind === "offer") {
        const mode: "sendrecv" | "recvonly" = iAmAudience ? "recvonly" : "sendrecv";
        const conn = this.makeConn(sig.from_peer, mode);
        try {
          await conn.pc.setRemoteDescription({ type: "offer", sdp: sig.sdp });
          conn.transceivers = conn.pc.getTransceivers();
          for (const tr of conn.transceivers) {
            if (iAmAudience) {
              tr.direction = "recvonly";
            } else {
              tr.direction = "sendrecv";
            }
          }
          await this.attachLocalToConn(sig.from_peer, conn);
          const answer = await conn.pc.createAnswer();
          const sdp = await gatherSdp(conn.pc, answer);
          if (this.closed || this.conns.get(sig.from_peer) !== conn || !sdp) continue;
          this.queue.push({ to: sig.from_peer, kind: "answer", sdp });
          this.onSignalReady();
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
        } catch {}
      }
    }
  }

  getStream(peerId: string): MediaStream | undefined {
    return this.conns.get(peerId)?.stream;
  }

  getStreamForUid(uid: string, peers: MeshPeer[]): MediaStream | undefined {
    const match = peers.find((p) => p.uid === uid && this.conns.has(p.peer_id));
    return match ? this.conns.get(match.peer_id)?.stream : undefined;
  }

  allRemoteStreams(myPeerId: string): Array<{ peerId: string; stream: MediaStream }> {
    const list: Array<{ peerId: string; stream: MediaStream }> = [];
    for (const [peerId, conn] of this.conns.entries()) {
      if (peerId !== myPeerId) list.push({ peerId, stream: conn.stream });
    }
    return list;
  }

  closeAll() {
    this.closed = true;
    this.queue = [];
    for (const conn of this.conns.values()) {
      try {
        conn.pc.close();
      } catch {}
    }
    this.conns.clear();
  }
}
