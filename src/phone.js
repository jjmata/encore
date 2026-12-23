// Independent video-only links for the mic stand and the concert screen.
// Neither opening the Desk nor selecting a tab starts a connection.
(() => {
  'use strict';
  if (!window.isSecureContext || location.protocol === 'file:' || !window.RTCPeerConnection) return;
  const $ = id => document.getElementById(id);
  const lyrics = window.EncoreMonitor, wall = window.EncoreCamera;

  function pairingBase() {
    const here = new URL('./', location.href);
    const override = window.EncoreConfig?.baseUrl?.trim();
    if (!override) return here;
    try {
      const url = new URL(override, here);
      if (url.protocol !== 'https:' || url.username || url.password) return here;
      url.search = url.hash = '';
      url.pathname = url.pathname.replace(/\/index\.html$/, '/');
      if (!url.pathname.endsWith('/')) url.pathname += '/';
      return url;
    } catch { return here }
  }
  const base = pairingBase();

  function renderCode(img, address) {
    // A phone would resolve a loopback link to itself. Keep the manual link
    // available for local previews and when a URL exceeds QR capacity.
    if (address.protocol !== 'https:' || ['localhost','127.0.0.1','[::1]'].includes(address.hostname)) return false;
    try {
      const code = window.qrcode(0, 'Q');
      code.addData(address.href);
      code.make();
      img.src = code.createDataURL(8, 32);
      return true;
    } catch { return false }
  }

  function setup(monitor, role) {
    const camera = role === 'camera';
    const el = part => $(role + part);
    const button = el('Action'), status = el('Status'), number = el('Number');
    const caption = el('Caption'), target = el('Url'), preview = el('Preview');
    const tab = $(camera ? 'showCamera' : 'showPhone');
    const report = $(camera ? 'cameraReport' : 'mirrorReport');
    const hint = $(camera ? 'cameraScanHint' : 'scanHint');
    const start = camera ? 'Get Videowall code' : 'Get pairing code';
    const instruction = camera ? 'Start camera or Share screen' : 'Share screen';
    const address = new URL(role + '/', base);
    const qr = el('Qr'), canScan = renderCode(qr, address);
    target.href = address.href;
    target.textContent = address.host + address.pathname;
    tab.hidden = false;
    let link = null, pairing = false, matched = false, generation = 0, playlist;
    const portrait = {mount:'mic', width:.084, height:.18};
    const landscape = {mount:'mic', width:.18, height:.084};
    const owner = monitor.phone = {
      preview,
      get fit() { return camera ? null : playlist ? monitor.wideFit : portrait },
      get rotated() { return camera || playlist ? null : landscape },
      get pending() { return pairing },
      get matched() { return matched },
      report(text) { report.textContent = text; report.hidden = false },
      ended(reason) {
        const messages = {
          'Hidden timeout': 'Sharing stopped after 15 seconds with VR hidden.',
          'Source ended': camera ? 'The Videowall source stopped.' : 'The phone video track ended.',
          'Video unavailable': 'The video preview could not play.',
          'Upload failed': 'The stage could not display the video.'
        };
        reset(reason === 'Stopped' ? '' : (messages[reason] || reason) + ' Get a new code to reconnect.');
      }
    };
    // Keep normal phone pairing on the mic stand. Only this explicit action
    // selects the wide monitor, for the lifetime of a single connection.
    if (!camera && window.EncoreTests?.youtube) {
      const regular = ['Heading','Setup','Playback'].map(part => el(part).textContent);
      owner.pairPlaylist = id => {
        if (monitor.active || pairing || button.disabled) return false;
        playlist = id;
        el('Heading').textContent = 'Pair for YouTube';
        el('Setup').textContent = 'Your playlist opens after you share. On desktop, open the pairing link in a second tab and share that tab.';
        el('Playback').textContent = 'Tap Play in YouTube on the paired device. Turn your phone sideways and leave the player visible. Sound stays on that device.';
        el('Mount').hidden = el('GetCode').hidden = true;
        beginPairing();
        return true;
      };
      owner.clearPlaylist = () => {
        playlist = undefined;
        [el('Heading').textContent, el('Setup').textContent, el('Playback').textContent] = regular;
        el('Mount').hidden = el('GetCode').hidden = false;
      };
    }
    function show(action, message, title='', value='') {
      const live = monitor.owner === owner;
      button.textContent = action;
      status.textContent = message;
      number.textContent = value;
      caption.textContent = title;
      el('Digits').hidden = !value;
      el('Art').hidden = canScan || !!value || live;
      qr.hidden = !canScan || live || matched;
      hint.hidden = qr.hidden;
      preview.hidden = !live;
      el('Steps').hidden = live;
      el('Live').hidden = !live;
      el('View').classList.toggle('connected', live);
      tab.classList.toggle('phoneLive', live);
      $('deskBtn').classList.toggle('phoneLive', wall?.live || (lyrics.live && lyrics.owner === lyrics.phone));
      button.classList.toggle('push', !live && !pairing);
      monitor.syncTabs?.();
    }
    function reset(message='') {
      generation++;
      pairing = matched = false;
      link?.close(); link = null;
      if (playlist) owner.clearPlaylist();
      show(start, message || 'Pairing codes are valid for three minutes.');
    }
    monitor.cancelPending = () => { if (pairing) reset() };
    button.onclick = () => {
      if (monitor.owner === owner) { monitor.disconnect('Stopped'); return }
      if (pairing) { reset(); return }
      if (monitor.active) return;
      return beginPairing();
    };
    async function beginPairing() {
      const id = ++generation;
      pairing = true;
      report.hidden = true;
      show('Cancel','Connecting to the pairing service…');
      try {
        await Promise.all([import('./phone/peerjs-1.5.5.min.js'), import('./phone/link.js?v=4')]);
        if (generation !== id) return;
        link = window.EncorePhoneLink({
          role, playlist,
          onCode(pin) {
            if (generation !== id) return;
            show('Cancel','Enter this code on your device within three minutes.', camera ? 'Videowall code' : 'Pairing code', pin.slice(0,3)+' '+pin.slice(3));
          },
          onMatch(match) {
            if (generation !== id) return;
            matched = true;
            show('Disconnect','If the numbers match, tap '+instruction+' on your device.', 'Match number', match);
          },
          onVideo(stream) {
            if (generation !== id || !pairing) { stream.getTracks().forEach(t => t.stop()); return }
            pairing = matched = false;
            const video = monitor.attach(stream, owner);
            if (!video || generation !== id) return;
            show(camera ? 'Stop Videowall' : 'Stop mirroring','Waiting for the first picture…');
            const ready = () => {
              if (generation === id) status.textContent = 'Connected · Video only';
            };
            if (video.readyState >= 2) ready();
            else video.addEventListener('loadeddata', ready, {once:true});
          },
          onEnd(message) {
            if (generation !== id) return;
            const reason = camera && /^Camera (stopped|disconnected)\.$/.test(message) ? 'Videowall source stopped.' : message;
            if (monitor.owner === owner) monitor.disconnect(reason);
            else reset(reason);
          }
        });
      } catch {
        if (generation === id) reset('Could not start pairing. Check your connection and try again.');
      }
    }
    reset();
  }
  setup(lyrics, 'phone');
  if (wall) setup(wall, 'camera');
})();
