/**
 * Plain-English explanations answering "Why does this block exist?"
 * and "What does each layer do?" for every stage in the 3D MRT3 pipeline.
 */

export const STAGE_PLAIN_GUIDES = {
  overview: {
    whyTitle: 'Why is the model split into all these stages?',
    whyText:
      'A Transformer cannot read raw microphone numbers directly or output speaker sound directly. So the pipeline works like a human musician: (1) Ears turn sound into compact symbols (SpectroStream), (2) a Listener understands your guitar & genre (Encoder), (3) a Composer decides what the band plays next (Temporal Decoder), (4) a Detail Painter fills in tone & shimmer (Depthformer), and (5) Speakers turn symbols back into stereo audio.',
    layerGuide: null,
    jargonIds: ['air-pressure', 'latent-vector', 'quantize', 'temporal-decoder'],
  },
  'input-wave': {
    whyTitle: 'Why start with 1,920 pairs of numbers?',
    whyText:
      'Sound is air vibrating against your microphone. Every 40 milliseconds, your computer records 1,920 snapshots of that air pressure for Left and Right channels. Right now these numbers are just raw squiggles — the AI cannot tell yet whether you played an A minor chord or tapped the guitar body.',
    layerGuide: null,
    jargonIds: ['air-pressure', 'stft'],
  },
  'ss-encoder': {
    whyTitle: 'Why do we need SpectroStream Encoder?',
    whyText:
      'Feeding 3,840 raw audio numbers every 40 ms straight into a huge Transformer would be way too slow and noisy. SpectroStream acts like human ears: it converts raw squiggles into frequencies (notes/overtones), compresses them into a compact musical fingerprint, and translates that into just 8 dictionary IDs — 480× smaller!',
    layerGuide: [
      ['Step 1 · STFT', 'Turns raw wave squiggles into a frequency chart (bass, mids, treble) so notes stand out.'],
      ['Step 2 · 7× 2D CNN', 'Zooms out 7 times to distill the 480 frequency bars into one 256-number musical fingerprint (latent vector).'],
      ['Step 3 · 8 RVQ Tables', 'Snaps that fingerprint to 8 discrete sound-dictionary IDs (coarse beat/pitch → finer guitar tone).'],
    ],
    jargonIds: ['stft', 'latent-vector', 'quantize', 'rvq-codebook'],
  },
  musiccoca: {
    whyTitle: 'Why do we need MusicCoCa + Role + CFG?',
    whyText:
      'Your guitar alone does not tell the AI what genre you want ("slow blues" vs "70s funk"), which instruments it should play ("bass+drums" vs "keys"), or how strictly it should obey you. MusicCoCa translates English words into musical style numbers, then merges your style, live guitar, instrument role, and obedience knobs into one unified 3,072-number briefing for the brain.',
    layerGuide: null,
    jargonIds: ['musiccoca-space', 'cfg-tokens', 'quantize'],
  },
  encoder: {
    whyTitle: 'Why do we need a 10-Layer Streaming Encoder?',
    whyText:
      'This is the "Active Listener" half of the brain. One 40 ms slice is too short to know the tempo or chord progression — it sounds like a single tiny click! By saving the last 2 seconds of frames in a rolling memory (KV cache) and stacking 10 layers, the Encoder recognizes your key, chord changes, groove, and phrasing across ~20 seconds.',
    layerGuide: [
      ['Layers L0–L2 (Local)', 'Detect immediate pick attacks, note pitches, and short rhythmic hits.'],
      ['Layers L3–L6 (Musical)', 'Group recent notes into chords, tempo grid, and strumming feel.'],
      ['Layers L7–L9 (Big Picture)', 'Track full 4-bar chord progressions, energy build-ups, and phrasing over ~20 s.'],
    ],
    jargonIds: ['encoder-layers', 'kv-ring', 'quantize'],
  },
  'cross-attn': {
    whyTitle: 'Why do we need the Cross-Attention Bridge?',
    whyText:
      'Without this bridge, the AI band would play in a soundproof room — completely ignoring your guitar! Cross-Attention is how the AI band "listens" to you: at every layer, the band sends a question ("what chord and beat is the guitarist on right now?") across the bridge to look up your Encoder memory.',
    layerGuide: null,
    jargonIds: ['encoder-layers', 'temporal-decoder', 'kv-ring'],
  },
  'temporal-decoder': {
    whyTitle: 'Why do we need a 10-Layer Temporal Decoder?',
    whyText:
      'This is the "AI Band Composer." While the Encoder listens to YOU, the Temporal Decoder remembers what the AI band just played AND listens to your guitar (via Cross-Attention) to decide the next 40 ms of bass, drums, and keys. It is called "Temporal" because it steps forward through TIME (frame by frame), producing one high-level musical plan.',
    layerGuide: [
      ['Layers L0–L2 (Groove Lock)', 'Align the band’s timing with your latest guitar strum and previous drum hit.'],
      ['Layers L3–L6 (Harmony)', 'Choose bass notes and chord voicings that fit your guitar key and style prompt.'],
      ['Layers L7–L9 (Arrangement)', 'Finalize the full 3,072-number musical plan for the next 40 ms (dynamics, fills, phrasing).'],
    ],
    jargonIds: ['temporal-decoder', 'kv-ring', 'quantize'],
  },
  depthformer: {
    whyTitle: 'Why do we need a separate 6-Layer Depthformer?',
    whyText:
      'Each 40 ms of rich stereo audio needs 8 to 12 sound-dictionary IDs (from bass/kick down to cymbal sparkle). Running the giant 2.1-billion-parameter Temporal Decoder 12 times per frame would be 12× too slow! So this small, fast 6-layer "Detail Painter" takes the Composer’s single plan and picks the 8–12 IDs in order, making sure fine overtones match the bass & chord.',
    layerGuide: [
      ['Step q0–q2 (Skeleton)', 'Picks the core bass pitch, kick punch, snare crack, and main chord tones first.'],
      ['Step q3–q7 (Body & Tone)', 'Adds instrument warmth, pluck attack, stereo width, and midrange clarity matching q0–q2.'],
      ['Step q8–q11 (Fine Air)', 'Adds ultra-high cymbal shimmer & room air (skipped in 8-bit Compact to save 4.3 ms!).'],
    ],
    jargonIds: ['depthformer-purpose', 'rvq-codebook', 'logits-topk'],
  },
  'ss-decoder': {
    whyTitle: 'Why do we need SpectroStream Decoder?',
    whyText:
      'Your speakers cannot play integer dictionary IDs like [#388, #742, #215] — they need smooth stereo sound waves! SpectroStream Decoder reverses the Encoder: it looks up each ID’s 256-number sound piece in the RVQ tables, adds them together coarse-to-fine, expands them back into 480 frequency bars, and converts frequencies back into a smooth audio wave.',
    layerGuide: [
      ['Step 1 · RVQ Sum', 'Looks up all 8–12 dictionary entries and adds them together (rough sketch + fine details).'],
      ['Step 2 · 7× Transposed CNN', 'Expands the 256-number fingerprint back up into a full 480-bin stereo frequency spectrogram.'],
      ['Step 3 · Causal iSTFT', 'Converts frequencies back into 1,920 smooth stereo audio wave samples (always clean FP32!).'],
    ],
    jargonIds: ['rvq-codebook', 'latent-vector', 'stft'],
  },
  'output-wave': {
    whyTitle: 'Why does the output loop back to the Decoder?',
    whyText:
      'Two things happen at the finish line: (1) The 1,920 stereo samples play immediately through your speakers so you hear the band live, and (2) the 8–12 chosen sound IDs loop straight back into the Temporal Decoder for the NEXT 40 ms slice — otherwise the AI band would forget what note it just played and sound like random noise!',
    layerGuide: null,
    jargonIds: ['air-pressure', 'temporal-decoder'],
  },
};
