/* ============================================================
   Voz natural (TTS neural de código aberto) num Web Worker.
   · Vozes: Piper (Rhasspy, licença MIT), modelos oficiais em pt-BR
     (rhasspy/piper-voices no Hugging Face), ~63 MB cada, baixados uma vez
     e guardados no Cache Storage do navegador.
   · Motor: ONNX Runtime Web 1.18 (WASM) + fonemizador espeak-ng (WASM).
     O fonemizador e o modelo são carregados UMA vez e reaproveitados
     (cada frase leva milissegundos para virar fonemas).
   · Nada do que o jogador fala sai do aparelho: a síntese é 100% local.
   Mensagens:
     {type:'load', voiceId}            -> {type:'progress'|'ready'|'error', voiceId, ...}
     {type:'speak', id, voiceId, text, opt} -> {type:'audio', id, pcm(Float32Array), rate} | {type:'error', id, msg}
     {type:'stored'}                   -> {type:'stored', list:[voiceId...]}
   ============================================================ */
const ORT_URL = 'https://esm.sh/onnxruntime-web@1.18.0/wasm';
const ORT_WASM = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PHON_URL = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-o91UDS6e.js/+esm';
const PHON_WASM = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
const VOICES = {
  'pt_BR-faber-medium': 'pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx',
  'pt_BR-jeff-medium': 'pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx',
  'pt_BR-cadu-medium': 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
  'pt_BR-edresson-low': 'pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx',
  // voz feminina da comunidade (licença MIT)
  'pt_BR-helena-medium': 'https://huggingface.co/brunodbarros/piper-tts-pt_BR-helena-medium/resolve/6788f423a3b8af669f19b7155b5070df3d35c00e/pt_BR-helena-medium.onnx'
};
const urlOf = id => (/^https:/.test(VOICES[id]) ? '' : HF) + VOICES[id];
const CACHE = 'piper-voices-v1';

let ortP = null, phonP = null, phonOut = null;
const sessions = new Map();

function getOrt() {
  if (!ortP) ortP = import(ORT_URL).then(m => {
    const ort = m.default && m.default.InferenceSession ? m.default : m;
    ort.env.wasm.wasmPaths = ORT_WASM; ort.env.wasm.numThreads = 1;
    return ort;
  });
  return ortP;
}
function getPhon() {
  if (!phonP) phonP = import(PHON_URL).then(m => m.createPiperPhonemize({
    print: d => { phonOut = d; }, printErr: () => { },
    locateFile: u => (u.endsWith('.wasm') ? PHON_WASM + '.wasm' : u.endsWith('.data') ? PHON_WASM + '.data' : u)
  }));
  phonP.catch(() => { phonP = null; });
  return phonP;
}
/** baixa com progresso e guarda no Cache Storage (próximas vezes: instantâneo e offline) */
async function cached(url, onProg) {
  const c = await caches.open(CACHE);
  const hit = await c.match(url);
  if (hit) return hit;
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ao baixar a voz');
  const total = +res.headers.get('Content-Length') || 0;
  const reader = res.body.getReader(), chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProg && onProg(got, total); }
  const blob = new Blob(chunks);
  try { await c.put(url, new Response(blob, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch (e) { /* sem espaço: segue sem guardar */ }
  return new Response(blob);
}
async function isStored(id) { try { const c = await caches.open(CACHE); return !!(await c.match(urlOf(id))); } catch (e) { return false; } }
function load(id) {
  if (!VOICES[id]) return Promise.reject(new Error('voz desconhecida'));
  if (!sessions.has(id)) {
    const p = (async () => {
      const url = urlOf(id);
      const phon = getPhon();                                   // em paralelo com o download do modelo
      const cfg = await (await cached(url + '.json')).json();
      const model = await (await cached(url, (got, total) => postMessage({ type: 'progress', voiceId: id, loaded: got, total }))).arrayBuffer();
      const ort = await getOrt();
      const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
      await phon;
      return { session, cfg, ort };
    })();
    sessions.set(id, p);
    p.catch(() => sessions.delete(id));
  }
  return sessions.get(id);
}
/** o: len (ritmo; maior = mais devagar), ns (variação do timbre), nw (variação do ritmo) */
async function synth(id, text, o) {
  o = o || {};
  const { session, cfg, ort } = await load(id);
  const phon = await getPhon();
  phonOut = null;
  phon.callMain(['-l', cfg.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  if (!phonOut) throw new Error('falha ao gerar fonemas');
  const ids = JSON.parse(phonOut).phoneme_ids;
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids, x => BigInt(x)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([o.ns || cfg.inference.noise_scale, cfg.inference.length_scale * (o.len || 1), o.nw || cfg.inference.noise_w]), [3])
  };
  if (cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  const out = await session.run(feeds);
  return { pcm: new Float32Array(out.output.data), rate: cfg.audio.sample_rate };
}
onmessage = async e => {
  const d = e.data || {};
  try {
    if (d.type === 'load') { await load(d.voiceId); postMessage({ type: 'ready', voiceId: d.voiceId }); }
    else if (d.type === 'speak') {
      const r = await synth(d.voiceId, d.text, d.opt);
      postMessage({ type: 'audio', id: d.id, pcm: r.pcm, rate: r.rate }, [r.pcm.buffer]);
    } else if (d.type === 'stored') {
      const list = [];
      for (const id of Object.keys(VOICES)) if (await isStored(id)) list.push(id);
      postMessage({ type: 'stored', list });
    }
  } catch (err) {
    postMessage({ type: 'error', id: d.id, voiceId: d.voiceId, msg: String((err && err.message) || err) });
  }
};
