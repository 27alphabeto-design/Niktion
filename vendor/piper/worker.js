/* Niktion · voce naturale (Piper). Gira in un worker: fonemi → rete neurale → audio. Nessun testo esce dal dispositivo. */
importScripts('ort.wasm.min.js', 'piper_phonemize.js');
ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = self.location.href.replace(/worker\.js.*$/, '');
let cfg = null, sess = null, phon = null, out = null;
const CACHE = 'niktion-voice-v1';
async function grab(url, prog) {
  const c = await caches.open(CACHE); let r = await c.match(url); if (r) return r;
  const res = await fetch(url); if (!res.ok) throw new Error('Download non riuscito (' + res.status + ')');
  const total = +res.headers.get('Content-Length') || 0, rd = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (prog) postMessage({ type: 'progress', url, got, total }); }
  const blob = new Blob(parts); await c.put(url, new Response(blob, { headers: { 'Content-Type': 'application/octet-stream' } })); return c.match(url);
}
async function phonemizer() {
  if (phon) return phon;
  phon = await createPiperPhonemize({ print: l => out && out(l), printErr: () => {}, noInitialRun: true, locateFile: f => f });
  return phon;
}
function ids(text) {
  return new Promise(async (res, rej) => {
    try { const m = await phonemizer(); out = l => { try { res(JSON.parse(l).phoneme_ids); } catch (e) { rej(e); } };
      m.callMain(['-l', cfg.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']); }
    catch (e) { phon = null; rej(e); }
  });
}
onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const base = self.location.href.replace(/worker\.js.*$/, ''); await Promise.all(['ort.wasm.min.js', 'ort-wasm-simd.wasm', 'piper_phonemize.js', 'piper_phonemize.wasm', 'piper_phonemize.data', 'worker.js'].map(f => grab(base + f, true)));
      cfg = await (await grab(m.cfg)).json();
      const buf = await (await grab(m.model, true)).arrayBuffer();
      sess = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
      await phonemizer(); postMessage({ type: 'ready', sr: cfg.audio.sample_rate });
    } else if (m.type === 'say') {
      const p = await ids(m.text); const inf = cfg.inference;
      const feeds = { input: new ort.Tensor('int64', BigInt64Array.from(p.map(BigInt)), [1, p.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(p.length)]), [1]), scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale * m.ls, inf.noise_w]), [3]) };
      if (cfg.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      const { output } = await sess.run(feeds); const pcm = Float32Array.from(output.data);
      postMessage({ type: 'audio', id: m.id, pcm, sr: cfg.audio.sample_rate }, [pcm.buffer]);
    } else if (m.type === 'ids') { cfg = cfg || { espeak: { voice: 'it' } }; const a = await ids(m.text); postMessage({ type: 'ids', n: a.length });
    } else if (m.type === 'check') {
      const c = await caches.open(CACHE); postMessage({ type: 'check', ok: !!(await c.match(m.model)) && !!(await c.match(m.cfg)) });
    } else if (m.type === 'remove') { await caches.delete(CACHE); postMessage({ type: 'removed' }); }
  } catch (e) { postMessage({ type: 'error', id: m.id, msg: String(e && e.message || e) }); }
};
