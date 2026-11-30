import assert from 'node:assert/strict';
import {BROWSER, candidates, isStarted, startOnDevice} from '../playback.mjs';

const phone = {id:'phone', type:'Smartphone'}, tv = {id:'tv', type:'TV'}, web = {id:'web', type:'Computer'};
const ids = list => list.map(d => d.id);

assert.deepEqual(ids(candidates([web], {browserId:'web'})), ['web']);
assert.deepEqual(ids(candidates([web, {...tv, is_active:true}], {browserId:'web'})), ['tv', 'web']);
assert.deepEqual(ids(candidates([web, phone, tv], {browserId:'web', lastUsed:'tv'})), ['tv', 'web', 'phone']);
assert.deepEqual(ids(candidates([web, tv], {choice:BROWSER, browserId:'web'})), ['web']);
assert.deepEqual(ids(candidates([web, phone], {browserId:'web', viaApp:true})), ['phone', 'web']);
assert.deepEqual(ids(candidates([web], {choice:'gone', browserId:'web'})), []);
assert.deepEqual(ids(candidates([tv, {id:'pc', type:'Computer'}])), []);

const base = {device:'web', track:'A', since:1000};
const playing = (id, progress_ms) => ({is_playing:true, device:{id:'web'}, item:{id}, progress_ms});
assert.ok(isStarted(playing('A', 50000), base));
assert.ok(isStarted(playing('regional-copy', 600), base));
assert.ok(!isStarted(playing('previous-song', 50000), base));
assert.ok(!isStarted({...playing('A', 0), is_playing:false}, base));
assert.ok(!isStarted(playing('A', 0), {...base, device:'other'}));
assert.ok(!isStarted(null, base));

function fake(failures, state = playing('A', 100)) {
  const calls = [];
  return {calls,
    connected: () => true,
    transfer: async () => calls.push('transfer'),
    resume: async () => calls.push('resume'),
    startTrack: async () => {
      calls.push('play');
      const status = failures.shift();
      if (status) throw Object.assign(Error('x'), {status});
    },
    state: async () => state};
}
const options = {device:web, track:'A', stale:() => false, wait:async () => {}};

let spotify = fake([]);
assert.ok((await startOnDevice(spotify, options)).ok);
assert.deepEqual(spotify.calls, ['play']);

spotify = fake([404]);
assert.ok((await startOnDevice(spotify, options)).ok);
assert.deepEqual(spotify.calls, ['play', 'transfer', 'play']);

spotify = fake([404, 404]);
assert.equal((await startOnDevice(spotify, options)).ok, false);

spotify = fake([403]);
await assert.rejects(startOnDevice(spotify, options));
assert.deepEqual(spotify.calls, ['play']);

spotify = fake([]);
assert.ok((await startOnDevice(spotify, {...options, stale:() => true})).stale);
assert.deepEqual(spotify.calls, []);

spotify = fake([]);
assert.equal((await startOnDevice(spotify, {...options, blocked:() => true})).ok, false);
assert.deepEqual(spotify.calls, ['play']);

console.log('Afspeellogica gecontroleerd.');
