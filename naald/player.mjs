// Maakt van deze pagina een eigen Spotify-apparaat (Web Playback SDK).
// Daardoor is er altijd iets om op af te spelen, ook als de Spotify-app dicht is.
let player, deviceId = null, failure = '', loading, onChange = () => {}, blockedAt = 0;
let waiters = [];

export const id = () => deviceId;
export const error = () => failure;
export const blockedSince = time => blockedAt >= time;

function settle() {
  waiters.splice(0).forEach(done => done(deviceId));
  onChange();
}
function fail(message) { failure = message; deviceId = null; settle(); }

function loadSDK() {
  if (window.Spotify?.Player) return Promise.resolve();
  return loading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    window.onSpotifyWebPlaybackSDKReady = resolve;
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.onerror = () => { script.remove(); loading = null; reject(Error('Spotify-speler niet geladen.')); };
    document.head.append(script);
  });
}

export async function start(getToken, changed) {
  onChange = changed;
  failure = '';
  try { await loadSDK(); }
  catch (e) { fail(e.message); return; }
  if (player) { if (!deviceId) player.connect(); return; }
  player = new window.Spotify.Player({
    name: 'Naald scanner',
    volume: 1,
    getOAuthToken: done => getToken().then(done).catch(() => fail('Log opnieuw in bij Spotify.'))
  });
  player.addListener('ready', e => { deviceId = e.device_id; failure = ''; settle(); });
  player.addListener('not_ready', () => { deviceId = null; onChange(); });
  player.addListener('initialization_error', () => fail('Deze browser kan Spotify niet zelf afspelen.'));
  player.addListener('authentication_error', () => fail('Log uit en opnieuw in om hier af te spelen.'));
  player.addListener('account_error', () => fail('Afspelen in de scanner vraagt volledig Spotify Premium.'));
  player.addListener('autoplay_failed', () => { blockedAt = Date.now(); });
  player.connect().then(ok => { if (!ok) fail('De speler in de scanner kon niet verbinden.'); });
}

// Browsers (vooral op iPhone) staan geluid pas toe na een tik.
// Roep dit daarom direct in een klik aan, vóór de eerste await.
export function activate() { player?.activateElement?.()?.catch?.(() => {}); }

export function whenReady(timeout) {
  if (deviceId || failure) return Promise.resolve(deviceId);
  return new Promise(resolve => {
    const done = value => { clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => { waiters = waiters.filter(w => w !== done); resolve(null); }, timeout);
    waiters.push(done);
  });
}

export function stop() {
  player?.disconnect();
  player = null; deviceId = null; failure = '';
  waiters.splice(0).forEach(done => done(null));
}
