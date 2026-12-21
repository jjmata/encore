// Only an explicit URL opts this page into Soundcheck. Nothing is persisted.
(() => {
  'use strict';
  if (!window.EncoreConfig?.soundcheck || !['http:', 'https:'].includes(location.protocol)) return;
  const query = new URLSearchParams(location.search);
  const dev = ['', '1', 'true'].includes(query.get('dev'));
  const choice = dev ? 'dev' : query.get('test');
  if (!dev && !['original', 'phone', 'share', 'videowall', 'mixer', 'pa', 'youtube'].includes(choice)) return;

  const $ = id => document.getElementById(id);
  const menu = $('testMenu');
  const tests = window.EncoreTests = {
    choice, dev,
    videowall: dev || choice === 'videowall',
    youtube: dev || choice === 'youtube',
    mixer: dev || choice === 'mixer',
    pa: dev || choice === 'pa',
    // The dedicated shortcuts change the starting view. In dev both sources
    // are available, so the user can choose one without reloading.
    phone: choice === 'phone', share: choice === 'share',
    get shown() { return menu.open; }
  };
  for (const el of document.querySelectorAll('[data-test]')) el.hidden = !tests[el.dataset.test];

  // Keep the requested stage and lighting when comparing versions.
  for (const item of menu.querySelectorAll('a')) {
    const url = new URL(item.href);
    for (const key of ['stage', 'time']) if (query.has(key)) url.searchParams.set(key, query.get(key));
    item.href = url.href;
  }
  const link = $('try-' + choice);
  link.setAttribute('aria-current','page');
  $('testName').textContent = dev ? 'Dev' : link.querySelector('strong').textContent;
  $('labBtn').hidden = false;
  $('labBtn').onclick = () => { menu.showModal(); link.focus(); };
  $('labClose').onclick = () => menu.close();
  menu.addEventListener('keydown', e => e.stopPropagation());
})();
