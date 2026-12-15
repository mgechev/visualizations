/**
 * Deep-learning-friendly concept explanations & canonical research paper citations
 * for Magenta RealTime 3 (MRT3), Transformers, Attention, Audio Codecs, and Quantization.
 * Tailored for readers who know deep learning (CNNs, embeddings, backprop, softmax)
 * without assuming prior Transformer or audio-codec expertise.
 */

export const CONCEPTS = {
  'stft-explained': {
    id: 'stft-explained',
    short: 'Wave & STFT',
    title: 'Air Pressure (PCM) → Causal 960-pt Hann STFT',
    category: 'Plain-English Audio Basics',
    equation: 'PCM [1920, 2]  →  Hann Window (960)  →  Causal STFT [480 freq bins]',
    intuition:
      'Sound is air vibrating against a microphone, measured 48,000 times per second as numbers from -1.0 to +1.0 (air-pressure readings). Raw wave squiggles hide what notes you played, so STFT converts them into a musical equalizer over time (480 frequency buckets). "960-pt" means a 20 ms slice, "Hann" smoothly fades the slice edges to prevent fake buzz, and "Causal" means it ONLY looks at the present & past — never the future!',
    inMrt3:
      'SpectroStream runs this exact Causal 960-pt Hann STFT in clean FP32 at the very start of every 40 ms frame so the neural network immediately sees your guitar notes and chords.',
    papers: [
      {
        title: 'High Fidelity Neural Audio Compression — EnCodec (Défossez et al., 2022)',
        url: 'https://arxiv.org/abs/2210.13438',
        note: 'Explains causal STFT front-ends for streaming neural audio codecs.',
      },
    ],
  },
  'latent-quantize': {
    id: 'latent-quantize',
    short: 'Latents & Quantize',
    title: 'Latent Vectors ("Musical Fingerprints") & Quantization',
    category: 'Plain-English ML Basics',
    equation: '3,840 wave floats → 256-d Latent z → Snap to Discrete Choice (Quantize)',
    intuition:
      'A "latent vector" is simply a compact list of 256 hidden numbers that acts like a musical fingerprint (pitch, warmth, attack, stereo feel). "Quantizing" means rounding a smooth continuous value to a fixed menu of discrete choices — like matching any paint color to a 256-crayon box. MRT3 uses quantization in two distinct ways: snapping audio fingerprints to dictionary token IDs (RVQ), and packing 2.36B neural weights into 4–8 bit integers for Mac RAM speed.',
    inMrt3:
      'Audio token quantization lets the Transformer predict sound like words in an LLM, while weight quantization shrinks memory traffic so your Mac hits the 40 ms real-time budget.',
    papers: [
      {
        title: 'SoundStream: An End-to-End Neural Audio Codec (Zeghidour et al., 2021)',
        url: 'https://arxiv.org/abs/2107.03312',
        note: 'Introduces latent audio compression and Residual Vector Quantization.',
      },
    ],
  },
  'layer-roles': {
    id: 'layer-roles',
    short: 'Why 3 Layer Stacks?',
    title: 'What Every Layer Stack Does (Encoder vs Temporal Decoder vs Depthformer)',
    category: 'Plain-English Architecture',
    equation: 'Listener (10L Enc)  →  Composer (10L Temporal Dec)  →  Detail Painter (6L Depth)',
    intuition:
      'MRT3 divides live jamming into three jobs just like a human band: (1) The 10-Layer Encoder is the Listener — early layers hear notes & hits, deeper layers understand chords and 20-second progressions. (2) The 10-Layer Temporal Decoder is the Composer — advancing through TIME (frame by frame), it listens to your guitar + its own past output to decide one high-level musical plan for the next 40 ms. (3) The 6-Layer Depthformer is the Detail Painter — unpacking that single plan into 8–12 coarse-to-fine audio tokens quickly.',
    inMrt3:
      'Splitting "composing across time" from "painting fine audio detail" lets MRT3 have a huge 2.1B musical brain while running the 8–12× inner loop on a tiny 91M model!',
    papers: [
      {
        title: 'Magenta RealTime 3 (Google DeepMind)',
        url: 'https://magenta.withgoogle.com/mrt3',
        note: 'Official architecture overview of MRT3’s hierarchical streaming design.',
      },
    ],
  },
  'self-attention': {
    id: 'self-attention',
    short: 'Self-Attention (Q/K/V)',
    title: 'Multi-Head Self-Attention (Queries, Keys, Values)',
    category: 'Transformer Core',
    equation: 'Attn(Q, K, V) = softmax(Q · Kᵀ / √d_k) · V',
    intuition:
      'Think of Self-Attention as a differentiable database lookup over past time steps. A layer takes its current vector x and passes it through three separate learned linear layers: W_Q creates a Query ("what musical pattern am I looking for?"), W_K creates a Key ("what pattern do I represent?"), and W_V creates a Value ("what information should I send if matched?"). Taking the dot product Q · Kᵀ scores similarity against every past frame, dividing by √128 keeps gradients healthy before Softmax, and multiplying by V produces a weighted mix of relevant past context.',
    inMrt3:
      'MRT3 runs 24 parallel attention heads (128-d each → 3,072-d total) in every Encoder and Temporal Decoder layer. Different heads specialize automatically: some track the kick/downbeat, others track chord roots, guitar transients, or stereo groove.',
    papers: [
      {
        title: 'Attention Is All You Need (Vaswani et al., 2017)',
        url: 'https://arxiv.org/abs/1706.03762',
        note: 'Original Transformer paper introducing scaled dot-product & multi-head attention.',
      },
    ],
  },
  'cross-attention': {
    id: 'cross-attention',
    short: 'Cross-Attention',
    title: 'Streaming Cross-Attention (How the AI Band Listens)',
    category: 'Transformer Core',
    equation: 'XAttn = softmax(Q_decoder · K_encoderᵀ / √128) · V_encoder',
    intuition:
      'Cross-Attention uses the exact same math as Self-Attention, with one crucial twist: Queries (Q) come from the Decoder (the AI band deciding what to play next), while Keys (K) and Values (V) come from the Encoder (which just processed your live guitar and text prompt). Every decoder layer directly queries the encoder’s memory to stay harmonically and rhythmically locked to you.',
    inMrt3:
      'All 10 Temporal Decoder layers cross-attend into the Encoder’s 50-frame (2.0 s) KV cache with zero lookahead frames, letting bass and drums react to your chord changes and strum dynamics within 40 ms.',
    papers: [
      {
        title: 'Attention Is All You Need — Encoder–Decoder Attention (Vaswani et al., 2017)',
        url: 'https://arxiv.org/abs/1706.03762',
        note: 'Section 3.2.3 explains encoder–decoder cross-attention.',
      },
      {
        title: 'Magenta RealTime 3 (Google DeepMind)',
        url: 'https://magenta.withgoogle.com/mrt3',
        note: 'Official overview of MRT3’s streaming audio-to-audio accompaniment architecture.',
      },
    ],
  },
  'kv-cache': {
    id: 'kv-cache',
    short: 'KV Cache & Ring Buffer',
    title: 'Rolling 50-Frame KV Cache (Sliding Window Attention)',
    category: 'Streaming Inference',
    equation: 'KV_ring[t mod 50] ← (K_t, V_t)  ⇒  O(1) compute / frame',
    intuition:
      'In a standard Transformer, generating a new frame would require recomputing K and V for every previous frame (growing slower over time). A KV Cache saves past (Key, Value) tensors in memory so each new step only projects the single incoming frame. Because live music runs forever, MRT3 caps each layer’s cache to a circular 50-frame (2.0 s) ring buffer — overwriting the oldest slot every 40 ms.',
    inMrt3:
      'Each layer attends over 2.0 s directly, and stacking 10 layers lets musical context propagate hop-by-hop across ~20 seconds while keeping per-frame compute strictly constant forever (unlike an RNN, which compresses everything into 1 lossy vector).',
    papers: [
      {
        title: 'Mistral 7B — Sliding Window & Rolling Buffer Cache (Jiang et al., 2023)',
        url: 'https://arxiv.org/abs/2310.06825',
        note: 'Clear visual explanation of rolling KV ring buffers & multi-layer receptive fields.',
      },
      {
        title: 'Fast Transformer Decoding (Shazeer, 2019)',
        url: 'https://arxiv.org/abs/1911.02150',
        note: 'Analyzes KV cache memory bandwidth during incremental autoregressive decoding.',
      },
    ],
  },
  rope: {
    id: 'rope',
    short: 'RoPE & Attention Sinks',
    title: 'Rotary Positional Embeddings (RoPE) & Attention Sinks',
    category: 'Positional & Streaming',
    equation: '⟨R(t)q, R(s)k⟩ = qᵀ R(s − t) k  (+ learned sink logit)',
    intuition:
      'Dot-product attention treats inputs like an unordered set — without positional info, a Transformer wouldn’t know whether a drum hit happened 1 frame ago or 40 frames ago. RoPE rotates pairs of dimensions in Q and K by angles proportional to frame timestamp t, so their dot product automatically encodes exact relative time distance (t − s). Attention Sinks add a dedicated learned dummy slot to Softmax so heads have a harmless "parking spot" when no recent frame is strongly relevant — preventing numerical blowups during infinite streaming.',
    inMrt3:
      'Every Encoder and Temporal Decoder self-attention block uses RoPE + learned attention sink scalars so live jams stay rock-solid even after playing continuously for hours.',
    papers: [
      {
        title: 'RoFormer: Rotary Position Embedding (Su et al., 2021)',
        url: 'https://arxiv.org/abs/2104.09864',
        note: 'Derives RoPE’s relative-distance rotation property.',
      },
      {
        title: 'Efficient Streaming Language Models with Attention Sinks (Xiao et al., 2023)',
        url: 'https://arxiv.org/abs/2309.17453',
        note: 'Explains why streaming sliding-window Transformers collapse without Attention Sinks.',
      },
    ],
  },
  rmsnorm: {
    id: 'rmsnorm',
    short: 'RMSNorm & Residuals',
    title: 'Pre-RMSNorm & Residual Stream',
    category: 'Transformer Core',
    equation: 'RMSNorm(x) = (x / √(mean(x²) + ε)) · γ   |   x ← x + Sublayer(RMSNorm(x))',
    intuition:
      'If you know BatchNorm or LayerNorm from CNNs, RMSNorm is a faster, leaner LayerNorm that skips subtracting the mean and simply divides a vector by its root-mean-square magnitude before scaling by learned weights γ. Placing it before each Attention and FFN block ("Pre-Norm") keeps the main residual highway x clean and prevents activation drift across deep stacks.',
    inMrt3:
      'Runs in full FP32/BF16 before every Attention and FFN block (negligible 6 KB per layer), stabilizing activations right before quantized matrix multiplications.',
    papers: [
      {
        title: 'Root Mean Square Layer Normalization (Zhang & Sennrich, 2019)',
        url: 'https://arxiv.org/abs/1910.07467',
        note: 'Shows RMSNorm matches LayerNorm quality while reducing compute overhead.',
      },
    ],
  },
  dad: {
    id: 'dad',
    short: 'DAD (α=0.9)',
    title: 'Distance-Aware Dropout / Decay (DAD α = 0.9)',
    category: 'Live Jamming Stability',
    equation: 'score(Δt) ← score(Δt) · α^Δt   (α = 0.9 on Temporal Decoder self-history)',
    intuition:
      'Autoregressive models suffer from "exposure bias": if a decoder trusts its own past output too strongly, it falls into a self-reinforcing loop and ignores new live input. DAD gently decays the Temporal Decoder’s attention to its own older frames while keeping full-strength Cross-Attention to your live guitar — forcing the band to stay musically responsive.',
    inMrt3:
      'Applied to Temporal Decoder Self-Attention (`α = 0.9`). Toggle it ON/OFF inside the Layer X-Ray Attention Map to see how it clears stale AI history past ~1.2 s.',
    papers: [
      {
        title: 'Magenta RealTime 3 — Architecture & Live Accompaniment (Google DeepMind)',
        url: 'https://magenta.withgoogle.com/mrt3',
        note: 'Details MRT3’s streaming accompaniment conditioning & responsiveness design.',
      },
    ],
  },
  depthformer: {
    id: 'depthformer',
    short: 'Depthformer',
    title: 'Hierarchical Depthformer (Temporal × Depth Transformer)',
    category: 'Hierarchical Audio LM',
    equation: 'Temporal (10L, 3072-d, 1×/frame)  →  Depthformer (6L, 1024-d, 8–12×/frame)',
    intuition:
      'Each 40 ms audio frame needs 12 discrete RVQ tokens. Feeding all 12 tokens sequentially through a giant 2.1B backbone would make it 12× slower. Instead, MRT3 splits the problem hierarchically: the big Temporal Decoder predicts one rich 3,072-d "plan" for the next 40 ms, then a tiny 91M-param Depthformer runs 8–12 quick autoregressive micro-steps to unpack coarse-to-fine audio tokens q0 → q11 conditioned on that plan!',
    inMrt3:
      'Because the Depthformer loops once per codebook, stopping at 8 codebooks (8-bit Compact) skips 4 full 6-layer Transformer passes per frame — saving ~4.3 ms on M1 Pro with zero change to the musical brain!',
    papers: [
      {
        title: 'Autoregressive Image/Audio Generation with RQ-Transformer (Lee et al., 2022)',
        url: 'https://arxiv.org/abs/2203.01941',
        note: 'Introduces the Spatial/Temporal + Depth Transformer hierarchy for RVQ tokens.',
      },
      {
        title: 'Moshi: Full-Duplex Speech-Text Foundation Model (Défossez et al., 2024)',
        url: 'https://arxiv.org/abs/2410.00037',
        note: 'Popularized real-time streaming Temporal + Depth Transformer architecture for live audio.',
      },
    ],
  },
  rvq: {
    id: 'rvq',
    short: 'RVQ & SpectroStream',
    title: 'Residual Vector Quantization (RVQ) & SpectroStream Codec',
    category: 'Neural Audio Codec',
    equation: 'ẑ = E_0[q_0] + E_1[q_1] + … + E_{K-1}[q_{K-1}]  (each E_k ∈ ℝ^{1024×256})',
    intuition:
      'Transformers predict discrete token IDs (like words in an LLM), not raw audio samples. A Neural Audio Codec (SpectroStream) uses a causal 2D CNN over STFT spectrograms to compress 40 ms of stereo audio into one 256-d latent vector z. Vector Quantization snaps z to the nearest entry in a 1,024-row codebook table E_0 (giving integer token q_0). Residual VQ repeats this 11 more times on the leftover error r_k = z − ẑ_prev: q_0 captures beat & bass, q_1–q_7 capture chords & instrument body, and q_8–q_11 capture subtle ultra-high air.',
    inMrt3:
      'SpectroStream always runs in clean FP32 (never quantized) at 48 kHz stereo (25 Hz frame rate). Input uses 8 RVQ codebooks; output uses 8 (Compact) or 12 (Studio) codebooks.',
    papers: [
      {
        title: 'SoundStream: An End-to-End Neural Audio Codec (Zeghidour et al., 2021)',
        url: 'https://arxiv.org/abs/2107.03312',
        note: 'Foundational paper introducing Residual Vector Quantization (RVQ) for neural audio.',
      },
      {
        title: 'High Fidelity Neural Audio Compression — EnCodec (Défossez et al., 2022)',
        url: 'https://arxiv.org/abs/2210.13438',
        note: 'Details 48 kHz stereo multi-scale STFT + RVQ audio compression.',
      },
    ],
  },
  musiccoca: {
    id: 'musiccoca',
    short: 'MusicCoCa',
    title: 'MusicCoCa Joint Text–Audio Style Embedder',
    category: 'Multimodal Conditioning',
    equation: 'Prompt("slow blues in A minor") → 768-d embedding → 12 style RVQ codes',
    intuition:
      'Like CLIP for images, MusicCoCa is trained contrastively on millions of audio clips and text descriptions so that a text prompt ("warm jazz trio") lands near actual jazz-trio audio in a shared 768-d embedding space. That vector is quantized into 12 style tokens and projected into the Encoder’s 3,072-d input alongside your guitar.',
    inMrt3:
      'Runs asynchronously on CPU via TFLite only when you change the text prompt — adding virtually zero latency (0.15 ms) to the 40 ms audio loop.',
    papers: [
      {
        title: 'MuLan: Joint Embedding of Music Audio and Natural Language (Huang et al., 2022)',
        url: 'https://arxiv.org/abs/2208.12415',
        note: 'Google Research’s text–music contrastive embedding model.',
      },
      {
        title: 'CoCa: Contrastive Captioners are Image-Text Foundation Models (Yu et al., 2022)',
        url: 'https://arxiv.org/abs/2205.01917',
        note: 'Contrastive + captioning architecture behind MusicCoCa.',
      },
    ],
  },
  cfg: {
    id: 'cfg',
    short: 'CFG Steering',
    title: 'Classifier-Free Guidance (CFG)',
    category: 'Controllable Generation',
    equation: 'logits_guided = logits_uncond + w · (logits_cond − logits_uncond)',
    intuition:
      'During training, conditioning signals (text style, guitar audio, role) are randomly dropped out so the same network learns both conditional and unconditional music generation. At inference time, subtracting the unconditional logits isolates the pure directional "push" of your style prompt or guitar input, letting you dial adherence up or down with scalar weights w.',
    inMrt3:
      'MRT3 even passes the desired CFG weights directly as 3 discretized conditioning tokens into the Encoder so a single forward pass produces guided accompaniment in real time!',
    papers: [
      {
        title: 'Classifier-Free Diffusion Guidance (Ho & Salimans, 2022)',
        url: 'https://arxiv.org/abs/2207.12598',
        note: 'Original paper introducing Classifier-Free Guidance.',
      },
    ],
  },
  quantization: {
    id: 'quantization',
    short: 'Quantization (4–8 bit)',
    title: 'Group-Wise Affine Weight Quantization (group_size = 64) & GPTQ',
    category: 'On-Device Speed',
    equation: 'q = round((w − b) / s) ∈ [0, 2^b − 1]   |   ŵ = b + q · s',
    intuition:
      'Because single-frame generation (batch=1) is bottlenecked by how fast the GPU can stream 2.36B weights out of unified RAM, storing each weight as a 16-bit float (4.7 GB) is too slow for 40 ms on M1 Pro (200 GB/s). Group-wise affine quantization splits every matrix row into tiny blocks of 64 weights, stores one FP16 scale s and bias b per block, and packs the 64 weights into 4, 5, 6, or 8-bit integers. Inside the Metal GPU kernel, weights are dequantized back to FP16 on the fly before multiplying. GPTQ improves 4-bit quality by using calibration data + inverse Hessians to adjust remaining weights for rounding errors.',
    inMrt3:
      '4-bit gives 16 levels/group (fast, simpler phrasing), 6-bit gives 64 levels, and 8-bit gives 256 levels (virtually lossless!). Mixed 8/5-bit keeps the sensitive Depthformer at 8-bit while compressing the 2.1B backbone to 5-bit.',
    papers: [
      {
        title: 'GPTQ: Accurate Post-Training Quantization for Transformers (Frantar et al., 2022)',
        url: 'https://arxiv.org/abs/2210.17323',
        note: 'Hessian-calibrated 4-bit weight quantization used for MRT3’s 4-bit Fast GPTQ model.',
      },
      {
        title: 'MLX: An Array Framework for Apple Silicon (Apple ML Research)',
        url: 'https://github.com/ml-explore/mlx',
        note: 'Implements fused Metal group_size=64 affine quantized matmul kernels.',
      },
    ],
  },
  sampling: {
    id: 'sampling',
    short: 'Soft-Cap & Top-K',
    title: 'Logit Soft-Capping (±30), Temperature & Top-K=30 Sampling',
    category: 'Token Sampling',
    equation: 'l_cap = 30 · tanh(l / 30)  →  p = softmax(TopK_30(l_cap) / T)',
    intuition:
      'Before turning raw output scores (logits) over 12,294 audio tokens into probabilities via Softmax, MRT3 applies a smooth tanh ceiling at ±30 ("soft-capping") so runaway logits never saturate training or inference. Then Top-K=30 zeroes out the 12,264 unlikely tail tokens (preventing jarring audio glitches) and Temperature T controls musical creativity vs predictability.',
    inMrt3:
      'Applied at the end of every Depthformer micro-step (to_logits [12,294 × 1,024]) to sample each RVQ codebook token q0…q11.',
    papers: [
      {
        title: 'Gemma 2: Logit Soft-Capping in Transformers (Google DeepMind, 2024)',
        url: 'https://arxiv.org/abs/2408.00118',
        note: 'Documents the 30 · tanh(x / 30) attention & final logit soft-capping technique.',
      },
      {
        title: 'The Curious Case of Neural Text Degeneration — Top-K / Nucleus Sampling (Holtzman et al., 2019)',
        url: 'https://arxiv.org/abs/1904.09751',
        note: 'Explains why truncating low-probability tail tokens prevents incoherent output.',
      },
    ],
  },
};

