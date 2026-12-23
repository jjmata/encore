(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pin = $('pin'), connect = $('connect'), start = $('start'), cancel = $('cancel');
  const preview = $('preview'), indicator = $('indicator'), shareScreen = $('shareScreen');
  const includeAudio = $('includeAudio');
  const cameraAvailable = typeof navigator.mediaDevices?.getUserMedia === 'function';
  const screenAvailable = typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  const supported = window.isSecureContext && (cameraAvailable || screenAvailable) &&
    window.RTCPeerConnection && window.Peer && window.EncorePhoneLink;
  let session = null;

  function shareLabel() {
    shareScreen.textContent = !session?.wallAudio ? 'Share screen' :
      includeAudio.checked ? 'Share screen with audio' : 'Share screen without audio';
  }
  includeAudio.onchange = () => {
    shareLabel();
    $('status').hidden = true;
  };
  function state(view, message='') {
    const showing = view === 'live';
    const screen = session?.kind === 'screen';
    $('camera').classList.toggle('active', showing);
    $('camera').classList.toggle('screen', showing && screen);
    // A live screen preview on the sender may recursively capture itself.
    // Check it in Desk instead, then switch to the visuals app.
    $('viewfinder').hidden = !showing || screen;
    $('cameraLiveHint').hidden = screen;
    $('screenLiveHint').hidden = !screen;
    $('cameraChoice').hidden = !cameraAvailable;
    $('screenUnsupported').hidden = screenAvailable;
    $('screenIntro').hidden = !screenAvailable;
    $('audioChoice').hidden = !screenAvailable || !session?.wallAudio;
    $('audioUnavailable').hidden = view !== 'check' || !screenAvailable || !!session?.wallAudio;
    shareLabel();
    for (const name of ['pair', 'check', 'live']) $(name).hidden = view !== name;
    cancel.hidden = !session;
    cancel.textContent = showing ? (screen ? 'Stop sharing' : 'Stop camera') : 'Cancel';
    pin.disabled = !supported || !!session;
    connect.disabled = pin.disabled || pin.value.length !== 6;
    start.disabled = $('lens').disabled = view !== 'check' || !cameraAvailable || !!session?.requestingCapture;
    includeAudio.disabled = shareScreen.disabled = view !== 'check' || !screenAvailable || !!session?.requestingCapture;
    $('status').hidden = !message;
    $('status').textContent = message;
  }
  const stop = stream => stream?.getTracks().forEach(track => track.stop());
  function liveLabel(current) {
    if (current.kind === 'camera') return 'Camera live';
    return current.stream.getAudioTracks().some(t => t.readyState === 'live') ? 'Screen + audio live' : 'Screen live · Video only';
  }
  function reset(message='') {
    const current = session;
    session = null;
    current?.orientationCleanup?.();
    current?.link?.close();
    stop(current?.stream);
    current?.lock?.release().catch(() => {});
    preview.pause();
    preview.srcObject = null;
    $('resume').hidden = true;
    pin.value = $('match').textContent = '';
    state('pair', message);
  }
  // A wake lock is optional. A late grant belongs only to the original session.
  async function keepAwake() {
    const current = session;
    if (!current?.stream || current.lock || current.requesting || document.hidden || !navigator.wakeLock) return;
    current.requesting = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (current !== session || document.hidden) { await lock.release(); return }
      current.lock = lock;
      lock.addEventListener('release', () => { current.lock = null }, {once:true});
    } catch {} finally { current.requesting = false }
  }
  // Entire-device captures may keep their original coded aspect even
  // after iOS rotates the display. Pass just the orientation to the paired
  // receiver, never screen contents beyond the existing video track.
  function watchOrientation(current, track) {
    const settings = track.getSettings?.() || {};
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
      (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
    if (!ios || (settings.displaySurface && settings.displaySurface !== 'monitor')) return;
    const orientation = window.screen?.orientation;
    let last;
    function update() {
      if (session !== current) return;
      const raw = orientation?.angle ?? window.orientation;
      if (!Number.isFinite(raw)) return;
      const angle = ((raw % 360) + 360) % 360;
      if (![0,90,180,270].includes(angle)) return;
      const type = orientation?.type;
      const landscape = type ? type.startsWith('landscape') : (angle===90 || angle===270);
      const next = angle+':'+landscape;
      if (next === last) return;
      if (current.link.orientation?.(angle, landscape)) last = next;
    }
    orientation?.addEventListener?.('change',update);
    window.addEventListener('orientationchange',update);
    document.addEventListener('visibilitychange',update);
    current.orientationCleanup = () => {
      orientation?.removeEventListener?.('change',update);
      window.removeEventListener('orientationchange',update);
      document.removeEventListener('visibilitychange',update);
    };
    update();
  }
  async function playPreview() {
    const current = session;
    if (!current?.stream || current.kind === 'screen' || document.hidden) return;
    $('resume').hidden = true;
    try { await preview.play() }
    catch { if (current === session) $('resume').hidden = false }
  }
  $('resume').onclick = playPreview;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { keepAwake(); playPreview() }
  });
  pin.oninput = () => {
    pin.value = pin.value.replace(/\D/g,'').slice(0,6);
    connect.disabled = pin.disabled || pin.value.length !== 6;
  };
  $('pair').onsubmit = event => {
    event.preventDefault();
    if (session || !supported || !/^\d{6}$/.test(pin.value)) return;
    const current = session = {};
    state('pair','Finding your stage…');
    try {
      current.link = window.EncorePhoneLink({
        role:'camera', code:pin.value,
        onMatch(value, _youtube, wallAudioSupported) {
          if (current !== session) return;
          current.wallAudio = wallAudioSupported === true;
          includeAudio.checked = false;
          pin.value = '';
          $('match').textContent = value;
          state('check');
        },
        onLive() {
          if (current !== session || !current.stream) return;
          current.live = true;
          indicator.textContent = liveLabel(current);
          indicator.classList.add('ready');
        },
        onEnd(message) { if (current === session) reset(current.kind === 'screen' && /camera/i.test(message) ? 'Videowall screen sharing stopped.' : message) }
      });
    } catch { reset('Could not start pairing. Reload this page and try again.') }
  };
  start.onclick = () => beginCapture('camera');
  shareScreen.onclick = () => beginCapture('screen');
  async function beginCapture(kind) {
    const current = session;
    const screen = kind === 'screen';
    if (!current || current.stream || current.requestingCapture || (screen ? shareScreen.disabled : start.disabled)) return;
    const rear = $('rear').checked;
    const wantAudio = screen && current.wallAudio && includeAudio.checked;
    current.requestingCapture = true;
    current.kind = kind;
    start.disabled = $('lens').disabled = shareScreen.disabled = includeAudio.disabled = true;
    let capture;
    try {
      // The share picker must run synchronously from the user's tap.
      capture = screen
        ? await navigator.mediaDevices.getDisplayMedia(wantAudio ? {
          video:{displaySurface:'browser'}, audio:{suppressLocalAudioPlayback:true},
          audioSelection:'preferred', windowAudio:'window', systemAudio:'exclude',
          monitorTypeSurfaces:'exclude', selfBrowserSurface:'exclude'
        } : {video:true,audio:false})
        : await navigator.mediaDevices.getUserMedia({
        video:{facingMode:rear ? {exact:'environment'} : 'user',
          width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:24}},
        audio:false
      });
    } catch (error) {
      if (current !== session) return;
      current.requestingCapture = false;
      state('check', screen ? (error.name === 'NotAllowedError' || error.name === 'AbortError'
        ? 'Nothing shared. Tap Share screen to try again.'
        : 'Screen sharing unavailable. Keep this page in front and check screen recording permission.') :
        error.name === 'NotAllowedError' ? 'Allow camera access in your browser, then try again.' :
        rear ? 'Rear camera unavailable. Try the front camera.' : 'Camera unavailable. Close other camera apps and try again.');
      return;
    }
    if (current !== session) { stop(capture); return }
    current.requestingCapture = false;
    const [track] = capture.getVideoTracks();
    const audio = wantAudio && capture.getAudioTracks().find(t => t.readyState === 'live');
    for (const other of capture.getTracks()) if (other !== track && other !== audio) other.stop();
    if (!track || track.readyState === 'ended') { stop(capture); state('check',screen ? 'No screen selected. Try again.' : 'No live camera. Try again.'); return }
    if (wantAudio && !audio) {
      // Don't commit the one-shot WebRTC offer to a silent picture. Release
      // capture immediately and retry on a fresh click within this pairing.
      const surface = track.getSettings?.().displaySurface;
      stop(capture);
      const reason = surface === 'browser' ? 'The tab had no audio track. Turn on Share tab audio in the picker.' :
        surface === 'window' ? 'The window had no audio track. Open YouTube in a regular Chrome tab and choose it under Chrome Tab.' :
        'No audio track was returned. Open both pages in Chrome and select the YouTube tab with Share tab audio on.';
      state('check', reason + ' Still paired. Try again or uncheck Include audio for video only.');
      return;
    }
    try {
      current.stream = new MediaStream(audio ? [track,audio] : [track]);
      if (audio) {
        audio.addEventListener('ended', () => {
          if (current !== session) return;
          if (current.live) indicator.textContent = liveLabel(current);
          state('live','Audio sharing stopped. Screen sharing continues.');
        }, {once:true});
      }
      if (screen) {
        // Do not constrain screen width/height: iOS may need to swap them
        // when the device rotates. Hints are best-effort;
        // unsupported constraints must not remove the stop control.
        try {
          if ('contentHint' in track) track.contentHint = 'detail';
          track.applyConstraints?.({frameRate:{max:30}}).catch(() => {});
          if (audio && 'contentHint' in audio) audio.contentHint = 'music';
        } catch {}
      } else {
        const facing = track.getSettings?.().facingMode;
        preview.classList.toggle('front', facing ? facing === 'user' : !rear);
        preview.srcObject = current.stream;
      }
      indicator.textContent = 'Connecting…';
      indicator.classList.remove('ready');
      state('live');
      playPreview();
      keepAwake();
      await current.link.share(current.stream, audio ? {screenAudio:true} : undefined);
      if (screen && current === session) watchOrientation(current, track);
    } catch {
      stop(capture);
      if (current === session) reset('Could not send video. Pair again with a new Videowall code.');
    }
  }
  cancel.onclick = () => reset(session?.stream ? (session.kind === 'screen' ? 'Screen sharing stopped.' : 'Camera stopped.') : 'Pairing canceled.');
  window.addEventListener('pagehide', () => reset());
  state('pair',supported ? '' : 'Video capture is unavailable. Open this page in Safari or Chrome over HTTPS.');
})();
