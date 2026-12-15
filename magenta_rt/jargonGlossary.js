/**
 * Zero-jargon glossary answering "What is this?", "Why is it here?",
 * and linking each term to an interactive visual diagram when available.
 */

export const JARGON_GLOSSARY = {
  'air-pressure': {
    id: 'air-pressure',
    term: 'Air-Pressure Reading (PCM)',
    plainTitle: 'What is an "air-pressure reading" (PCM audio)?',
    meaning:
      'Sound is literally waves of air pushing and pulling on your eardrum (or a microphone diaphragm). Digital audio measures how far the air is pushed (+) or pulled (−) at 48,000 tiny moments every second, storing each moment as a number from -1.0 to +1.0 (called PCM).',
    whyHere:
      'In a 40 ms live slice, 48,000 × 0.04 = 1,920 readings for Left and 1,920 for Right → shape [1, 1920, 2].',
    conceptId: 'stft-explained',
  },
  stft: {
    id: 'stft',
    term: 'Causal 960-pt Hann STFT',
    plainTitle: 'Breaking down all 4 words: "Causal 960-pt Hann STFT"',
    meaning:
      '• STFT (Short-Time Fourier Transform): Splits a wiggly sound wave into a "musical equalizer" showing how much bass, mid, and treble exist over time so notes/chords become obvious.\n• 960-pt: Analyzes 960 samples (20 ms) at a time to produce 480 frequency buckets.\n• Hann: Gently fades the edges of that 960-sample slice to zero like a smooth bell curve so hard cuts don’t create fake buzzing.\n• Causal: Looks ONLY at the present and past — never the future — because live audio hasn’t happened yet!',
    whyHere:
      'Raw wave squiggles hide musical pitch; turning them into a clean frequency spectrogram makes notes and drums easy for the neural network to read.',
    conceptId: 'stft-explained',
  },
  'latent-vector': {
    id: 'latent-vector',
    term: 'Latent Vector (256-d)',
    plainTitle: 'What is a "latent vector"?',
    meaning:
      'Think of it as a compact "musical fingerprint" — just a list of 256 numbers that summarizes the essence of a 40 ms sound (its pitch, chord flavor, drum punch, brightness) without storing 3,840 raw waveform numbers. "Latent" simply means "hidden/internal": the model invented its own compressed language during training.',
    whyHere:
      'Compressing raw audio into a 256-number fingerprint throws away useless noise while keeping everything needed to recognize or rebuild the sound.',
    conceptId: 'latent-quantize',
  },
  quantize: {
    id: 'quantize',
    term: 'Quantize (Snap to Choices)',
    plainTitle: 'What does it mean to "quantize" something?',
    meaning:
      'Quantizing means rounding a smooth, continuous range of values into a fixed menu of discrete choices — like snapping any exact paint color to the nearest crayon in a 256-crayon box. MRT3 uses quantization in TWO places:\n1) Audio Tokens (RVQ): Snaps a continuous 256-d sound fingerprint into integer dictionary IDs (0..1023) so the Transformer can predict them like words.\n2) Model Weights (4–8 bit): Packs the network’s stored numbers into fewer bits so your Mac’s memory can stream 2.36B weights in under 40 ms.',
    whyHere:
      'Audio quantization lets a Transformer speak "audio words"; weight quantization makes the giant brain fast enough for real-time jamming.',
    conceptId: 'latent-quantize',
  },
  'rvq-codebook': {
    id: 'rvq-codebook',
    term: 'RVQ Codebook Table',
    plainTitle: 'What is an "RVQ Codebook Table" & why stack 8–12 of them?',
    meaning:
      'A Codebook Table is a lookup dictionary of 1,024 preset sound fingerprints (each 256 numbers long). Instead of describing a whole band with one entry, Residual VQ stacks 8–12 dictionaries coarse-to-fine: Table q0 picks the best rough sketch (kick & bass), subtracts it to see what detail is still missing (the "residual"), Table q1 matches that missing detail (chord & snare), and each next table polishes what is left!',
    whyHere:
      'One giant dictionary would need trillions of rows to sound realistic. 12 tiny 1,024-row dictionaries added together capture studio-grade 48 kHz stereo audio cleanly.',
    conceptId: 'rvq',
  },
  'cfg-tokens': {
    id: 'cfg-tokens',
    term: '3 Discretized CFG Scale Tokens',
    plainTitle: 'What are "3 discretized CFG scale tokens"?',
    meaning:
      'CFG (Classifier-Free Guidance) is a set of "obedience knobs" — e.g., how strictly the band obeys your text style ("slow blues") and how tightly it follows your live guitar. Because Transformers read discrete token IDs instead of raw slider decimals, each knob value (like 4.5 or 3.0) is snapped ("discretized") to an integer token ID and fed into the Encoder as 3 control tokens.',
    whyHere:
      'Passing the knob settings directly as tokens lets MRT3 steer adherence in a single fast forward pass (instead of running the whole model twice per frame!).',
    conceptId: 'cfg',
  },
  'musiccoca-space': {
    id: 'musiccoca-space',
    term: 'MusicCoCa Style Embedder',
    plainTitle: 'What does MusicCoCa actually do?',
    meaning:
      'MusicCoCa is a translator trained on millions of songs paired with text descriptions (like CLIP, but for music). It maps both English prompts ("slow blues in A minor") and real audio clips into the SAME 768-number map so your text lands right next to real blues recordings.',
    whyHere:
      'It bridges human language to musical sound — letting you steer the band’s genre with plain text without retraining the audio model.',
    conceptId: 'musiccoca',
  },
  'encoder-layers': {
    id: 'encoder-layers',
    term: 'Encoder Layers (10L)',
    plainTitle: 'What is the purpose of the 10 Streaming Encoder layers?',
    meaning:
      'The Encoder is the "Listener." Layer 0 sees raw individual notes and attacks; middle layers connect notes into chords and beat subdivisions; top layers grasp multi-bar progressions across ~20 seconds.',
    whyHere:
      'Each layer builds a deeper musical understanding of YOUR playing and stores it in its rolling memory so the AI band can read your intent.',
    conceptId: 'layer-roles',
  },
  'temporal-decoder': {
    id: 'temporal-decoder',
    term: 'Temporal Decoder (10L)',
    plainTitle: 'What is a "Temporal Decoder" & what is its purpose?',
    meaning:
      'The Temporal Decoder is the "Composer." At every 40 ms step in time ("temporal" = across time), it combines (1) what the AI band just played with (2) what your guitar is playing (via Cross-Attention) to compose one high-level 3,072-number plan for the next 40 ms.',
    whyHere:
      'Splitting "composing across time" (Temporal Decoder) from "filling in fine audio detail" (Depthformer) keeps the 2.36B model fast enough for live jamming.',
    conceptId: 'layer-roles',
  },
  'depthformer-purpose': {
    id: 'depthformer-purpose',
    term: 'Depthformer (6L)',
    plainTitle: 'Why have a separate 6-layer Depthformer?',
    meaning:
      'After the big Temporal Decoder decides the musical idea for the next 40 ms, the small 6-layer Depthformer ("Detail Painter") loops 8–12 times inside that same frame to pick the exact RVQ sound-dictionary IDs from coarse (bass/kick) to fine (cymbal air).',
    whyHere:
      'It is 20× smaller than the Temporal Decoder, so looping it 8–12 times takes only ~6–10 ms instead of ~150 ms!',
    conceptId: 'depthformer',
  },
  'kv-ring': {
    id: 'kv-ring',
    term: 'Rolling 50-Frame KV Cache',
    plainTitle: 'What is a "rolling 50-frame KV cache"?',
    meaning:
      'A fixed circular notepad holding the last 50 frames (2.0 seconds) of past musical notes. Every 40 ms, the newest frame overwrites the oldest slot so memory never grows and speed stays constant even if you jam for hours.',
    whyHere:
      'Without a KV cache, the model would have to re-read your whole jam from the beginning every 40 ms and quickly lag out.',
    conceptId: 'kv-cache',
  },
  'logits-topk': {
    id: 'logits-topk',
    term: 'Logits & Top-K=30',
    plainTitle: 'What are "logits" and "Top-K=30"?',
    meaning:
      'Logits are raw confidence scores for every possible sound-dictionary entry (all 12,294 choices). Before rolling the dice to pick one, Top-K=30 throws away the 12,264 low-scoring weird sounds and only samples from the 30 best-fitting musical candidates.',
    whyHere:
      'Prevents random harsh audio glitches while still keeping the band’s performance lively and non-repetitive.',
    conceptId: 'sampling',
  },
};