export const CONCEPT_ORDER = [
  'stft-explained',
  'latent-quantize',
  'layer-roles',
  'self-attention',
  'cross-attention',
  'kv-cache',
  'rope',
  'rmsnorm',
  'dad',
  'depthformer',
  'rvq',
  'musiccoca',
  'cfg',
  'quantization',
  'sampling',
];

export const STAGE_CONCEPTS = {
  overview: ['layer-roles', 'stft-explained', 'latent-quantize', 'self-attention', 'cross-attention'],
  'input-wave': ['stft-explained', 'latent-quantize'],
  'ss-encoder': ['stft-explained', 'latent-quantize', 'rvq'],
  musiccoca: ['musiccoca', 'cfg', 'latent-quantize'],
  encoder: ['layer-roles', 'self-attention', 'kv-cache', 'rope'],
  'cross-attn': ['cross-attention', 'layer-roles', 'kv-cache'],
  'temporal-decoder': ['layer-roles', 'self-attention', 'dad', 'cross-attention'],
  depthformer: ['depthformer', 'layer-roles', 'sampling', 'rvq'],
  'ss-decoder': ['rvq', 'stft-explained', 'latent-quantize'],
  'output-wave': ['stft-explained', 'layer-roles'],
};

/**
 * Helper to render crisp clickable inline concept pills anywhere in the UI.
 */
export function renderConceptPills(ids) {
  return ids
    .map((id) => CONCEPTS[id])
    .filter(Boolean)
    .map(
      (c) =>
        `<button class="concept-pill" data-concept="${c.id}" type="button" title="Explain ${c.title}">? ${c.short}</button>`,
    )
    .join('');
}
