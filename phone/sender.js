(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pin = $('pin'), connect = $('connect'), share = $('share'), cancel = $('cancel');
  let link = null, clock, youtube = false, sharing = false;
  let reverse = new URLSearchParams(location.search).get('direction') !== 'stage';
  const supported = window.isSecureContext && navigator.mediaDevices?.getDisplayMedia &&
    window.RTCPeerConnection && window.Peer && window.EncorePhoneLink;
  function showPlaylist(id) {
    const host = $('player'), external = $('external');
    const frame = document.createElement('iframe');
    frame.title = 'YouTube playlist';
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = 'https://www.youtube-nocookie.com/embed?listType=playlist&list=' + id + '&playsinline=1';
    host.replaceChildren(frame);
    external.href = 'https://www.youtube.com/playlist?list=' + id;
    external.onclick = () => {
      // Stop embedded playback before switching to the YouTube app or tab.
      const back = document.createElement('button');
      back.textContent = 'Return to player';
      back.onclick = () => showPlaylist(id);
      host.replaceChildren(back);
    };
  }
  function state(view, message='') {
    for (const name of ['pair','check','live']) $(name).hidden = view !== name;
    $('screenHint').hidden = youtube;
    $('youtubeNote').hidden = $('tabHint').hidden = !youtube;
    const watching = youtube && view === 'live';
    $('sender').classList.toggle('watching', watching);
    $('external').hidden = $('player').hidden = !watching;
    cancel.hidden = view === 'pair' && !link;
    cancel.textContent = view === 'live' ? 'Stop sharing' : 'Cancel';
    $('forwardPair').hidden = reverse;
    $('reversePair').hidden = !reverse;
    $('direction').disabled = !!link;
    $('direction').textContent = reverse ? 'Enter stage code instead' : 'Show QR instead';
    $('direction').setAttribute?.('aria-pressed', String(reverse));
    $('createQr').disabled = !supported || !!link;
    $('createQr').hidden = !!link;
    $('reverseQr').hidden = !reverse || !link || view !== 'pair' || !$('reverseQr').src;
    pin.disabled = !supported || !!link || reverse;
    connect.disabled = pin.disabled || pin.value.length !== 6;
    share.disabled = view !== 'check';
    $('status').hidden = !message;
    $('status').textContent = message;
  }
  function reset(message='') {
    clearInterval(clock); clock = null;
    sharing = youtube = false;
    $('player').replaceChildren();
    $('external').onclick = null;
    $('external').removeAttribute('href');
    link?.close(); link = null;
    pin.value = $('match').textContent = '';
    $('reverseQr').removeAttribute('src');
    state('pair', message);
  }
  pin.oninput = () => {
    pin.value = pin.value.replace(/\D/g,'').slice(0,6);
    connect.disabled = pin.value.length !== 6;
  };
  $('direction').onclick = () => {
    if (link) return;
    reverse = !reverse;
    state('pair');
  };
  $('pair').onsubmit = e => {
    e.preventDefault();
    if (!reverse) begin(false);
  };
  $('createQr').onclick = () => begin(true);
  function begin(flip) {
    if (link || !supported || flip !== reverse || (!flip && !/^\d{6}$/.test(pin.value))) return;
    try {
      link = window.EncorePhoneLink({
        ...(flip ? {reverse:true} : {code:pin.value}),
        onCode(token) {
          if (!flip || !link || !/^[a-f0-9]{32}$/.test(token)) return;
          // Uppercase alphanumeric mode fits high error correction in the same
          // 33-module symbol as the previous medium-correction byte code.
          const qr = window.qrcode(0,'H');
          qr.addData('ENCORE-PHONE-V1:' + token.toUpperCase(), 'Alphanumeric'); qr.make();
          $('reverseQr').src = qr.createDataURL(8,32);
          state('pair','Phone QR · high contrast. Scan within three minutes.');
        },
        onMatch(value, playlistRequested) {
          youtube = playlistRequested === true;
          pin.value = '';
          $('match').textContent = value;
          state('check');
        },
        onLive(playlist) {
          if (!sharing || clock || !$('player').hidden) return;
          if (youtube) {
            if (typeof playlist !== 'string' || !/^PL[A-Za-z0-9_-]{10,78}$/.test(playlist)) {
              reset('Invalid playlist. Check the link in Desk and pair again.');
              return;
            }
            state('live');
            showPlaylist(playlist);
            return;
          }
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
      state('pair',flip ? 'Creating your QR code…' : 'Finding your stage…');
    } catch { reset('Could not start pairing. Reload this page and try again.') }
  }
  share.onclick = async () => {
    if (!link || share.disabled) return;
    const current = link;
    share.disabled = true;
    try {
      // Safari needs a fresh tap. No asynchronous work before the picker.
      const options = {video:true, audio:false};
      if (youtube) Object.assign(options, {preferCurrentTab:true, selfBrowserSurface:'include'});
      const screen = await navigator.mediaDevices.getDisplayMedia(options);
      if (link !== current) { screen.getTracks().forEach(t => t.stop()); return }
      // Quality hints are optional. An unsupported hint must never leave
      // an authorized capture running without a Stop control.
      try {
        const track = screen.getVideoTracks()[0];
        if (youtube) $('external').textContent = track?.getSettings?.().displaySurface === 'browser'
          ? 'Open outside the shared tab' : 'Open on YouTube';
        if (track && 'contentHint' in track) track.contentHint = 'detail';
        track?.applyConstraints?.({width:{max:1600},height:{max:1600},frameRate:{max:24}}).catch(() => {});
      } catch {}
      state('check','Connecting video…');
      share.disabled = true;
      sharing = true;
      current.share(screen);
    } catch (err) {
      if (link !== current) return;
      sharing = false;
      const hints = {
        NotAllowedError:'Nothing shared. Tap Share screen to try again.',
        AbortError:'Nothing shared. Tap Share screen to try again.',
        InvalidStateError:'Select this tab and keep it in front, then tap Share screen again.',
        NotReadableError:'Screen sharing is unavailable. Check the screen recording permission for your browser.'
      };
      state('check', hints[err.name] || 'Screen sharing failed ('+err.name+'). Try another browser or a different device.');
    }
  };
  cancel.onclick = () => reset('Disconnected.');
  // Switching to the music app is expected. Only navigation ends the link.
  window.addEventListener('pagehide', () => reset());
  state('pair',supported ? '' : 'Screen sharing is unavailable here. Open this link directly in Safari on iOS 27 or later over HTTPS.');
})();
