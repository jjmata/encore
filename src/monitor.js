// Each screen gets its own stream, preview, XR state and teardown.
(() => {
  'use strict';
  const release = stream => stream?.getTracks().forEach(track => track.stop());
  function receiver(label) {
    let current = null, xrState = '', orientation = null, alignedAngle = null, manual = 0;
    const camera = label === 'Stage camera';
    const monitor = {
      fit: null, source: null, rotation: 0,
      setOrientation(value) {
        if (!camera || !value || ![0,90,180,270].includes(value.angle) || typeof value.landscape !== 'boolean') return;
        orientation = value;
        this.fitVideo();
      },
      rotateWall(reset = false) {
        if (!camera || !current) return;
        manual = reset ? 0 : (manual+90)%360;
        this.fitVideo();
      },
      get live() { return !!current },
      get active() { return this.live || !!this.dedicated },
      get owner() { return current?.owner },
      attach(stream, owner) {
        const [track] = stream.getVideoTracks();
        const audio = camera && owner === this.phone && owner.wallAudio && stream.getAudioTracks?.()[0];
        if (current || !track || track.readyState === 'ended' || stream.getTracks().length !== (audio ? 2 : 1)) {
          release(stream);
          owner.ended('Expected one live video track. Try again.');
          return;
        }
        const video = document.createElement('video');
        video.muted = video.playsInline = video.disablePictureInPicture = video.disableRemotePlayback = true;
        const slot = current = {stream, video, owner, audio};
        const finish = reason => { if (current === slot) this.disconnect(reason) };
        try {
          this.fit = owner.fit;
          owner.preview.append(video);
          track.addEventListener('ended', () => finish('Source ended'), {once:true});
          video.onresize = () => this.fitVideo(true);
          // XR can pause or rebind the preview. Keep music playing separately.
          if (audio) audio.enabled = xrState !== 'hidden';
          video.srcObject = audio ? new MediaStream([track]) : stream;
          slot.feed = window.createMirrorFeed({monitor, track, video, finish,
            phone: owner === this.phone, retryPreview: owner.retryPreview,
            label, report: text => owner.report?.(text)});
          if (current !== slot) { slot.feed.close('Canceled'); return }
          if (xrState) slot.feed.xrState(xrState);
          this.changed?.();
          return video;
        } catch { finish('Video unavailable') }
      },
      fitVideo(previewResize = false) {
        if (!current) return;
        if (camera) {
          const {video} = current, source = this.source;
          const w = source?.displayWidth || source?.width || video.videoWidth;
          const h = source?.displayHeight || source?.height || video.videoHeight;
          if (!w || !h) return;
          let auto = 0;
          if (orientation && w !== h) {
            // The ordinary decoded video already applies native rotation.
            // Correct only an aspect that is still in the last orientation.
            if ((w>h) === orientation.landscape) alignedAngle = orientation.angle;
            else if (alignedAngle !== null) {
              const delta = (orientation.angle-alignedAngle+360)%360;
              if (delta === 90 || delta === 270) auto = delta;
            }
          }
          const rotation = (auto+manual)%360;
          const changed = this.rotation !== rotation;
          if (changed) { this.rotation = rotation; this.changed?.() }
          if (video.style && (changed || previewResize)) {
            const rotated = rotation === 90 || rotation === 270;
            const width = rotated ? video.clientWidth : 0, height = rotated ? video.clientHeight : 0;
            const scale = rotated ? (width && height ? Math.min(width/height,height/width) : .7) : 1;
            video.style.transform = rotation ? 'rotate('+rotation+'deg) scale('+scale+')' : '';
          }
          return;
        }
        if (!current.owner.rotated) return;
        const {owner, video} = current;
        const source = this.source;
        const w = source?.displayWidth || source?.width || video.videoWidth;
        const h = source?.displayHeight || source?.height || video.videoHeight;
        if (w && h) this.fit = w > h ? owner.rotated : owner.fit;
      },
      disconnect(reason) {
        if (!current) return;
        const {stream, video, feed, owner} = current;
        current = null;
        feed?.close(reason);
        video.onerror = video.onresize = null;
        video.pause(); video.srcObject = null; video.remove();
        release(stream);
        this.source = this.fit = null;
        orientation = alignedAngle = null; manual = this.rotation = 0;
        owner.ended(reason);
        this.changed?.();
      },
      stop() {
        xrState = '';
        this.disconnect('Stopped');
        this.cancelPending?.();
      },
      xrState(state) {
        xrState = state;
        if (current?.audio) current.audio.enabled = state !== 'hidden';
        current?.feed?.xrState(state);
      },
      tick() { current?.feed?.tick(); this.fitVideo() },
      onUpload() { current?.feed?.onUpload() },
      failed() { current?.feed?.failed() }
    };
    window.addEventListener('pagehide', () => monitor.stop());
    return monitor;
  }
  window.EncoreMonitor = receiver('Phone');
  window.EncoreMonitor.wideFit = {x:-.94, y:.94, z:-8.33, width:1.30, height:.74, tilt:22, yaw:35};
  window.EncoreCamera = receiver('Stage camera');
})();
