const address = 'play.brelvann-mc.net';
const status = document.getElementById('copy-status');
let toastTimer;
document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    let message;
    try {
      await navigator.clipboard.writeText(address);
      message = '¡IP copiada! Nos vemos en Brelvann.';
    } catch {
      message = 'Copia esta dirección: ' + address;
    }
    status.textContent = message;
    status.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => status.classList.remove('visible'), 5000);
  });
});
