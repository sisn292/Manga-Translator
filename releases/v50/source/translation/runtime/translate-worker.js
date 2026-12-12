'use strict';
importScripts('bergamot-browser.js');

const engine = new BergamotTranslatorWorker();
const boot = engine.initialize({cacheSize: 0, useNativeIntGemm: false});
const files = fetch('../sources.json').then(response => response.json());
const loaded = new Map();
let recoveryTimer;
function release(key) {
  if (!loaded.has(key)) return;
  engine.freeTranslationModel(loaded.get(key));
  loaded.delete(key);
}

async function load(from, beam) {
  const key = from + ':' + beam;
  if (beam === 4) clearTimeout(recoveryTimer);
  if (loaded.has(key)) return loaded.get(key);
  // Let the main Japanese decoder consider the full target vocabulary.
  // The recovery pass retains its independent lexical shortlist and beam.
  const useShortlist = from !== 'ja' || beam !== 1;
  const entries = (await files).filter(row => row.lang === from && (useShortlist || row.kind !== 'lex'));
  if (!entries.length) throw Error('This language is unavailable.');
  await boot;
  // The JS adapter uses the pair as an opaque lookup key. Both Japanese
  // decoders use identical assets and separate decoding configurations.
  for (const active of loaded.keys()) {
    if (!active.startsWith(from + ':')) release(active);
  }
  const handle = {from: key, to: 'en'};
  const assets = {};
  await Promise.all(entries.map(async entry => {
    const response = await fetch(new URL('../' + from + '/' + entry.file, self.location.href));
    if (!response.ok) throw Error('Could not open the bundled ' + from + ' model.');
    assets[entry.kind] = await response.arrayBuffer();
  }));
  engine.loadTranslationModel(handle, {
    model: assets.model, shortlist: assets.lex,
    vocabs: assets.vocab ? [assets.vocab] : [assets.srcvocab, assets.trgvocab],
    config: {'gemm-precision': 'int8shiftAlphaAll', 'beam-size': beam}
  });
  loaded.set(key, handle);
  return handle;
}

self.onmessage = async ({data}) => {
  try {
    const {id, pair, text} = data;
    const beam = pair === 'ja' && data.beam === 4 ? 4 : pair === 'ja' && data.beam === 2 ? 2 : 1;
    const from = pair === 'zh' ? 'zh-Hans' : pair;
    if (!['ja', 'ko', 'zh-Hans', 'zh-Hant'].includes(from) || typeof text !== 'string' || text.length > 6000) {
      throw Error('Unsupported translation request.');
    }
    const handle = await load(from, beam);
    if (beam === 4) recoveryTimer = setTimeout(() => release('ja:4'), 20000);
    const [result] = engine.translate({models: [handle], texts: [{text, html: false, qualityScores: false}]});
    self.postMessage({id, text: result.target.text});
  } catch (error) {
    self.postMessage({id: data.id, error: error.message || String(error)});
  }
};
