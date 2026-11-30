// Kiest het afspeelapparaat en controleert of het nummer echt start.
export const BROWSER = 'browser';
const RETRY = new Set([404, 500, 502, 503]);

// Volgorde waarin apparaten geprobeerd worden. Een eigen keuze gaat altijd voor.
export function candidates(list, {choice = '', lastUsed = '', browserId = null, viaApp = false} = {}) {
  if (choice) {
    const wanted = choice === BROWSER ? browserId : choice;
    return list.filter(d => d.id === wanted);
  }
  const phones = list.filter(d => d.type === 'Smartphone');
  const order = [
    // Wie net Spotify heeft geopend, wil op die telefoon afspelen.
    viaApp && (phones.find(d => d.is_active) || phones[0]),
    list.find(d => d.is_active),
    list.find(d => d.id === lastUsed),
    list.find(d => d.id === browserId),
    phones.length === 1 && phones[0],
    list.length === 1 && list[0]
  ];
  return [...new Set(order.filter(Boolean))];
}

export function isStarted(state, {device, track, since, resume}) {
  if (!state?.is_playing || state.device?.id !== device) return false;
  if (resume || state.item?.id === track) return true;
  // Spotify kan een regionale kopie met een ander ID afspelen en meldt het oude ID niet meer.
  // Een nummer dat net begonnen is, telt daarom ook.
  return Number.isFinite(state.progress_ms) && state.progress_ms <= since + 1500;
}

// Eerste poging: direct afspelen. Tweede poging: eerst het apparaat wakker maken.
export async function startOnDevice(spotify, {device, track, resume = false, stale, wait, blocked = () => false, now = Date.now}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt) {
        await wait(700);
        await spotify.transfer(device.id).catch(e => { if (!RETRY.has(e.status)) throw e; });
        await wait(700);
      }
      if (stale()) return {stale: true};
      const sent = now();
      if (resume) await spotify.resume(device.id);
      else await spotify.startTrack(track, device.id);
      for (const delay of [300, 500, 800, 1200, 1500]) {
        await wait(delay);
        if (stale()) return {stale: true};
        // De browser houdt het geluid tegen: verder wachten heeft geen zin, er is een tik nodig.
        if (blocked()) return {ok: false};
        let state;
        try { state = await spotify.state(); }
        catch (e) {
          if (!spotify.connected()) throw e;
          return {ok: true, unconfirmed: e.message};
        }
        if (isStarted(state, {device: device.id, track, since: now() - sent, resume})) return {ok: true, volume: state.device.volume_percent};
      }
    } catch (e) {
      if (!RETRY.has(e.status)) throw e;
    }
  }
  return {ok: false};
}
