// Each soundcheck starts from a fresh page. No experiment carries into the next.
(() => {
  'use strict';
  if (!window.EncoreConfig?.soundcheck || !['http:', 'https:'].includes(location.protocol)) return;
  const $ = id => document.getElementById(id);
  const menu = $('testMenu');
  const requested = new URLSearchParams(location.search).get('test');
  const choice = ['share', 'phone'].includes(requested) ? requested : 'original';
  window.EncoreTests = {
    choice, phone: choice === 'phone', share: choice === 'share',
    get shown() { return menu.open; }
  };
  const link = $('try-' + choice);
  link.setAttribute('aria-current','page');
  $('testName').textContent = choice === 'original' ? 'Tests' : link.querySelector('strong').textContent;
  $('labBtn').hidden = false;
  $('labBtn').onclick = () => { menu.showModal(); link.focus(); };
  $('labClose').onclick = () => menu.close();
  menu.addEventListener('keydown', e => e.stopPropagation());
})();
