import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveCard} from '../resolver.mjs';
const decks = JSON.parse(readFileSync(new URL('../catalog.json',import.meta.url)));
let count = 0;
for (const [sku,deck] of Object.entries(decks)) {
  for (const [number,id] of Object.entries(deck.cards)) {
    assert.equal(resolveCard('http://www.hitstergame.com/nl/'+sku+'/'+number.padStart(5,'0'),decks).track,id);
    count++;
  }
}
const id = decks.aaaa0001.cards['1'];
assert.equal(resolveCard('https://www.hitstergame.com/nl/00001',decks).track,id);
assert.equal(resolveCard('https://open.spotify.com/intl-nl/track/'+id+'?si=abc',decks).track,id);
assert.throws(()=>resolveCard('https://open.spotify.com/playlist/'+id,decks));
assert.throws(()=>resolveCard('https://open.spotify.com.example.com/track/'+id,decks));
console.log(Object.keys(decks).length+' edities, '+count+' kaarten gecontroleerd.');
