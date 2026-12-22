// Soundcheck only. A local browser tab and a paired phone share one video feed.
(() => {
  'use strict';
  const tests = window.EncoreTests;
  if (!tests?.youtube && !tests?.share) return;
  const $ = id => document.getElementById(id);
  const monitor = window.EncoreMonitor, devices = navigator.mediaDevices;
  const tools = $('monitorTools'), button = $('shareButton'), deskButton = $('deskMirror');
  const status = $('shareStatus'), report = $('mirrorReport'), help = $('monitorHelp');
  const supported = typeof devices?.getDisplayMedia === 'function';
  const dedicated = monitor.dedicated = tests.share;
  const youtubeOnly = tests.choice === 'youtube';
  const youtubeButton = tests.youtube && $('youtubeShare');
  const youtubeHint = tests.youtube && $('youtubeShareHint');
  const instructions = youtubeHint && youtubeHint.textContent;
  if (dedicated) $('showPhone').hidden = $('showCues').hidden = true;
  const hint = dedicated ? 'Choose the Spotify tab if available. Protected content may appear blank.' : '';
  let request = 0, pending = false, phoneHint;
  const owner = {
    fit: monitor.wideFit,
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
    tools.hidden = phone || (!supported && !dedicated) || (youtubeOnly && !tab && !status.textContent);
    deskButton.hidden = youtubeOnly || phone || !supported;
    help.hidden = phone || !supported;
    if (youtubeButton) {
      youtubeButton.hidden = !supported;
      youtubeButton.disabled = phone;
      youtubeButton.textContent = tab ? $('shareLabel').textContent : 'Share tab or window';
      youtubeHint.textContent = !supported ? 'This browser cannot share a tab or window. Try the playlist options below.' :
        phone ? 'Stop phone mirroring or cancel pairing to share a tab on the stage monitor.' :
        tab ? status.textContent : instructions;
      $('youtubePair').disabled = tab;
    }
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
    show(youtubeOnly ? 'Share tab or window' : 'Tab mirror', message);
  }
  if (!supported) {
    button.hidden = true;
    reset('This browser cannot share a tab or window with Encore. Choose Original in Soundcheck to use manual lyrics.');
    return;
  }
  tools.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.stopPropagation();
  });
  help.textContent = (youtubeOnly ? 'Open Desk → YouTube and share a tab or window' : 'Select Tab mirror and choose a tab or window') +
    ' before entering VR. Exit VR to stop sharing.';
  // A picker can resolve after closing the page or ending an XR session.
  const stop = monitor.stop.bind(monitor);
  monitor.stop = () => { if (pending) reset(); stop() };
  button.onclick = () => toggle(youtubeOnly);
  deskButton.onclick = () => toggle(false);
  if (youtubeButton) youtubeButton.onclick = () => toggle(true);
  async function toggle(youtube) {
    if (pending) return reset();
    if (monitor.owner === owner) return monitor.disconnect('Stopped');
    if (phoneBusy()) return;
    // Preserve the click for the picker. A local share needs no phone link
    // or playlist, and leaves the independent camera receiver alone.
    if ($('desk').open) $('desk').close();
    const id = ++request;
    pending = true;
    show('Cancel sharing', youtube ? 'Choose the YouTube tab or app window.' : 'Choose a tab or window in the browser picker.');
    try {
      const video = {frameRate:{ideal:24,max:30},width:{ideal:1280,max:1920}};
      // Leave the YouTube picker open to both tabs and native app windows.
      if (!youtube) video.displaySurface = 'browser';
      const stream = await devices.getDisplayMedia({
        video,audio:false,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude'
      });
      const fullScreen = stream.getVideoTracks()[0]?.getSettings?.().displaySurface === 'monitor';
      if (id !== request || fullScreen || phoneBusy()) {
        stream.getTracks().forEach(t => t.stop());
        if (id === request) reset(fullScreen ? 'Select a single tab or window. Full-screen sharing is disabled.' : hint);
        return;
      }
      pending = false;
      report.hidden = true;
      owner.retryPreview = youtube;
      if (monitor.attach(stream, owner)) show('Stop sharing', youtube ?
        'Video only on the stage monitor. Enter VR when the picture moves. Quest may blank a hidden window.' :
        'Video only. Exit VR to stop sharing, then open ? for the mirror report.');
    } catch (e) {
      if (id !== request) return;
      reset(e.name === 'NotAllowedError' || e.name === 'AbortError' ?
        'No window shared. Permission was declined or the picker was closed.' :
        e.name === 'InvalidStateError' ? 'Focus Encore and try sharing again before entering VR.' :
        'This browser could not start a mirror. Try a different tab or window.');
    }
  }
  reset();
})();
