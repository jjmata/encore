// Each screen gets its own stream, preview, XR state and teardown.
(() => {
  'use strict';
  const release = stream => stream?.getTracks().forEach(track => track.stop());
  function receiver(label) {
    let current = null, xrState = '';
    const monitor = {
      fit: null, source: null,
      get live() { return !!current },
      get active() { return this.live || !!this.dedicated },
      get owner() { return current?.owner },
      attach(stream, owner) {
        const [track] = stream.getVideoTracks();
        if (current || !track || track.readyState === 'ended' || stream.getTracks().length !== 1) {
          release(stream);
          owner.ended('Expected one live video track. Try again.');
          return;
        }
        const video = document.createElement('video');
        video.muted = video.playsInline = video.disablePictureInPicture = video.disableRemotePlayback = true;
        const slot = current = {stream, video, owner};
        const finish = reason => { if (current === slot) this.disconnect(reason) };
        try {
          this.fit = owner.fit;
          owner.preview.append(video);
          track.addEventListener('ended', () => finish('Source ended'), {once:true});
          video.onresize = () => this.fitVideo();
          video.srcObject = stream;
          slot.feed = window.createMirrorFeed({monitor, track, video, finish,
            phone: owner === this.phone, retryPreview: owner.retryPreview,
            label, report: text => owner.report?.(text)});
          if (current !== slot) { slot.feed.close('Canceled'); return }
          if (xrState) slot.feed.xrState(xrState);
          this.changed?.();
          return video;
        } catch { finish('Video unavailable') }
      },
      fitVideo() {
        if (!current?.owner.rotated) return;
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
        owner.ended(reason);
        this.changed?.();
      },
      stop() {
        xrState = '';
        this.disconnect('Stopped');
        this.cancelPending?.();
      },
      xrState(state) { xrState = state; current?.feed?.xrState(state) },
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
