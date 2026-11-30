const clientId = 'aa13b1ec09a043a0b8bb52c254a00ace';
const redirect = new URL('../', import.meta.url).href;
const tokenKey = 'naald.spotify.session';
const flowKey = 'naald.spotify.login';
let session = JSON.parse(sessionStorage.getItem(tokenKey) || 'null');
let refreshing;
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random = size => encode(crypto.getRandomValues(new Uint8Array(size)));

export function connected() { return Boolean(session?.access_token); }
export function logout() {
  session = null;
  sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(flowKey);
}
export async function login() {
  const verifier = random(64);
  const state = 'naald-' + random(24);
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  sessionStorage.setItem(flowKey, JSON.stringify({verifier,state}));
  const params = new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirect,
    scope:'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state',state,code_challenge_method:'S256',code_challenge:encode(new Uint8Array(digest))});
  location.assign('https://accounts.spotify.com/authorize?' + params);
}
async function exchange(params) {
  const response = await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams({...params,client_id:clientId})});
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) logout();
    throw Error('Spotify kon de sessie niet bevestigen. Log opnieuw in.');
  }
  const data = await response.json();
  session = {...session,...data,expires:Date.now()+data.expires_in*1000};
  sessionStorage.setItem(tokenKey,JSON.stringify(session));
}
export async function finishLogin() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return;
  const flow = JSON.parse(sessionStorage.getItem(flowKey) || 'null');
  history.replaceState(null,'',location.pathname);
  sessionStorage.removeItem(flowKey);
  if (!flow || params.get('state') !== flow.state) throw Error('De aanmelding is verlopen. Log opnieuw in.');
  if (params.has('error')) throw Error('Aanmelding geannuleerd. Je kunt opnieuw inloggen.');
  await exchange({grant_type:'authorization_code',code:params.get('code'),redirect_uri:redirect,code_verifier:flow.verifier});
}
export function canStream() { return Boolean(session?.scope?.split(' ').includes('streaming')); }
export async function token() {
  if (!connected()) throw Error('Log opnieuw in bij Spotify.');
  if (session.expires < Date.now()+30000) {
    refreshing ||= exchange({grant_type:'refresh_token',refresh_token:session.refresh_token}).finally(()=>{refreshing=null;});
    await refreshing;
  }
  return session.access_token;
}
async function api(path, method='GET', body, retry=true) {
  await token();
  const response = await fetch('https://api.spotify.com/v1/'+path,{method,headers:{Authorization:'Bearer '+session.access_token,...(body && {'Content-Type':'application/json'})},body:body && JSON.stringify(body)});
  if (response.ok) {
    if (method !== 'GET' || response.status === 204) return null;
    const text = (await response.text()).trim();
    if (!text && path === 'me/player') return null;
    try {
      return JSON.parse(text);
    } catch {
      const purpose = path === 'me/player' ? 'afspeelstatus' : path.endsWith('/devices') ? 'apparatenlijst' : 'nummerinformatie';
      throw Error('Spotify stuurde een onleesbare '+purpose+'.');
    }
  }
  if (response.status===401 && retry) {session.expires=0;return api(path,method,body,false);}
  if (response.status===401) {logout();throw Error('Je sessie is verlopen. Log opnieuw in.');}
  if (response.status===403) {
    const detail = await response.json().catch(()=>({}));
    const reason = detail.error?.reason || detail.error?.message || '';
    throw Error('Spotify weigert toegang (403). Controleer Premium en User Management in het Spotify Developer Dashboard.' + (reason ? ' Spotify meldt: ' + reason : ''));
  }
  if (response.status===404) throw Object.assign(Error('Spotify vindt dit apparaat niet meer. Tik op Afspelen om opnieuw te zoeken.'),{status:404});
  if (response.status===429) {
    const seconds = Number(response.headers.get('Retry-After'));
    throw Error('Spotify ontvangt te veel verzoeken (429). ' + (seconds > 0 ? 'Wacht '+seconds+' seconden en tik dan op Afspelen.' : 'Wacht even en tik dan op Afspelen.'));
  }
  throw Object.assign(Error('Spotify kon deze actie niet uitvoeren. Probeer opnieuw.'),{status:response.status});
}
export async function devices() {
  const result = await api('me/player/devices');
  return result.devices.filter(d => d.id && !d.is_restricted);
}
const target = id => '?device_id='+encodeURIComponent(id);
export const startTrack = (id,device) => api('me/player/play'+target(device),'PUT',{uris:['spotify:track:'+id],position_ms:0});
export const resume = device => api('me/player/play'+target(device),'PUT');
export const pause = device => api('me/player/pause'+target(device),'PUT');
export const transfer = device => api('me/player','PUT',{device_ids:[device],play:false});
export const state = () => api('me/player');
export const metadata = id => api('tracks/'+id);
