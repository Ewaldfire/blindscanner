const legacy = { nl:'aaaa0001', de:'aaaa0002', es:'aaaa0003', fr:'aaaa0004', uk:'aaaa0005', it:'aaac0001' };
export function cardURL(text) {
  let value = text.trim();
  if (/^(?:www\.)?(?:hitstergame\.com|hitster\.jumboplay\.com|open\.spotify\.com|spotify\.link)\//i.test(value)) value = 'https://'+value;
  try { return new URL(value); }
  catch { throw Error('De QR-code bevat geen herkenbare kaartlink.'); }
}
export function resolveCard(text, decks) {
  const url = text instanceof URL ? text : cardURL(text);
  if (url.protocol === 'spotify:') {
    const uri = url.pathname.match(/^track:([a-zA-Z0-9]{22})$/);
    if (uri) return {track:uri[1]};
    throw Error('Gebruik de Spotify-code van één nummer.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) throw Error('Onbekende kaartlink.');
  const host = url.hostname.toLowerCase().replace(/^www\./,'');
  const path = url.pathname.replace(/\/+$/,'');
  if (host === 'open.spotify.com') {
    const match = path.match(/^\/(?:intl-[a-z-]+\/)?track\/([a-zA-Z0-9]{22})$/i);
    if (match) return {track:match[1]};
    throw Error('Gebruik de Spotify-deellink van één nummer.');
  }
  if (host === 'spotify.link' && /^\/[A-Za-z0-9]+$/.test(path)) return {shortLink:'https://spotify.link'+path};
  if (!['hitstergame.com','hitster.jumboplay.com'].includes(host)) throw Error('Deze QR-code bevat geen Hitster- of Spotify-link.');
  const parts = path.toLowerCase().split('/').filter(Boolean);
  const number = parts.pop();
  if (!/^\d{1,6}$/.test(number)) throw Error('Kaartnummer ontbreekt in de Hitster-link.');
  const card = String(Number(number));
  const sku = parts.find(p => /^[a-z]{4}\d{4}$/.test(p));
  const edition = sku || legacy[parts.at(-1)?.split('-')[0]];
  if (!edition) return {choose:card};
  const track = decks[edition]?.cards[card];
  if (!track) throw Error('Deze Hitster-kaart staat nog niet in de catalogus.');
  return {track};
}
