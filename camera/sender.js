(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pin = $('pin'), connect = $('connect'), start = $('start'), cancel = $('cancel');
  const preview = $('preview'), indicator = $('indicator');
  const supported = window.isSecureContext && navigator.mediaDevices?.getUserMedia &&
    window.RTCPeerConnection && window.Peer && window.EncorePhoneLink;
  let session = null;

  function state(view, message='') {
    const showing = view === 'live';
    $('camera').classList.toggle('active', showing);
    $('viewfinder').hidden = !showing;
    for (const name of ['pair', 'check', 'live']) $(name).hidden = view !== name;
    cancel.hidden = !session;
    cancel.textContent = showing ? 'Stop camera' : 'Cancel';
    pin.disabled = !supported || !!session;
    connect.disabled = pin.disabled || pin.value.length !== 6;
    start.disabled = $('lens').disabled = view !== 'check';
    $('status').hidden = !message;
    $('status').textContent = message;
  }
  const stop = stream => stream?.getTracks().forEach(track => track.stop());
  function reset(message='') {
    const current = session;
    session = null;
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
  async function playPreview() {
    const current = session;
    if (!current?.stream || document.hidden) return;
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
        onMatch(value) {
          if (current !== session) return;
          pin.value = '';
          $('match').textContent = value;
          state('check');
        },
        onLive() {
          if (current !== session || !current.stream) return;
          indicator.textContent = 'Camera live';
          indicator.classList.add('ready');
        },
        onEnd(message) { if (current === session) reset(message) }
      });
    } catch { reset('Could not start pairing. Reload this page and try again.') }
  };
  start.onclick = async () => {
    const current = session;
    if (!current || current.stream || start.disabled) return;
    const rear = $('rear').checked;
    start.disabled = $('lens').disabled = true;
    let capture;
    try {
      capture = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:rear ? {exact:'environment'} : 'user',
          width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:24}},
        audio:false
      });
    } catch (error) {
      if (current !== session) return;
      state('check', error.name === 'NotAllowedError' ? 'Allow camera access in your browser, then try again.' :
        rear ? 'Rear camera unavailable. Try the front camera.' : 'Camera unavailable. Close other camera apps and try again.');
      return;
    }
    if (current !== session) { stop(capture); return }
    const [track] = capture.getVideoTracks();
    for (const other of capture.getTracks()) if (other !== track) other.stop();
    if (!track || track.readyState === 'ended') { state('check','No live camera. Try again.'); return }
    try {
      current.stream = new MediaStream([track]);
      const facing = track.getSettings?.().facingMode;
      preview.classList.toggle('front', facing ? facing === 'user' : !rear);
      preview.srcObject = current.stream;
      indicator.textContent = 'Connecting…';
      indicator.classList.remove('ready');
      state('live');
      playPreview();
      keepAwake();
      await current.link.share(current.stream);
    } catch {
      stop(capture);
      if (current === session) reset('Could not send video. Pair again with a new camera code.');
    }
  };
  cancel.onclick = () => reset(session?.stream ? 'Camera stopped.' : 'Pairing canceled.');
  window.addEventListener('pagehide', () => reset());
  state('pair',supported ? '' : 'Camera access is unavailable. Open this page in Safari or Chrome over HTTPS.');
})();
