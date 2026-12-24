/** Sign in with ArcGIS (OAuth 2.0 with PKCE) through Esri's own window. This app never sees a password and never handles the token itself. */
import { access, ONLINE, PortalError } from './portal';

export interface AuthSettings { clientId: string; portal: string }
const KEY = 'arcgis-signin';
const BUILT_IN: AuthSettings = { clientId: String(import.meta.env?.VITE_ARCGIS_CLIENT_ID ?? ''), portal: String(import.meta.env?.VITE_ARCGIS_PORTAL_URL ?? '') || ONLINE };
export function authSettings(): AuthSettings { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.clientId) return { clientId: String(s.clientId), portal: String(s.portal || ONLINE) }; } catch { /* unreadable settings fall back to the built-in ones */ } return BUILT_IN; }
export function saveAuthSettings(s: AuthSettings | null) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); }
export const canSignIn = () => !!authSettings().clientId;
/** Accepts an organisation or portal address in any common form. */
export function cleanPortal(text: string): string {
  let u: URL; try { u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); } catch { throw new PortalError('That is not a web address.'); }
  if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw new PortalError('Use an https address.'); return u.origin + u.pathname.replace(/\/(home|apps|sharing)(\/.*)?$/i, '').replace(/\/+$/, '');
}

type Kit = { id: any; OAuthInfo: any; Portal: any; request: any };
let kit: Promise<Kit> | null = null; let registered = '';
const load = () => (kit ??= (async () => { const { loadSdk } = await import('../map/engine'); await loadSdk(); const m = await window.$arcgis.import(['identity/IdentityManager', 'identity/OAuthInfo', 'portal/Portal', 'request'].map(n => `@arcgis/core/${n}.js`)); return { id: m[0], OAuthInfo: m[1], Portal: m[2], request: m[3] }; })().catch(e => { kit = null; throw e; }));
export const callbackUrl = () => new URL('oauth-callback.html', location.href.split(/[?#]/)[0]).href;

async function prepare(): Promise<Kit & { portal: string }> {
  const s = authSettings(); if (!s.clientId) throw new PortalError('Sign-in is not set up yet. Add a client ID first.'); const k = await load(); const key = `${s.portal}|${s.clientId}`;
  if (registered !== key) { k.id.registerOAuthInfos([new k.OAuthInfo({ appId: s.clientId, portalUrl: s.portal, popup: true, popupCallbackUrl: callbackUrl(), flowType: 'auto' })]); registered = key; } return { ...k, portal: s.portal };
}
async function connect(k: Kit & { portal: string }) {
  const p = new k.Portal({ url: k.portal, authMode: 'immediate' }); await p.load(); if (!p.user) throw new PortalError('ArcGIS did not return an account.');
  access.session = { portal: k.portal, username: p.user.username, fullName: p.user.fullName || p.user.username, request: async (url, params, o) => {
    try { return (await k.request(url, { query: { f: 'json', ...params }, method: o.post ? 'post' : 'auto', responseType: 'json', authMode: 'no-prompt', signal: o.signal })).data; }
    catch (e: any) { if (e?.name === 'AbortError') throw e; const c = Number(e?.details?.messageCode ?? e?.details?.httpStatus ?? 0) || 0; throw new PortalError(/not-authorized|authentication|identity/i.test(`${e?.name} ${e?.message}`) || [401, 403, 498, 499].includes(c) ? 'Your account cannot open this.' : e?.message ?? 'The request failed.', c); }
  } }; return access.session;
}
export async function signIn() { const k = await prepare(); try { await k.id.getCredential(`${k.portal}/sharing`, { oAuthPopupConfirmation: false }); } catch (e: any) { throw new PortalError(/abort|cancel|denied/i.test(`${e?.name} ${e?.message}`) ? 'Sign-in was cancelled.' : e?.message ?? 'Sign-in failed.'); } return connect(k); }
/** Picks up a sign-in that is still valid after a page reload, without opening any window. */
export async function resume() { if (!canSignIn() || !hasStored()) return null; try { const k = await prepare(); await k.id.checkSignInStatus(`${k.portal}/sharing`); return await connect(k); } catch { return null; } }
const hasStored = () => { try { return !!(sessionStorage.getItem('esriJSAPIOAuth') || localStorage.getItem('esriJSAPIOAuth')); } catch { return false; } };
export async function signOut() { access.session = null; const k = await load(); k.id.destroyCredentials(); registered = ''; }
