'use strict';
// One short-lived rendezvous, then one private channel between the two browsers.
// Only the paired channel negotiates video. No media calls through the public ID.
window.EncorePhoneLink = function({role='phone', code, reverse=false, playlist, onCode, onMatch, onVideo, onEnd, onLive, onOrientation}) {
  if (role !== 'phone' && role !== 'camera') throw Error('Unknown input');
  // A phone sharing its display must never pair to the rear camera wall.
  const camera = role === 'camera';
  if (reverse && camera) throw Error('Reverse pairing is for phone mirroring only');
  const label = reverse ? 'encore-phone-reverse' : 'encore-' + role;
  // In reverse pairing the phone hosts the rendezvous, but remains the
  // video sender. Use a high-entropy QR token, not a guessable numeric room.
  const waiting = code === undefined;
  const sending = reverse ? waiting : !waiting;
  const validPlaylist = id => typeof id === 'string' && /^PL[A-Za-z0-9_-]{10,78}$/.test(id);
  if (playlist !== undefined && (sending || camera || !validPlaylist(playlist))) throw Error('Invalid playlist');
  let youtube = false, receivedPlaylist, wallOrientation = false;
  const number = max => crypto.getRandomValues(new Uint32Array(1))[0] % max;
  if (!waiting && !(reverse ? /^[a-f0-9]{32}$/ : /^\d{6}$/).test(code)) throw Error('Invalid pairing code');
  const pin = code || (reverse
    ? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('')
    : String(100000 + number(900000)));
  const room = (reverse ? 'encore-phone-reverse-' : camera ? 'encore-camera-' : 'encore-stage-') + pin;
  const config = {iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
  const peer = new Peer(waiting ? room : crypto.randomUUID(), {secure:true, config});
  const lost = 'Connection lost. Pair again with both devices on the same Wi-Fi.';
  const expired = reverse ? 'Pairing expired. Get a fresh QR on your phone.' : 'Pairing expired. Get a new code on the stage.';
  let channel, pc, timer, grace, capture, matched = false, closed = false;
  const release = stream => stream?.getTracks().forEach(track => track.stop());
  function timeout(ms, message) {
    clearTimeout(timer);
    timer = setTimeout(() => end(message), ms);
  }
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer); clearTimeout(grace);
    release(capture);
    pc?.close();
    channel?.close();
    peer.destroy();
  }
  function end(message) {
    if (closed) return;
    close();
    onEnd(message);
  }
  function send(data) {
    if (closed) return;
    if (!channel?.open) return end(lost);
    try { channel.send(data) } catch { end(lost) }
  }
  // Signal over the existing data connection. Keep candidates ordered even
  // if they arrive while the browser is applying a session description.
  const candidates = [];
  function media() {
    pc = new RTCPeerConnection(config);
    pc.onicecandidate = e => { if (e.candidate) send({ice:e.candidate.toJSON()}) };
    pc.onconnectionstatechange = () => {
      if (closed) return;
      clearTimeout(grace);
      switch (pc.connectionState) {
        case 'connected':
          clearTimeout(timer); onLive?.(receivedPlaylist); break;
        case 'disconnected':
          grace = setTimeout(() => end(lost), 9000); break;
        case 'failed': case 'closed':
          end(lost);
      }
    };
    pc.ontrack = ({track}) => {
      if (closed || sending || track.kind !== 'video' || pc.getReceivers().length !== 1) {
        track.stop(); end(lost); return;
      }
      onVideo(new MediaStream([track]));
    };
    timeout(25000, lost);
  }
  async function describe(session) {
    if (closed) return;
    await pc.setLocalDescription(session);
    // Send just the ID in the answer, after the other device has agreed to share.
    if (!closed) send({description:pc.localDescription.toJSON(), ...(playlist ? {playlist} : {})});
  }
  async function receive(data) {
    if (closed) return;
    if (!matched) {
      if (!sending || !/^\d{4}$/.test(data?.match)) return end(lost);
      matched = true;
      youtube = !camera && data.youtube === true;
      wallOrientation = camera && data.wallOrientation === true;
      onMatch(data.match, youtube);
      return;
    }
    if (camera && !sending && typeof onOrientation === 'function' && data?.wallOrientation) {
      const {angle,landscape} = data.wallOrientation;
      if ([0,90,180,270].includes(angle) && typeof landscape === 'boolean') onOrientation({angle,landscape});
      return;
    }
    if (data?.ice) {
      if (pc?.remoteDescription) await pc.addIceCandidate(data.ice);
      else if (candidates.length < 64) candidates.push(data.ice);
      return;
    }
    const sdp = data?.description;
    if (sdp?.type !== (sending ? 'answer' : 'offer') || (sending ? !pc || pc.remoteDescription : pc)) return end(lost);
    if (sending && youtube) {
      if (!validPlaylist(data.playlist)) return end('Missing YouTube playlist. Reload both pages and pair again.');
      receivedPlaylist = data.playlist;
    }
    if (!sending) media();
    await pc.setRemoteDescription(sdp);
    for (const candidate of candidates) await pc.addIceCandidate(candidate);
    candidates.length = 0;
    if (!sending && !closed) await describe(await pc.createAnswer());
  }
  function attach(connection) {
    if (closed || channel) { connection.close(); return }
    channel = connection;
    let queue = Promise.resolve();
    connection.on('data', data => {
      queue = queue.then(() => receive(data)).catch(() => end(lost));
    });
    connection.on('error', () => end(lost));
    const stopped = camera ? 'Stage disconnected. Camera stopped.' : 'Stage disconnected. Screen sharing has stopped.';
    connection.on('close', () => end(sending ? stopped : camera ? 'Camera disconnected.' : 'Phone disconnected.'));
    connection.on('open', () => {
      if (closed) return;
      // Retire the public code before the phone can start sharing.
      peer.disconnect();
      timeout(180000, expired);
      if (!sending) {
        matched = true;
        const match = String(1000 + number(9000));
        onMatch(match);
        send(playlist ? {match, youtube:true} : camera && typeof onOrientation === 'function' ? {match,wallOrientation:true} : {match});
      }
    });
  }
  timeout(20000, 'Could not reach the pairing service. Check your connection and try again.');
  peer.on('open', () => {
    if (closed) return;
    if (waiting) {
      timeout(180000, expired);
      onCode(pin);
    } else {
      timeout(25000, lost);
      attach(peer.connect(room, {reliable:true, serialization:'json', label}));
    }
  });
  peer.on('connection', connection => {
    if (!waiting || connection.label !== label) connection.close();
    else attach(connection);
  });
  peer.on('call', call => call.close());
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') end(reverse ? 'No phone found. Generate a fresh QR on your phone.' : camera ? 'Check the code on the Videowall tab or get a new one.' : 'No stage found. Check the code or get a fresh one.');
    else if (err.type === 'unavailable-id') end('Code already in use. Try again for a new code.');
    else if (!channel?.open) end('Pairing failed. Check your network and try again.');
  });
  return {
    close,
    orientation(angle, landscape) {
      if (!closed && sending && camera && wallOrientation && matched && capture && channel?.open &&
          [0,90,180,270].includes(angle) && typeof landscape === 'boolean') {
        send({wallOrientation:{angle,landscape}});
        return true;
      }
      return false;
    },
    async share(stream) {
      if (closed || !sending || !matched || pc) { release(stream); return }
      capture = stream;
      const track = stream.getVideoTracks()[0];
      for (const other of stream.getTracks()) if (other !== track) other.stop();
      if (!track || track.readyState === 'ended') return end(camera ? 'No live camera. Pair again.' : 'No live screen selected. Pair again.');
      track.addEventListener('ended', () => end(camera ? 'Camera stopped.' : 'Screen sharing stopped.'), {once:true});
      try {
        media();
        pc.addTrack(track, new MediaStream([track]));
        await describe(await pc.createOffer());
      } catch { end(lost) }
    }
  };
};
