(() => {
  'use strict';
  // The same HTML also ships as a download and can be hosted by forks.
  const {analyticsSite: site, analyticsId: id} = window.EncoreConfig || {};
  if (!site || !/^G-[A-Z0-9]+$/.test(id) || location.protocol !== 'https:' || !site.endsWith('/')) return;
  const page = location.origin + location.pathname;
  if (page !== site && page !== site + 'index.html') return;

  const cookiePath = new URL(site).pathname;
  const key = 'encore.analytics.v1';
  const prompt = document.getElementById('visits');
  const settings = document.getElementById('visitSettings');
  const status = document.getElementById('visitStatus');
  const reset = document.getElementById('resetVisits');
  let started = false, enabled = false;
  const sent = new Set();

  function deviceGroup() {
    const ua = navigator.userAgent || '';
    // Quest Browser can report X11/Linux in desktop mode or Android in mobile mode.
    if (/\b(?:OculusBrowser|Quest)\b/i.test(ua)) return 'Quest';
    if (/\b(?:VR|PicoBrowser|Pico|Wolvic|VisionOS)\b/i.test(ua)) return 'Other';
    if (/Android|Mobile|iPhone|iPad|iPod/i.test(ua) || navigator.userAgentData?.mobile ||
        (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'Mobile';
    return /Windows NT|Macintosh|X11|CrOS|Linux x86/i.test(ua) ? 'Desktop' : 'Other';
  }

  function gtag() { window.dataLayer.push(arguments); }

  function start() {
    if (started) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    const device = deviceGroup();
    function once(name) {
      if (!enabled || sent.has(name)) return;
      sent.add(name);
      // A blocked or unavailable tag must never interrupt the mic or XR render loop.
      try { gtag('event', name, {encore_device: device}); } catch {}
    }
    window.EncoreStats = {
      micEnabled: () => once('mic_enabled'),
      vrEntered: () => once('vr_entered'),
      vrWithMic: () => once('vr_with_mic')
    };
    gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', id, {
      send_page_view: false,
      page_location: site,
      page_referrer: document.referrer ? new URL(document.referrer).origin : '',
      cookie_path: cookiePath, cookie_prefix: 'encore',
      allow_google_signals: false, allow_ad_personalization_signals: false
    });
    once('page_view');
    const tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(tag);
  }

  function apply(choice) {
    // An earlier "allow" covered visits only. Ask again, preserving prior refusals.
    enabled = choice === 'usage';
    const decided = enabled || choice === 'decline';
    prompt.hidden = decided;
    settings.hidden = false;
    status.textContent = enabled ? 'Allowed' : decided ? 'Declined' : 'Off';
    reset.hidden = !decided;
    window['ga-disable-' + id] = !enabled;
    if (enabled) start();
    else if (started) {
      for (const pair of document.cookie.split(';')) {
        const name = pair.trim().split('=')[0];
        if (/^encore_+ga(?:_|$)/.test(name)) {
          document.cookie = name + '=; Max-Age=0; Path=' + cookiePath + '; Secure';
        }
      }
    }
  }

  function choose(choice) {
    try {
      if (choice) localStorage.setItem(key, choice);
      else localStorage.removeItem(key);
    } catch { /* The choice still works for this page when storage is blocked. */ }
    apply(choice);
  }

  document.getElementById('allowVisits').onclick = () => choose('usage');
  document.getElementById('declineVisits').onclick = () => choose('decline');
  prompt.addEventListener('keydown', e => {
    if (e.code === 'Space') e.stopPropagation();
  });
  reset.onclick = () => {
    choose(null);
    document.getElementById('manual').close();
    document.getElementById('declineVisits').focus();
  };
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) apply(e.newValue);
  });
  let choice;
  try { choice = localStorage.getItem(key); } catch {}
  apply(choice);
})();
