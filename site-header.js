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
})();
