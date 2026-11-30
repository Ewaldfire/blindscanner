import {readQR} from './decode.mjs';
import * as music from './spotify.mjs?v=autoplay1';
import * as browser from './player.mjs?v=autoplay1';
import {BROWSER, candidates, startOnDevice} from './playback.mjs?v=autoplay1';
import {cardURL, resolveCard} from './resolver.mjs?v=autoplay1';
const $ = s => document.querySelector(s);
const status = $('#status'), player = $('#player'), video = $('video');
const scan = $('#scan'), cancel = $('#cancel'), play = $('#play'), reveal = $('#reveal'), spotify = $('#spotify'), wake = $('#wake');
let decks, loadingDecks, stream, round = 0, timer, pendingCard, playing, track, started, busy, waiting, viaApp, screenLock;
const catalog = () => loadingDecks ||= fetch(new URL('./catalog.json', import.meta.url)).catch(() => { throw Error('De Hitster-catalogus kon niet worden gedownload. Controleer je verbinding en scan dezelfde kaart opnieuw.'); }).then(r => {
  if (!r.ok) throw Error('Catalogus laden mislukt. Probeer opnieuw.');
  return r.json().catch(() => { throw Error('De Hitster-catalogus is onleesbaar. Ververs de scanner en probeer opnieuw.'); });
}).then(data => decks = data).catch(e => { loadingDecks = null; throw e; });
const wait = ms => new Promise(done => setTimeout(done, ms));
const HERE = 'Hier in de scanner';
const remember = (key, value) => { try { localStorage.setItem('naald.' + key, value); } catch {} };
const recall = key => { try { return localStorage.getItem('naald.' + key) || ''; } catch { return ''; } };
// Houd het scherm aan: een vergrendelde telefoon kan de speler in de browser stoppen.
async function keepAwake() {
  if (screenLock && !screenLock.released) return;
  try { screenLock = await navigator.wakeLock?.request('screen'); } catch {}
}
function allowSleep() { screenLock?.release().catch(() => {}); screenLock = null; }
function prepare() {
  catalog().catch(() => {});
  if (music.canStream()) browser.start(music.token, () => { if (!busy && music.connected()) refresh.click(); });
}
function signOut() { browser.stop(); allowSleep(); lastOutput = activeDevice = null; }
function accountUI() {
  const signed = music.connected();
  $('#login').disabled = false;
  $('#login').hidden = signed;
  $('#output').hidden = $('#logout').hidden = scan.hidden = $('details').hidden = !signed;
}
$('#login').onclick = () => music.login().catch(e => status.textContent = e.message);
$('#logout').onclick = async () => {
  if (busy) return;
  try { if (playing) await music.pause(activeDevice); }
  finally {signOut(); music.logout(); reset(); accountUI(); status.textContent = 'Je bent uitgelogd.';}
};

