// Independent links for the mic stand and the concert screen.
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
    // Scanning a stage QR (e.g. on a cast TV) should open the matching
    // PIN entry immediately, despite phone-displays-QR being the default.
    const forwardAddress = new URL(address);
    if (!camera) forwardAddress.searchParams.set('direction','stage');
    const qr = el('Qr'), canScan = renderCode(qr, forwardAddress);
    target.href = forwardAddress.href;
    target.textContent = forwardAddress.host + forwardAddress.pathname + forwardAddress.search;
    tab.hidden = false;
    let link = null, pairing = false, matched = false, generation = 0, playlist;
    let reverse = !camera, previousReverse, scanning = false, scanStream, scanTimer, scanDeadline;
    const scanVideo = !camera && $('phoneScanVideo'), direction = !camera && $('phoneDirection');
    if (!camera) {
      $('phoneReverseUrl').href = address.href;
      $('phoneReverseUrl').textContent = address.host + address.pathname;
      direction.onclick = () => {
        if (monitor.owner === owner || matched || playlist) return;
        reverse = !reverse;
        reset();
      };
      // Do not leave physical camera access running if the headset is hidden.
      window.addEventListener('pagehide', () => { if (scanning) reset() });
      document.addEventListener?.('visibilitychange', () => {
        if (document.hidden && scanning) reset('Scanning stopped. Try again when visible.');
      });
    }
    const portrait = {mount:'mic', width:.084, height:.18};
    const landscape = {mount:'mic', width:.18, height:.084};
    const owner = monitor.phone = {
      preview, wallAudio: camera,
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
        previousReverse = reverse;
        reverse = false;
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
        reverse = previousReverse;
        [el('Heading').textContent, el('Setup').textContent, el('Playback').textContent] = regular;
        el('Mount').hidden = el('GetCode').hidden = false;
      };
    }
    let stopAudio;
    if (camera) {
      el('Rotate').onclick = () => monitor.rotateWall();
      el('AutoRotate').onclick = () => monitor.rotateWall(true);
    }
    // Keep the soundtrack out of the microphone effects and the preview's
    // retry loop. Playback must also work when the wall is out of view.
    function playWallAudio(track, id) {
      const sound = el('Sound'), volume = el('Volume'), play = el('Play');
      const controls = el('AudioControls');
      const source = new MediaStream([track]);
      const active = () => generation === id && sound.srcObject === source;
      const update = () => {
        if (!active()) return;
        status.textContent = !play.hidden ? 'Connected · Select Play audio' :
          track.muted ? 'Connected · Waiting for audio' :
          sound.volume === 0 ? 'Connected · Audio muted' : 'Connected · Video + audio';
      };
      function adjust() {
        sound.volume = Number(volume.value) / 100;
        el('Level').textContent = volume.value + '%';
        update();
      }
      async function playMusic() {
        if (!active()) return;
        try {
          await sound.play();
          if (active()) play.hidden = true;
        } catch {
          if (active()) play.hidden = false;
        }
        update();
      }
      function resume() { if (sound.paused) playMusic() }
      function end() {
        if (!active()) return;
        stopAudio();
        status.textContent = 'Connected · Video only';
      }
      stopAudio = () => {
        stopAudio = null;
        track.removeEventListener('mute', update);
        track.removeEventListener('unmute', update);
        track.removeEventListener('ended', end);
        $('toMic').removeEventListener('click', resume);
        $('vr').removeEventListener('click', resume);
        sound.onpause = sound.onplaying = null;
        sound.pause();
        sound.srcObject = null;
        controls.hidden = play.hidden = true;
        play.onclick = volume.oninput = null;
      };
      play.hidden = true;
      controls.hidden = false;
      play.onclick = playMusic;
      volume.oninput = adjust;
      sound.onpause = sound.onplaying = () => {
        if (!active()) return;
        play.hidden = !sound.paused;
        update();
      };
      $('toMic').addEventListener('click', resume);
      $('vr').addEventListener('click', resume);
      track.addEventListener('mute', update);
      track.addEventListener('unmute', update);
      track.addEventListener('ended', end);
      sound.srcObject = source;
      adjust();
      playMusic();
    }
    function show(action, message, title='', value='') {
      const live = monitor.owner === owner;
      button.textContent = action;
      status.textContent = message;
      number.textContent = value;
      caption.textContent = title;
      el('Digits').hidden = !value;
      el('Art').hidden = (!reverse && canScan) || !!value || live || scanning;
      qr.hidden = reverse || !canScan || live || matched;
      if (!camera) {
        scanVideo.hidden = !scanning;
        $('phoneForwardSteps').hidden = reverse;
        $('phoneReverseSteps').hidden = !reverse;
        direction.hidden = live || matched || !!playlist;
        direction.textContent = reverse ? 'Show stage QR instead' : 'Scan phone QR instead';
        direction.setAttribute('aria-pressed', String(reverse));
      }
      hint.hidden = qr.hidden;
      preview.hidden = !live;
      if (camera) el('RotationControls').hidden = !live;
      el('Steps').hidden = live;
      el('Live').hidden = !live;
      el('View').classList.toggle('connected', live);
      tab.classList.toggle('phoneLive', live);
      $('deskBtn').classList.toggle('phoneLive', wall?.live || (lyrics.live && lyrics.owner === lyrics.phone));
      button.classList.toggle('push', !live && !pairing);
      monitor.syncTabs?.();
    }
    function stopScan() {
      scanning = false;
      clearTimeout(scanTimer); clearTimeout(scanDeadline);
      scanStream?.getTracks().forEach(t => t.stop());
      scanStream = null;
      if (scanVideo) {
        if (scanVideo.srcObject) scanVideo.pause();
        scanVideo.srcObject = null;
        scanVideo.hidden = true;
      }
    }
    function reset(message='') {
      generation++;
      stopAudio?.();
      stopScan();
      pairing = matched = false;
      link?.close(); link = null;
      if (playlist) owner.clearPlaylist();
      show(reverse ? 'Scan phone QR' : start, message || 'Pairing codes are valid for three minutes.');
    }
    monitor.cancelPending = () => { if (pairing) reset() };
    button.onclick = () => {
      if (monitor.owner === owner) { monitor.disconnect('Stopped'); return }
      if (pairing) { reset(); return }
      if (monitor.active) return;
      return reverse ? beginScan() : beginPairing();
    };
    // A strict facingMode request may reject before Horizon asks for camera
    // permission. Start with an ideal preference, then enumerate and select
    // the physical device after permission. Never decode an avatar image.
    async function openPhysicalCamera(valid, progress) {
      const media = navigator.mediaDevices;
      const size = {width:{ideal:1280},height:{ideal:960}};
      const stop = stream => stream?.getTracks().forEach(t => t.stop());
      const virtual = label => /avatar|virtual|selfie|front.facing/i.test(label || '');
      const physical = label => !virtual(label) && /passthrough|headset.camera|outward|environment|rear|back.camera/i.test(label || '');
      const diagnostic = (message, cause) => Object.assign(new Error(message),{scanMessage:true,name:cause?.name || 'CameraUnavailable'});
      const retryable = error => ['OverconstrainedError','NotFoundError','ConstraintNotSatisfiedError','DevicesNotFoundError'].includes(error?.name);
      async function request(video) {
        const stream = await media.getUserMedia({audio:false,video});
        if (!valid()) { stop(stream); return null }
        const [track] = stream.getVideoTracks();
        for (const other of stream.getTracks()) if (other !== track) other.stop();
        if (!track || track.readyState === 'ended') { stop(stream); throw diagnostic('No live camera was returned.') }
        return stream;
      }
      let probe;
      try {
        probe = await request({...size,facingMode:{ideal:'environment'}});
      } catch (error) {
        if (!valid()) return null;
        if (!retryable(error)) throw error;
        progress('Requesting camera permission without a facing constraint…');
        probe = await request(true);
      }
      if (!probe) return null;
      const [track] = probe.getVideoTracks();
      const settings = track.getSettings?.() || {};
      if (!virtual(track.label) && (settings.facingMode === 'environment' || physical(track.label))) return probe;
      // The default may be the avatar camera. Stop it before trying the real
      // camera and never add it to the preview/canvas or QR decoder.
      stop(probe);
      if (!valid()) return null;
      progress('Looking for an outward-facing camera after permission…');
      let devices = [];
      try { devices = (await media.enumerateDevices?.() || []).filter(d => d.kind === 'videoinput') } catch {}
      if (!valid()) return null;
      const candidate = devices.find(d => d.deviceId && physical(d.label));
      try {
        const selected = await request(candidate
          ? {...size,deviceId:{exact:candidate.deviceId}}
          : {...size,facingMode:{exact:'environment'}});
        if (!selected) return null;
        if (virtual(selected.getVideoTracks()[0]?.label)) {
          stop(selected);
          throw diagnostic('The browser only returned a virtual camera.');
        }
        return selected;
      } catch (error) {
        if (!valid()) return null;
        if (!retryable(error) && !error.scanMessage) throw error;
        const count = devices.length;
        throw diagnostic('Quest did not expose a physical camera ('+count+' video input'+(count===1?'':'s')+' listed).',error);
      }
    }
    async function beginScan() {
      const id = ++generation;
      if (!navigator.mediaDevices?.getUserMedia) {
        reset('This browser does not expose a camera. Use Show stage QR instead.');
        return;
      }
      pairing = scanning = true;
      show('Cancel','Allow the headset camera, then point it at the phone QR.');
      const valid = () => generation === id && scanning;
      const fail = message => { if (valid()) reset(message + ' Use Show stage QR instead to pair without the headset camera.') };
      let frames = 0, otherCode = false, rejection = '';
      scanDeadline = setTimeout(() => fail(otherCode ? rejection :
        frames ? 'No QR detected after checking '+frames+' camera frames.' : 'No camera frames were available.'), 60000);
      try {
        const stream = await openPhysicalCamera(valid, message => { if (valid()) status.textContent = message });
        if (!stream || !valid()) { stream?.getTracks().forEach(t => t.stop()); return }
        scanStream = stream;
        const track = stream.getVideoTracks()[0];
        if (!track) { fail('No outward-facing camera is available.'); return }
        track.addEventListener('ended', () => fail('Headset camera stopped.'), {once:true});
        scanVideo.srcObject = stream;
        await scanVideo.play();
        if (!valid()) return;
        // Local decoder works even where BarcodeDetector is unavailable.
        await import('./src/vendor/jsQR.js?v=1.4.0');
        if (!valid()) return;
        if (typeof window.jsQR !== 'function') { fail('QR decoder unavailable.'); return }
        const frame = document.createElement('canvas'), ctx = frame.getContext('2d',{willReadFrequently:true});
        if (!ctx) { fail('QR scanning unavailable.'); return }
        let nativeDetector;
        try {
          if (typeof window.BarcodeDetector === 'function') {
            nativeDetector = new window.BarcodeDetector({formats:['qr_code']});
          }
        } catch {}
        let detecting = false;
        status.textContent = 'Hold the phone QR in the camera view.';
        function recognize(value, decoder) {
          if (!valid() || typeof value !== 'string' || !value) return false;
          const clean = value.trim();
          const match = /^encore-phone-v1:([a-f0-9]{32})$/i.exec(clean);
          if (match) {
            stopScan();
            beginPairing(match[1].toLowerCase());
            return true;
          }
          otherCode = true;
          // Report the type and length, never the QR contents or session token.
          let kind = 'unrecognized text';
          if (/^encore-phone-v1:/i.test(clean)) kind = 'phone code with invalid token';
          else if (/^encore/i.test(clean)) kind = 'unknown Encore code format';
          else if (/^https?:\/\//i.test(clean)) {
            try {
              const url = new URL(clean), here = new URL(location.href);
              kind = url.origin === here.origin ? 'Encore website link' : 'other website link';
            } catch { kind = 'invalid website link' }
          }
          rejection = 'QR detected, but it is not an Encore phone pairing code ('+kind+', '+clean.length+' chars, '+decoder+').';
          status.textContent = rejection+' Use Show my QR code on the phone.';
          return false;
        }
        function read() {
          if (!valid()) return;
          try {
            if (scanVideo.readyState >= 2 && scanVideo.videoWidth && scanVideo.videoHeight) {
              const vw = scanVideo.videoWidth, vh = scanVideo.videoHeight;
              // Alternate detailed whole-frame scans and a centered crop.
              // The crop gives smaller phone QRs more pixels to the decoder.
              const cropped = frames % 2 === 1;
              const sw = cropped ? Math.round(vw*.70) : vw;
              const sh = cropped ? Math.round(vh*.70) : vh;
              const scale = cropped ? Math.min(2,1280/Math.max(sw,sh)) : Math.min(1,1600/Math.max(sw,sh));
              frame.width = Math.max(1,Math.round(sw*scale));
              frame.height = Math.max(1,Math.round(sh*scale));
              ctx.drawImage(scanVideo, Math.round((vw-sw)/2), Math.round((vh-sh)/2), sw, sh, 0,0,frame.width,frame.height);
              frames++;
              const pixels = ctx.getImageData(0,0,frame.width,frame.height);
              const decoded = window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
              if (recognize(decoded?.data,'software')) return;
              // Some browsers provide an additional hardware/OS QR detector.
              // Don't wait for it or call it concurrently on every frame.
              if (nativeDetector && !detecting) {
                detecting = true;
                Promise.resolve().then(() => valid() ? nativeDetector.detect(frame) : [])
                  .then(codes => {
                    if (!valid()) return;
                    for (const code of codes || []) if (recognize(code.rawValue,'native')) break;
                  }).catch(() => { nativeDetector = null }).finally(() => { detecting = false });
              }
              if (frames % 8 === 0 && !otherCode) status.textContent = 'Scanning camera picture ('+frames+' frames checked). Center the full phone QR.';
            }
            scanTimer = setTimeout(read,220);
          } catch { fail('Could not read the camera picture.') }
        }
        read();
      } catch (error) {
        if (!valid()) return;
        const names = {
          NotAllowedError:'Camera permission was denied or not offered.',
          NotFoundError:'No outward-facing camera is exposed.',
          OverconstrainedError:'The browser could not select a physical camera.',
          NotReadableError:'The camera is busy or unavailable.',
          SecurityError:'Camera access is blocked by browser or system settings.'
        };
        const explanation = error.scanMessage ? error.message : names[error.name] || 'The headset browser could not open its outward-facing camera.';
        const code = /^[A-Za-z]{2,40}Error$/.test(error.name || '') ? ' ('+error.name+')' : '';
        fail(explanation+code);
      }
    }
    async function beginPairing(token) {
      const id = ++generation;
      pairing = true;
      report.hidden = true;
      show('Cancel',token ? 'QR found. Connecting to your phone…' : 'Connecting to the pairing service…');
      try {
        await Promise.all([import('./phone/peerjs-1.5.5.min.js'), import('./phone/link.js?v=7')]);
        if (generation !== id) return;
        link = window.EncorePhoneLink({
          role, playlist, wallAudio: owner.wallAudio, ...(token ? {reverse:true,code:token} : {}),
          onCode(pin) {
            if (generation !== id) return;
            show('Cancel','Enter this code on your device within three minutes.', camera ? 'Videowall code' : 'Pairing code', pin.slice(0,3)+' '+pin.slice(3));
          },
          onMatch(match) {
            if (generation !== id) return;
            matched = true;
            show('Disconnect','If the numbers match, tap '+instruction+' on your device.', 'Match number', match);
          },
          ...(camera ? {onOrientation(value) {
            if (generation === id) monitor.setOrientation(value);
          }} : {}),
          onVideo(stream) {
            if (generation !== id || !pairing) { stream.getTracks().forEach(t => t.stop()); return }
            pairing = matched = false;
            const video = monitor.attach(stream, owner);
            if (!video || generation !== id) return;
            const audio = owner.wallAudio && stream.getAudioTracks?.()[0];
            // Choose the singer's display once per share, independent of later audio changes.
            if (camera) el('Monitor').checked = !!audio;
            show(camera ? 'Stop Videowall' : 'Stop mirroring','Waiting for the first picture…');
            if (audio && audio.readyState !== 'ended') playWallAudio(audio, id);
            const ready = () => {
              if (generation === id && !stopAudio) status.textContent = 'Connected · Video only';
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
