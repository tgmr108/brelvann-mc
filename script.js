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

// Public aggregate count only. Dynmap's hidden player list is never used.
(() => {
  const panel = document.querySelector('[data-server-status]');
  if (!panel) return;
  const result = panel.querySelector('[data-status-result]');
  const time = panel.querySelector('[data-status-time]');
  const fallbackEndpoint = 'https://api.mcsrvstat.us/3/' + encodeURIComponent(panel.dataset.address);
  let busy = false;
  let nextRequest = 0;
  let fallbackCache;
  let serverClockOffset = 0;

  function validCount(count) {
    return Number.isSafeInteger(count) && count >= 0;
  }
  function recent(timestamp, maxAge) {
    const now = Date.now() + serverClockOffset;
    return Number.isFinite(timestamp) && timestamp > 0 && now - timestamp <= maxAge && timestamp - now <= 60000;
  }
  async function readJson(endpoint) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      // HTTP Date provides a reference independent of the visitor's device clock.
      const serverDate = Date.parse(response.headers.get('Date'));
      if (Number.isFinite(serverDate)) serverClockOffset = serverDate - Date.now();
      if (!response.ok) throw new Error('Status unavailable');
      return await response.json();
    } finally { clearTimeout(timeout); }
  }
  async function readCount() {
    try {
      const data = await readJson('/map/up/world/world/0');
      if (!validCount(data.currentcount) || !recent(data.timestamp, 120000)) throw new Error('Invalid live count');
      return { count: data.currentcount, timestamp: data.timestamp, live: true };
    } catch {
      if (fallbackCache && recent(fallbackCache.timestamp, 300000)) return fallbackCache;
      const data = await readJson(fallbackEndpoint);
      if (data.online !== true || !validCount(data.players?.online) || !recent(data.debug?.cachetime * 1000, 600000)) throw new Error('Invalid fallback count');
      fallbackCache = { count: data.players.online, timestamp: data.debug.cachetime * 1000, live: false };
      return fallbackCache;
    }
  }
  async function update() {
    if (busy || Date.now() < nextRequest) return;
    busy = true;
    try {
      const data = await readCount();
      result.textContent = data.count === 0
        ? '0 jugadores conectados. Sé el primero en entrar.'
        : data.count === 1
          ? 'Únete al jugador que ya está conectado.'
          : 'Únete a los ' + data.count + ' jugadores conectados.';
      panel.dataset.state = 'online';
      time.textContent = data.live ? 'Recuento aproximado · actualización cada 30 segundos.' : 'Recuento de respaldo · puede llevar hasta 5 minutos de retraso.';
      time.title = 'Fuente: ' + (data.live ? 'Dynmap de Brelvann' : 'mcsrvstat.us') + ' · Consulta del ' + new Date(data.timestamp).toLocaleString('es-ES');
    } catch {
      panel.dataset.state = 'unavailable';
      result.textContent = 'Únete y construye tu próxima historia.';
      time.textContent = 'Recuento de jugadores no disponible.';
      time.title = '';
    } finally {
      busy = false;
      nextRequest = Date.now() + 30000;
    }
  }
  setInterval(() => { if (!document.hidden) update(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  update();
})();
