// API canónica api-v1.md. Tokens únicamente en memoria, sin reintentos de mutaciones.
export class AuthError extends Error {
  constructor(code) { super(code); this.code = code; }
}
export class AuthClient {
  constructor(fetcher = globalThis.fetch.bind(globalThis)) {
    this.fetcher = fetcher;
    this.context = null;
  }
  async request(path, body, csrfToken = this.context?.csrfToken) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), body ? 15000 : 8000);
    try {
      const options = {method:body ? 'POST' : 'GET',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{Accept:'application/json'}};
      if (body) {
        if (!csrfToken || !/^[a-f0-9]{64}$/.test(csrfToken)) throw new AuthError('SERVICE_UNAVAILABLE');
        options.headers['Content-Type'] = 'application/json';
        options.headers['X-CSRF-Token'] = csrfToken;
        options.body = JSON.stringify(body);
      }
      const response = await this.fetcher(path, options);
      if (!response.headers.get('Content-Type')?.includes('application/json')) throw new AuthError('SERVICE_UNAVAILABLE');
      const data = await response.json();
      if (!response.ok || data?.ok !== true) {
        const code = typeof data?.error?.code === 'string' ? data.error.code : 'SERVICE_UNAVAILABLE';
        // La cookie de recuperación es independiente: su ausencia no invalida
        // el contexto anónimo usado para canjear deliberadamente el enlace.
        if ((code === 'CSRF_FAILED' && csrfToken === this.context?.csrfToken) || (code === 'UNAUTHENTICATED' && (path === '/api/v1/me' || path.startsWith('/api/v1/auth/') || path === '/api/v1/password/change' || path === '/api/v1/email/start'))) this.context = null;
        throw new AuthError(code);
      }
      return data;
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('SERVICE_UNAVAILABLE');
    } finally { clearTimeout(timer); }
  }
  async refresh() {
    this.context = null;
    const data = await this.request('/api/v1/auth/context');
    if (typeof data.authenticated !== 'boolean' || typeof data.csrfToken !== 'string' || !/^[a-f0-9]{64}$/.test(data.csrfToken) || typeof data.capabilities?.authmeLogin !== 'boolean') throw new AuthError('SERVICE_UNAVAILABLE');
    this.context = data;
    return data;
  }
  async me() {
    const data = await this.request('/api/v1/me');
    const user = data.user;
    if (!this.context?.authenticated || data.capabilities?.profile !== true || !user || !['nickName','subjectId','serverId','identityKind','accessState'].every(key => typeof user[key] === 'string' && user[key].length > 0 && user[key].length <= 256) || !['confirmed','unavailable'].includes(user.rankState) || !['confirmed','unlinked','conflict','unavailable'].includes(user.linkState) || !(user.rankState === 'unavailable' ? user.globalRank === null : typeof user.globalRank === 'string' && user.globalRank.length > 0 && user.globalRank.length <= 256) || typeof user.discordLinked !== 'boolean') throw new AuthError('SERVICE_UNAVAILABLE');
    return data;
  }
  async login(nickName, password) {
    if (this.context?.capabilities?.authmeLogin !== true) throw new AuthError('SERVICE_UNAVAILABLE');
    const data = await this.request('/api/v1/auth/login', {user:{nickName,password}});
    if (data.authenticated !== true) throw new AuthError('SERVICE_UNAVAILABLE');
    await this.refresh();
    return this.me();
  }
  async logout() {
    const data = await this.request('/api/v1/auth/logout', {});
    if (data.authenticated !== false) throw new AuthError('SERVICE_UNAVAILABLE');
    this.context = null;
    return this.refresh();
  }
}
