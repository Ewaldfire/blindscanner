import {readQR} from './decode.mjs';
import * as music from './spotify.mjs?v=rounds2';
import {cardURL, resolveCard} from './resolver.mjs?v=links1';
const $ = s => document.querySelector(s);
const status = $('#status'), player = $('#player'), video = $('video');
const scan = $('#scan'), cancel = $('#cancel'), play = $('#play'), reveal = $('#reveal'), spotify = $('#spotify');
let decks, stream, round = 0, timer, pendingCard, playing, track, started, busy;
const catalog = async () => decks ||= await fetch(new URL('./catalog.json', import.meta.url)).catch(() => { throw Error('De Hitster-catalogus kon niet worden gedownload. Controleer je verbinding en scan dezelfde kaart opnieuw.'); }).then(r => {
  if (!r.ok) throw Error('Catalogus laden mislukt. Probeer opnieuw.');
  return r.json().catch(() => { throw Error('De Hitster-catalogus is onleesbaar. Ververs de scanner en probeer opnieuw.'); });
});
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
  finally {music.logout(); reset(); accountUI(); status.textContent = 'Je bent uitgelogd.';}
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
  playing = false;
  player.replaceChildren();
  player.hidden = play.hidden = reveal.hidden = spotify.hidden = $('#edition').hidden = true;
  spotify.removeAttribute('href');
  play.disabled = false;
  return round;
}
const deviceSelect = $('#device'), refresh = $('#refresh');
let activeDevice, lastOutput, deviceRequest = 0;
async function listDevices() {
  const request = ++deviceRequest;
  const list = await music.devices();
  if (request === deviceRequest) {
    const selected = deviceSelect.value;
    deviceSelect.replaceChildren(new Option('Automatisch kiezen',''), ...list.map(d=>new Option(d.name,d.id)));
    deviceSelect.value = list.some(d=>d.id===selected) ? selected : '';
    $('#devicesInfo').textContent = list.length ? '' : 'Open de Spotify-app op je telefoon, speel kort muziek en tik hier op Zoek apparaten.';
  }
  return list;
}
refresh.onclick = async () => {
  refresh.disabled = true;
  try {await listDevices();}
  catch (e) {$('#devicesInfo').textContent = e.message; if (!music.connected()) accountUI();}
  finally {refresh.disabled = false;}
};
deviceSelect.onchange = () => {
  if (track) { playing = started = false; play.textContent = 'Afspelen'; status.textContent = 'Tik op Afspelen voor dit apparaat.'; }
};
async function playback(action) {
  if (busy || !track) return;
  busy = true;
  const current = round;
  play.disabled = scan.disabled = refresh.disabled = deviceSelect.disabled = $('#logout').disabled = true;
  try {
    if (action === music.pause) {
      await music.pause(activeDevice);
      playing = false;
      play.textContent = 'Hervatten'; status.textContent = 'Gepauzeerd.';
      return;
    }
    const preferred = deviceSelect.value;
    const chooseOutput = async () => {
      const list = await listDevices();
      const selected = preferred ? list.find(d=>d.id===preferred) : list.find(d=>d.is_active) || (list.length===1 && list[0]);
      if (!selected) throw Error(list.length ? 'Kies je afspeelapparaat en tik op Afspelen.' : 'Open Spotify en speel kort muziek. Kom terug en tik op Afspelen. Je kaart blijft klaarstaan.');
      return selected;
    };
    let device = lastOutput && (!preferred || lastOutput.id===preferred) ? lastOutput : await chooseOutput();
    try {
      if (action === music.resume && device.id===activeDevice) await music.resume(device.id);
      else await music.startTrack(track,device.id);
    } catch (error) {
      if (error.status !== 404 || device !== lastOutput) throw error;
      lastOutput = null;
      device = await chooseOutput();
      await music.startTrack(track,device.id);
    }
    lastOutput = device;
    activeDevice = device.id;
    let actual;
    for (const delay of [350,650,1000,1500]) {
      await new Promise(done=>setTimeout(done,delay));
      if (current !== round) return;
      try {
        actual = await music.state();
      } catch (error) {
        if (!music.connected()) throw error;
        started = playing = true;
        play.textContent = 'Pauzeren';
        status.textContent = 'Afspeelopdracht verstuurd naar '+device.name+'. '+error.message;
        return;
      }
      if (actual?.is_playing && actual.device?.id===device.id && [actual.item?.id,actual.item?.linked_from?.id].includes(track)) {
        playing = started = true;
        play.textContent = 'Pauzeren';
        status.textContent = 'Speelt op ' + device.name + (actual.device.volume_percent===0 ? ' · Volume staat op nul.' : '.');
        return;
      }
    }
    throw Error('Spotify bevestigt nog geen weergave op '+device.name+'. Open Spotify op dat apparaat en tik hier opnieuw op Afspelen.');
  } catch (e) {
    if (current !== round) return;
    status.textContent = e.message;
    if (action !== music.pause) {playing = started = false; play.textContent = 'Afspelen';}
    if (!music.connected()) { reset(); accountUI(); }
  } finally {
    busy = false;
    play.disabled = scan.disabled = refresh.disabled = deviceSelect.disabled = $('#logout').disabled = false;
  }
}
function showTrack(id) {
  track = id;
  $('#title').textContent = 'Welke hit hoor je?';
  status.textContent = 'Spotify start het nummer vanaf het begin…';
  spotify.href = 'https://open.spotify.com/track/' + id;
  spotify.hidden = play.hidden = reveal.hidden = false;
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
  if (e.target.value) { $('#edition').hidden = true; showTrack(decks[e.target.value].cards[pendingCard]); }
};
$('form').onsubmit = e => {
  e.preventDefault(); const value = $('#link').value; $('details').open = false; $('#link').value = ''; useCode(value);
};
play.onclick = () => playback(playing ? music.pause : started ? music.resume : music.startTrack);
reveal.onclick = async () => {
  if (!player.hidden) {player.hidden = true; reveal.textContent = 'Onthul nummer'; return;}
  const current = round;
  reveal.disabled = true;
  try {
    const info = await music.metadata(track);
    if (round !== current) return;
    player.textContent = info.name + ' — ' + info.artists.map(a => a.name).join(', ');
    player.hidden = false; reveal.textContent = 'Verberg nummer';
  } catch (e) { if (round === current) status.textContent = e.message; }
  finally {reveal.disabled = false;}
};
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d',{willReadFrequently:true});
scan.onclick = async () => {
  if (busy || !music.connected()) return;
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
document.addEventListener('visibilitychange',()=>{if(document.hidden && !cancel.hidden) cancel.click();});
window.addEventListener('pagehide',() => {if (!cancel.hidden) cancel.click();});

try {
  await music.finishLogin();
  status.textContent = music.connected() ? 'Scan je eerste muziekkaart.' : 'Log in met Spotify Premium om hele nummers te spelen.';
} catch (e) { status.textContent = e.message; }
accountUI();
if (music.connected()) refresh.click();
