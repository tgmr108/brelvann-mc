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

// Public status only; no account or Discord credentials are used.
(() => {
  const panel = document.querySelector('[data-server-status]');
  if (!panel) return;
  const result = panel.querySelector('[data-status-result]');
  const time = panel.querySelector('[data-status-time]');
  const endpoint = 'https://api.mcsrvstat.us/3/' + encodeURIComponent(panel.dataset.address);
  let busy = false;
  let nextRequest = 0;

  async function update() {
    if (busy || Date.now() < nextRequest) return;
    busy = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('Status unavailable');
      const data = await response.json();
      if (typeof data.online !== 'boolean') throw new Error('Invalid status');
      const cachedAt = data.debug?.cachetime;
      if (!Number.isFinite(cachedAt) || cachedAt <= 0 || Date.now() - cachedAt * 1000 > 600000 || cachedAt * 1000 - Date.now() > 60000) {
        throw new Error('Status out of date');
      }
      if (data.online) {
        const count = data.players?.online;
        if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid player count');
        result.textContent = count === 0
          ? 'Sé el primero en entrar. Tu aventura empieza aquí.'
          : count === 1
            ? 'Únete al jugador que ya está conectado.'
            : 'Únete a los ' + count + ' jugadores conectados.';
        panel.dataset.state = 'online';
      } else {
        result.textContent = 'Únete y construye tu próxima historia.';
        panel.dataset.state = 'unavailable';
      }
      time.textContent = data.online ? 'Recuento aproximado · actualización cada 5 minutos.' : 'Estado del servidor no disponible.';
      time.title = 'Fuente: mcsrvstat.us · Consulta del ' + new Date(cachedAt * 1000).toLocaleString('es-ES');
    } catch {
      panel.dataset.state = 'unavailable';
      result.textContent = 'Únete y construye tu próxima historia.';
      time.textContent = 'Recuento de jugadores no disponible.';
      time.title = '';
    } finally {
      clearTimeout(timeout);
      busy = false;
      nextRequest = Date.now() + 60000;
    }
  }
  setInterval(() => { if (!document.hidden) update(); }, 300000);
  update();
})();
