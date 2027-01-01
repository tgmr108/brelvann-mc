import {AuthError} from './auth-client.mjs';
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
export class SecurityClient {
  constructor(auth) { this.auth=auth; this.resetCSRF=null; }
  require(capability, authenticated=false) {
    if(this.auth.context?.capabilities?.[capability] !== true || (authenticated && this.auth.context.authenticated !== true)) throw new AuthError('SERVICE_UNAVAILABLE');
  }
  async startEmail(email) {
    this.require('emailEnrollment',true);
    const result=await this.auth.request('/api/v1/email/start',{email});
    if(typeof result.flowId !== 'string' || result.flowId.length < 1 || result.flowId.length > 256) throw new AuthError('SERVICE_UNAVAILABLE');
    return result;
  }
  async confirmEmail(token) {
    this.require('emailEnrollment');
    const result=await this.auth.request('/api/v1/email/confirm',{token});
    if(result.state !== 'confirmed') throw new AuthError('SERVICE_UNAVAILABLE');
    return result;
  }
  async requestRecovery(nickName) {
    this.require('recovery');
    return this.auth.request('/api/v1/recovery/request',{nickName});
  }
  async exchange(token) {
    this.require('recovery');
    const result=await this.auth.request('/api/v1/recovery/exchange',{token});
    if(result.restricted !== true) throw new AuthError('SERVICE_UNAVAILABLE');
    return this.resetContext();
  }
  async resetContext() {
    this.resetCSRF=null;
    this.require('recovery');
    const result=await this.auth.request('/api/v1/recovery/context');
    if(result.restricted !== true || !/^[a-f0-9]{64}$/.test(result.csrfToken || '')) throw new AuthError('SERVICE_UNAVAILABLE');
    this.resetCSRF=result.csrfToken;
    return result;
  }
  async complete(newPassword,operationId) {
    this.require('recovery');
    if(!this.resetCSRF || !uuid(operationId)) throw new AuthError('SERVICE_UNAVAILABLE');
    const result=await this.auth.request('/api/v1/recovery/complete',{newPassword,operationId},this.resetCSRF);
    if(result.state !== 'pending') throw new AuthError('SERVICE_UNAVAILABLE');
    return this.acceptOperation(result,operationId);
  }
  async changePassword(currentPassword,newPassword,operationId) {
    this.require('passwordChange',true);
    if(!uuid(operationId)) throw new AuthError('BAD_REQUEST');
    const result=await this.auth.request('/api/v1/password/change',{currentPassword,newPassword,operationId});
    if(result.state !== 'pending') throw new AuthError('SERVICE_UNAVAILABLE');
    return this.acceptOperation(result,operationId);
  }
  acceptOperation(result,operationId) {
    if(result.operationId !== operationId || !['pending','unknown','completed','failed'].includes(result.state)) throw new AuthError('SERVICE_UNAVAILABLE');
    return result;
  }
  async operation(operationId) {
    if(!uuid(operationId)) throw new AuthError('BAD_REQUEST');
    return this.acceptOperation(await this.auth.request('/api/v1/operations/'+operationId),operationId);
  }
}
