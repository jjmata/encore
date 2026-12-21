(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pin = $('pin'), connect = $('connect'), share = $('share'), cancel = $('cancel');
  let link = null, clock;
  const supported = window.isSecureContext && navigator.mediaDevices?.getDisplayMedia &&
    window.RTCPeerConnection && window.Peer && window.EncorePhoneLink;
  function state(view, message='') {
    for (const name of ['pair','check','live']) $(name).hidden = view !== name;
    cancel.hidden = view === 'pair' && !link;
    cancel.textContent = view === 'live' ? 'Stop sharing' : 'Cancel';
    pin.disabled = !supported || !!link;
    connect.disabled = pin.disabled || pin.value.length !== 6;
    share.disabled = view !== 'check';
    $('status').hidden = !message;
    $('status').textContent = message;
  }
  function reset(message='') {
    clearInterval(clock); clock = null;
    link?.close(); link = null;
    pin.value = $('match').textContent = '';
    state('pair', message);
  }
  pin.oninput = () => {
    pin.value = pin.value.replace(/\D/g,'').slice(0,6);
    connect.disabled = pin.value.length !== 6;
  };
  $('pair').onsubmit = e => {
    e.preventDefault();
    if (link || !supported || !/^\d{6}$/.test(pin.value)) return;
    try {
      link = window.EncorePhoneLink({
        code:pin.value,
        onMatch(value) {
          pin.value = '';
          $('match').textContent = value;
          state('check');
        },
        onLive() {
          if (clock) return;
          const start = Date.now();
          state('live');
          $('timer').textContent = '00:00';
          clock = setInterval(() => {
            const elapsed = Math.floor((Date.now()-start)/1000);
            $('timer').textContent = [Math.floor(elapsed/60),elapsed%60].map(v => String(v).padStart(2,'0')).join(':');
          },1000);
        },
        onEnd:reset
      });
      state('pair','Finding your stage…');
    } catch { reset('Could not start pairing. Reload this page and try again.') }
  };
  share.onclick = async () => {
    if (!link || share.disabled) return;
    const current = link;
    share.disabled = true;
    try {
      // Safari needs a fresh tap. No asynchronous work before the picker.
      const screen = await navigator.mediaDevices.getDisplayMedia({video:true, audio:false});
      if (link !== current) { screen.getTracks().forEach(t => t.stop()); return }
      // Quality hints are optional. An unsupported hint must never leave
      // an authorized capture running without a Stop control.
      try {
        const track = screen.getVideoTracks()[0];
        if (track && 'contentHint' in track) track.contentHint = 'detail';
        track?.applyConstraints?.({width:{max:1600},height:{max:1600},frameRate:{max:24}}).catch(() => {});
      } catch {}
      state('check','Connecting video…');
      share.disabled = true;
      current.share(screen);
    } catch (err) {
      if (link !== current) return;
      state('check',err.name === 'NotAllowedError' || err.name === 'AbortError'
        ? 'Nothing shared. Tap Share screen to try again.'
        : 'Could not share this screen. Open the page directly in Safari and try again.');
    }
  };
  cancel.onclick = () => reset('Disconnected.');
  // Switching to the music app is expected. Only navigation ends the link.
  window.addEventListener('pagehide', () => reset());
  state('pair',supported ? '' : 'Screen sharing is unavailable here. Open this link directly in Safari on iOS 27 or later over HTTPS.');
})();