function stopCamera() {
  clearTimeout(timer);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  video.hidden = cancel.hidden = true;
  scan.hidden = false;
}
function reset() {
  round++;

  stopCamera();
  track = null; started = false;
  playing = false; waiting = false;
  player.replaceChildren();
  player.hidden = play.hidden = reveal.hidden = spotify.hidden = wake.hidden = $('#edition').hidden = true;
  spotify.removeAttribute('href');
  play.disabled = false;
  return round;
}
const deviceSelect = $('#device'), refresh = $('#refresh');
let activeDevice, lastOutput, deviceRequest = 0;
async function listDevices() {
  const request = ++deviceRequest;
  const found = await music.devices();
  const local = browser.id();
  const others = found.filter(d => d.id !== local && d.name !== 'Naald scanner');
  const list = local ? [{id:local, name:HERE, type:'Computer', is_active:Boolean(found.find(d=>d.id===local)?.is_active)}, ...others] : others;
  if (request === deviceRequest) {
    const selected = deviceSelect.value || recall('choice');
    const here = music.canStream() && !browser.error() ? [new Option(HERE, BROWSER)] : [];
    deviceSelect.replaceChildren(new Option('Automatisch kiezen',''), ...here, ...others.map(d=>new Option(d.name,d.id)));
    deviceSelect.value = [...deviceSelect.options].some(o=>o.value===selected) ? selected : '';
    $('#devicesInfo').textContent = !music.canStream() ? 'Log uit en opnieuw in om ook zonder open Spotify-app te spelen.'
      : browser.error() || (list.length ? '' : 'De speler wordt voorbereid…');
  }
  return list;
}
refresh.onclick = async () => {
  refresh.disabled = true;
  try {await listDevices();}
  catch (e) {$('#devicesInfo').textContent = e.message; if (!music.connected()) {signOut(); accountUI();}}
  finally {refresh.disabled = busy;}
};
deviceSelect.onchange = () => {
  browser.activate();
  remember('choice', deviceSelect.value);
  lastOutput = null;
  if (track) { playing = started = false; play.textContent = 'Afspelen'; status.textContent = 'Tik op Afspelen voor dit apparaat.'; }
};
const controls = disabled => { play.disabled = scan.disabled = refresh.disabled = deviceSelect.disabled = $('#logout').disabled = disabled; };
// Een apparaat verschijnt soms pas na een paar tellen, bijvoorbeeld net na het openen van Spotify.
async function findOutputs(choice, stale) {
  let list = [], options = [];
  for (const delay of [0, 800, 1500]) {
    await wait(delay);
    if (stale()) break;
    if ((!choice || choice === BROWSER) && music.canStream() && !browser.id()) await browser.whenReady(delay ? 1000 : 5000);
    list = await listDevices();
    options = candidates(list, {choice, lastUsed:recall('device'), browserId:browser.id(), viaApp});
    if (options.length && (!viaApp || list.some(d=>d.type==='Smartphone'))) break;
  }
  return {list, options};
}
async function playback(action) {
  if (busy || !track) return;
  busy = true; waiting = false; wake.hidden = true;
  const current = round, stale = () => current !== round, began = Date.now();
  controls(true);
  try {
    if (action === music.pause) {
      await music.pause(activeDevice);
      playing = false; allowSleep();
      play.textContent = 'Hervatten'; status.textContent = 'Gepauzeerd.';
      return;
    }
    status.textContent = 'Nummer starten…';
    const choice = deviceSelect.value;
    const tried = new Set();
    const attempt = async device => {
      tried.add(device.id);
      const result = await startOnDevice(music, {device, track, resume:action === music.resume && device.id === activeDevice, stale, wait, blocked:() => device.id === browser.id() && browser.blockedSince(began)});
      if (result.stale) return true;
      if (!result.ok) { if (lastOutput?.id === device.id) lastOutput = null; return false; }
      lastOutput = device; activeDevice = device.id; playing = started = true; viaApp = false;
      play.textContent = 'Pauzeren';
      if (device.id === browser.id()) keepAwake();
      else { allowSleep(); remember('device', device.id); }
      status.textContent = result.unconfirmed ? 'Afspeelopdracht verstuurd naar '+device.name+'. '+result.unconfirmed
        : 'Speelt: ' + device.name + (result.volume === 0 ? ' · Volume staat op nul.' : '.');
      return true;
    };
    // Snelste weg: het apparaat dat zojuist nog werkte.
    const wanted = choice === BROWSER ? browser.id() : choice;
    if (lastOutput && (!choice || lastOutput.id === wanted) && await attempt(lastOutput)) return;
    const {list, options} = await findOutputs(choice, stale);
    if (stale()) return;
    for (const device of options) {
      if (browser.blockedSince(began)) break;
      if (!tried.has(device.id) && await attempt(device)) return;
    }
    if (browser.blockedSince(began)) {
      wake.hidden = false;
      throw Error('Je browser hield het geluid tegen. Tik op Afspelen.');
    }
    if (!options.length && !choice && list.length) throw Error('Kies je afspeelapparaat en tik op Afspelen.');
    waiting = true; wake.hidden = false;
    throw Error(options.length || tried.size ? 'Het nummer start nog niet. Tik op Afspelen, of open Spotify en kom terug.'
      : (choice ? 'Je gekozen apparaat is niet gevonden.' : 'Geen afspeelapparaat gevonden.') + ' Tik op Open Spotify en kom terug: je kaart start dan vanzelf.');
  } catch (e) {
    if (stale()) return;
    status.textContent = e.message;
    if (action !== music.pause) {playing = started = false; play.textContent = 'Afspelen';}
    if (!music.connected()) { signOut(); reset(); accountUI(); }
  } finally {
    busy = false;
    controls(false);
  }
}
function showTrack(id) {
  track = id;
  $('#title').textContent = 'Welke hit hoor je?';
  // De link toont titel en artiest, dus pas zichtbaar na onthullen.
  spotify.href = 'https://open.spotify.com/track/' + id;
  play.hidden = reveal.hidden = false;
  play.textContent = 'Afspelen';
  reveal.textContent = 'Onthul nummer';
  scan.textContent = 'Volgende kaart';
  return playback(music.startTrack);
}
async function useCode(value) {
  if (busy || !music.connected()) return;
  const current = reset();
  try {
    const url = cardURL(value);
    const index = /^(www\.)?(hitstergame\.com|hitster\.jumboplay\.com)$/i.test(url.hostname) ? await catalog() : {};
    if (round !== current) return;
    const result = resolveCard(url, index);
    if (result.track) return showTrack(result.track);
    if (result.shortLink) {
      $('#title').textContent = 'Verkorte Spotify-link';
      status.textContent = 'Open deze link in Spotify. Voor blind afspelen gebruik je een open.spotify.com/track-link op de kaart.';
      spotify.href = result.shortLink; spotify.hidden = false; return;
    }
    pendingCard = result.choose;
    const choices = Object.entries(index).filter(([,d]) => d.cards[pendingCard]).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    if (!choices.length) throw Error('Kaartnummer onbekend.');
    $('#edition select').replaceChildren(new Option('Selecteer editie…',''), ...choices.map(([sku,d])=>new Option(d.name+' ('+sku+')',sku)));
    $('#edition').hidden = false;
    $('#title').textContent = 'Welke editie speel je?';
    status.textContent = 'Deze kaart vermeldt geen herkenbare editie.';
  } catch (e) {
    if (current !== round) return;
    $('#title').textContent = 'Probeer een andere kaart';
    status.textContent = e.message;
  }
}
$('#edition select').onchange = e => {
  browser.activate();
  if (e.target.value) { $('#edition').hidden = true; showTrack(decks[e.target.value].cards[pendingCard]); }
};
$('form').onsubmit = e => {
  e.preventDefault(); browser.activate(); const value = $('#link').value; $('details').open = false; $('#link').value = ''; useCode(value);
};
play.onclick = () => { browser.activate(); playback(playing ? music.pause : started ? music.resume : music.startTrack); };
reveal.onclick = async () => {
  if (!player.hidden) {player.hidden = spotify.hidden = true; reveal.textContent = 'Onthul nummer'; return;}
  const current = round;
  reveal.disabled = true;
  try {
    const info = await music.metadata(track);
    if (round !== current) return;
    const year = info.album?.release_date?.slice(0,4);
    player.textContent = info.name + ' — ' + info.artists.map(a => a.name).join(', ') + (year ? ' · Jaar volgens Spotify: ' + year : '');
    player.hidden = spotify.hidden = false; reveal.textContent = 'Verberg nummer';
  } catch (e) { if (round === current) status.textContent = e.message; }
  finally {reveal.disabled = false;}
};
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d',{willReadFrequently:true});
scan.onclick = async () => {
  if (busy || !music.connected()) return;
  browser.activate();
  // Request the camera directly from the tap. A new URI replaces the previous song.
  const current = reset();
  reveal.textContent = 'Onthul nummer';
  scan.hidden = true; cancel.hidden = false;
  $('#title').textContent = 'Scan de QR-code';
  status.textContent = 'Houd de hele code in beeld.';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Open de app via HTTPS en geef toegang tot de camera.');
    const camera = await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});
    if (current !== round) {camera.getTracks().forEach(t=>t.stop());return;}
    stream = camera; video.srcObject = stream; video.hidden = false; await video.play();
    function frame() {
      if (current !== round) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const scale = Math.min(1, 900 / Math.max(video.videoWidth,video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
        const code = readQR(pixels,window.jsQR);
        if (code) {useCode(code.data); return;}
      }
      timer = setTimeout(frame,140);
    }
    frame();
  } catch (e) {
    if (current !== round) return;
    stopCamera(); $('#title').textContent = 'Camera niet beschikbaar';
    status.textContent = 'Geef de browser cameratoegang of plak de kaartlink hieronder.';
  }
};
cancel.onclick = () => {reset(); $('#title').textContent = 'Klaar om te scannen'; status.textContent = 'Pak de volgende muziekkaart.';};
wake.onclick = () => { waiting = viaApp = true; lastOutput = null; };
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) { if (!cancel.hidden) cancel.click(); return; }
  if (!music.connected()) return;
  if (music.canStream() && !browser.id()) prepare();
  if (playing && activeDevice === browser.id()) keepAwake();
  // Terug uit Spotify: de klaarstaande kaart start vanzelf.
  if (waiting && track) playback(music.startTrack);
});
window.addEventListener('pagehide',() => {if (!cancel.hidden) cancel.click();});

try {
  await music.finishLogin();
  status.textContent = music.connected() ? 'Scan je eerste muziekkaart.' : 'Log in met Spotify Premium om hele nummers te spelen.';
} catch (e) { status.textContent = e.message; }
accountUI();
if (music.connected()) { prepare(); refresh.click(); }
