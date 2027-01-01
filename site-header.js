// Presentación y navegación. La autorización real corresponde al backend.
(() => {
  const dialog = document.getElementById('bv-login-dialog');
  const opener = document.querySelector('[data-bv-login]');
  if (!dialog || !opener || typeof dialog.showModal !== 'function') return;
  if (opener.dataset.accountReady !== 'true') opener.querySelector('span').textContent = 'Login';
  let lastOpener = opener;
  function openLogin(trigger = opener) {
    lastOpener = trigger;
    if (dialog.open) return;
    dialog.showModal();
    document.documentElement.classList.add('bv-modal-open');
  }
  document.querySelectorAll('[data-bv-login]').forEach(button => button.addEventListener('click', () => {
    if (opener.dataset.accountReady === 'true') { location.assign('/cuenta/'); return; }
    openLogin(button);
  }));
  dialog.querySelector('[data-bv-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('bv-modal-open');
    lastOpener.focus({preventScroll: true});
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.querySelector('.bv-login-help').addEventListener('click', () => dialog.close());

  let checking = false;
  async function hasVerifiedSession() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const read = async path => {
        const response = await fetch(path, {credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'application/json'}});
        if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return null;
        return response.json();
      };
      const context = await read('/api/v1/auth/context');
      if (context?.ok !== true || context.authenticated !== true) return false;
      const profile = await read('/api/v1/me');
      return profile?.ok === true && profile.capabilities?.profile === true && typeof profile.user?.nickName === 'string';
    } catch { return false; }
    finally { clearTimeout(timeout); }
  }
  document.querySelectorAll('a[href]').forEach(link => {
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || !/^\/(shop|map|cuenta|player)(?:\/|$)/.test(target.pathname)) return;
    link.addEventListener('click', async event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (checking) return;
      checking = true; link.setAttribute('aria-busy','true');
      try {
        if (await hasVerifiedSession()) location.assign(target.pathname + target.search + target.hash);
        else openLogin(link);
      } finally { checking = false; link.removeAttribute('aria-busy'); }
    });
  });

  // El reloj sigue en su nodo original de Dynmap; solo cambia su posición visual.
  const slot = document.querySelector('.bv-world-clock');
  const map = document.getElementById('mcmap');
  if (!slot || !map) return;
  const root = document.documentElement;
  const alignClock = () => {
    const clock = map.querySelector('.largeclock');
    if (!clock) {
      root.classList.remove('bv-clock-integrated');
      return;
    }
    const box = slot.getBoundingClientRect();
    const scale = window.matchMedia('(max-width: 900px)').matches ? 0.65 : 1;
    root.style.setProperty('--bv-clock-left', `${box.left + (box.width - clock.offsetWidth * scale) / 2}px`);
    root.style.setProperty('--bv-clock-top', `${box.top + (box.height - clock.offsetHeight * scale) / 2}px`);
    root.classList.add('bv-clock-integrated');
  };
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; alignClock(); });
  };
  new MutationObserver(schedule).observe(map, {childList: true, subtree: true});
  new ResizeObserver(schedule).observe(slot);
  window.addEventListener('resize', schedule);
  schedule();
})();
