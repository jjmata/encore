// Soundcheck only. A local browser tab and a paired phone share one video feed.
(() => {
  'use strict';
  const tests = window.EncoreTests;
  if (!tests?.dev && !tests?.share) return;
  const $ = id => document.getElementById(id);
  const monitor = window.EncoreMonitor, devices = navigator.mediaDevices;
  const tools = $('monitorTools'), button = $('shareButton'), deskButton = $('deskMirror');
  const status = $('shareStatus'), report = $('mirrorReport'), help = $('monitorHelp');
  const supported = typeof devices?.getDisplayMedia === 'function';
  const dedicated = monitor.dedicated = tests.share;
  if (dedicated) $('showPhone').hidden = $('showCues').hidden = true;
  const hint = dedicated ? 'Choose the Spotify tab if available. Protected content may appear blank.' : '';
  let request = 0, pending = false, phoneHint;
  const owner = {
    fit: {x:-.94, y:.94, z:-8.33, width:1.30, height:.74, tilt:22, yaw:35},
    preview: $('mirrorPreview'),
    report(text) { report.textContent = text; report.hidden = false },
    ended(reason) {
      const messages = {
        'Stopped': hint,
        'Source ended': 'The browser ended sharing.',
        'Hidden timeout': 'Sharing ended while the headset was inactive.'
      };
      reset(messages[reason] ?? 'Could not display this source. Try a smaller tab or window.');
    }
  };
  const phoneBusy = () => !!monitor.phone?.pending || (monitor.live && monitor.owner !== owner);
  monitor.syncTabs = () => {
    const phone = phoneBusy(), tab = pending || monitor.owner === owner;
    tools.hidden = phone || (!supported && !dedicated);
    deskButton.hidden = help.hidden = phone || !supported;
    for (const row of document.querySelectorAll('.lyricKey')) row.hidden = monitor.active;
    if (monitor.phone) {
      const action = $('phoneAction'), note = $('phoneStatus');
      if (tab && !action.disabled) {
        phoneHint = note.textContent;
        note.textContent = 'Stop tab sharing before pairing a phone.';
      } else if (!tab && action.disabled) note.textContent = phoneHint;
      action.disabled = tab;
    }
  };
  function show(label, message) {
    $('shareLabel').textContent = deskButton.textContent = label;
    status.textContent = message;
    status.hidden = !message;
    tools.classList.toggle('sharing', pending || monitor.owner === owner);
    tools.classList.toggle('compact', !dedicated && !message);
    monitor.syncTabs();
  }
  function reset(message = hint) {
    request++;
    pending = false;
    show('Tab mirror', message);
  }
  if (!supported) {
    button.hidden = true;
    reset('This browser cannot share a tab or window with Encore. Choose Original in Soundcheck to use manual lyrics.');
    return;
  }
  tools.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.stopPropagation();
  });
  help.textContent = 'Select Tab mirror and choose the Spotify tab before entering VR. Exit VR to stop sharing.';
  // A picker can resolve after closing the page or ending an XR session.
  const stop = monitor.stop.bind(monitor);
  monitor.stop = () => { if (pending) reset(); stop() };
  deskButton.onclick = () => {
    if ($('desk').open) $('desk').close();
    return button.onclick();
  };
  button.onclick = async () => {
    if (pending) return reset();
    if (monitor.owner === owner) return monitor.disconnect('Stopped');
    if (phoneBusy()) return;
    const id = ++request;
    pending = true;
    show('Cancel sharing', 'Choose the Spotify tab or another window in the browser picker.');
    try {
      const stream = await devices.getDisplayMedia({
        video:{displaySurface:'browser',frameRate:{ideal:24,max:30},width:{ideal:1280,max:1920}},
        audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude'
      });
      const fullScreen = stream.getVideoTracks()[0]?.getSettings?.().displaySurface === 'monitor';
      if (id !== request || fullScreen || phoneBusy()) {
        stream.getTracks().forEach(t => t.stop());
        if (id === request) reset(fullScreen ? 'Select a single tab or window. Full-screen sharing is disabled.' : hint);
        return;
      }
      pending = false;
      report.hidden = true;
      if (monitor.attach(stream, owner)) show('Stop sharing', 'Video only. Exit VR to stop sharing, then open ? for the mirror report.');
    } catch (e) {
      if (id !== request) return;
      reset(e.name === 'NotAllowedError' || e.name === 'AbortError' ?
        'No window shared. Permission was declined or the picker was closed.' :
        'This browser could not start a mirror. Try a different tab or window.');
    }
  };
  reset();
})();
