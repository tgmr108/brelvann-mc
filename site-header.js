// Solo presentación: no valida, envía ni almacena credenciales.
(() => {
  const dialog = document.getElementById('bv-login-dialog');
  const opener = document.querySelector('[data-bv-login]');
  if (!dialog || !opener || typeof dialog.showModal !== 'function') return;
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    dialog.showModal();
    document.documentElement.classList.add('bv-modal-open');
  });
  dialog.querySelector('[data-bv-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('bv-modal-open');
    opener.focus({preventScroll: true});
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.querySelector('.bv-login-help').addEventListener('click', () => dialog.close());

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
