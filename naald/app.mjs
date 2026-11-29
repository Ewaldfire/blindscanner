import {resolveCard} from './resolver.mjs';
const $ = s => document.querySelector(s);
const status = $('#status'), player = $('#player'), video = $('video');
const scan = $('#scan'), cancel = $('#cancel'), play = $('#play'), reveal = $('#reveal'), spotify = $('#spotify');
let decks, stream, controller, round = 0, timer, pendingCard, waiting, playing;
const catalog = async () => decks ||= await fetch('./catalog.json').then(r => {
  if (!r.ok) throw Error('Catalogus laden mislukt. Probeer opnieuw.');
  return r.json();
});
let embedApi;
window.onSpotifyIframeApiReady = api => { embedApi = api; if (waiting) waiting(); };
const sdk = document.createElement('script');
sdk.src = 'https://open.spotify.com/embed/iframe-api/v1';
document.head.append(sdk);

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
  waiting = null;
  stopCamera();
  controller?.destroy(); controller = null;
  playing = false;
  player.replaceChildren();
  player.hidden = play.hidden = reveal.hidden = spotify.hidden = $('#edition').hidden = true;
  spotify.removeAttribute('href');
  play.disabled = false;
  return round;
}
function showTrack(id) {
  const current = round;
  reveal.textContent = 'Onthul nummer';
  $('#title').textContent = 'Welke hit hoor je?';
  status.textContent = 'Spotify-speler laden…';
  spotify.href = 'https://open.spotify.com/track/' + id;
  spotify.hidden = false;
  scan.textContent = 'Volgende kaart';
  player.hidden = false;
  player.className = 'mask';
  player.inert = true;
  const slot = document.createElement('div');
  player.append(slot);
  function create() {
    waiting = null;
    embedApi.createController(slot, {uri:'spotify:track:'+id, width:'100%', height:152}, c => {
      if (current !== round) { c.destroy(); return; }
      controller = c;
      c.addListener('ready', () => {
        if (round !== current) return;
        play.hidden = reveal.hidden = false;
        play.textContent = 'Afspelen';
        status.textContent = 'Tik op afspelen. Titel en artiest blijven verborgen.';
        c.play();
      });
      c.addListener('playback_update', ({data}) => {
        if (round !== current) return;
        playing = !data.isPaused;
        play.textContent = playing ? 'Pauzeren' : 'Afspelen';
        if (playing) status.textContent = 'Luister en plaats de kaart op de tijdlijn.';
      });
    });
  }
  if (embedApi) create(); else waiting = create;
  setTimeout(() => {
    if (current === round && play.hidden) status.textContent = 'De speler reageert nog niet. Je kunt het nummer openen in Spotify.';
  }, 7500);
}
async function useCode(value) {
  const current = reset();
  try {
    const url = new URL(value.trim());
    const index = /^(www\.)?(hitstergame\.com|hitster\.jumboplay\.com)$/i.test(url.hostname) ? await catalog() : {};
    if (round !== current) return;
    const result = resolveCard(value, index);
    if (result.track) return showTrack(result.track);
    if (result.shortLink) {
      $('#title').textContent = 'Verkorte Spotify-link';
      status.textContent = 'Open deze link in Spotify. Voor blind afspelen gebruik je een open.spotify.com/track-link op de kaart.';
      spotify.href = result.shortLink; spotify.hidden = false; return;
    }
    pendingCard = result.choose;
    const choices = Object.entries(index).filter(([,d]) => d.cards[pendingCard]).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    if (!choices.length) throw Error('Kaartnummer onbekend.');
    $('select').replaceChildren(new Option('Selecteer editie…',''), ...choices.map(([sku,d])=>new Option(d.name+' ('+sku+')',sku)));
    $('#edition').hidden = false;
    $('#title').textContent = 'Welke editie speel je?';
    status.textContent = 'Deze kaart vermeldt geen herkenbare editie.';
  } catch (e) {
    if (current !== round) return;
    $('#title').textContent = 'Probeer een andere kaart';
    status.textContent = e instanceof TypeError ? 'Controleer de link en je internetverbinding.' : e.message;
  }
}
$('select').onchange = e => {
  if (e.target.value) { $('#edition').hidden = true; showTrack(decks[e.target.value].cards[pendingCard]); }
};
$('form').onsubmit = e => {
  e.preventDefault(); const value = $('#link').value; $('details').open = false; $('#link').value = ''; useCode(value);
};
play.onclick = () => { if (playing) controller?.pause(); else controller?.play(); };
reveal.onclick = () => {
  player.classList.toggle('mask');
  player.inert = player.classList.contains('mask');
  reveal.textContent = player.inert ? 'Onthul nummer' : 'Verberg nummer';
};
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d',{willReadFrequently:true});
scan.onclick = async () => {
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
        const code = window.jsQR(pixels.data,canvas.width,canvas.height);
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
window.addEventListener('pagehide',reset);
