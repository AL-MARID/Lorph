import React, { useId } from 'react';

export type BrandProviderKind =
  | 'ollama'
  | 'ollama_cloud'
  | 'ollama_local'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'gemma'
  | 'xai'
  | 'grok'
  | 'deepseek'
  | 'dashscope'
  | 'qwen'
  | 'kimi'
  | 'zai'
  | 'minimax'
  | 'mistral'
  | 'meta'
  | 'nvidia'
  | 'cohere'
  | 'huggingface'
  | 'groq'
  | 'openrouter'
  | 'pollinations'
  | 'ovh'
  | 'cloudflare'
  | 'cerebras'
  | 'sambanova'
  | 'modelscope'
  | 'kilocode'
  | 'microsoft'
  | 'perplexity'
  | 'hunyuan'
  | 'baidu'
  | 'doubao'
  | 'stepfun'
  | 'yi'
  | 'radeon'
  | 'liquid'
  | 'xiaomi'
  | 'custom'
  | 'model_generic'
  | string;

export type CanonicalBrandKey =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'gemma'
  | 'xai'
  | 'grok'
  | 'deepseek'
  | 'qwen'
  | 'ollama'
  | 'kimi'
  | 'zai'
  | 'minimax'
  | 'mistral'
  | 'meta'
  | 'nvidia'
  | 'cohere'
  | 'huggingface'
  | 'groq'
  | 'openrouter'
  | 'pollinations'
  | 'ovh'
  | 'cloudflare'
  | 'cerebras'
  | 'sambanova'
  | 'modelscope'
  | 'kilocode'
  | 'microsoft'
  | 'perplexity'
  | 'hunyuan'
  | 'baidu'
  | 'doubao'
  | 'stepfun'
  | 'yi'
  | 'radeon'
  | 'liquid'
  | 'xiaomi'
  | 'custom'
  | 'model_generic';

export interface BrandAssetMeta {
  key: CanonicalBrandKey;
  title: string;
  source: string;
  license: string;
  colorMode: 'monochrome' | 'brand_color' | 'brand_multicolor';
  opticalScale: number;
}

export const BRAND_ICON_METADATA: Record<CanonicalBrandKey, BrandAssetMeta> = {
  openai: {
    key: 'openai',
    title: 'OpenAI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/openai.svg)',
    license: 'MIT / OpenAI Brand Blossom',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  anthropic: {
    key: 'anthropic',
    title: 'Anthropic',
    source: 'simple-icons@16.39.0 (icons/anthropic.svg)',
    license: 'CC0-1.0 / Anthropic Mark',
    colorMode: 'monochrome',
    opticalScale: 1.04,
  },
  gemini: {
    key: 'gemini',
    title: 'Google Gemini',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/gemini-color.svg)',
    license: 'MIT / Google Gemini Sparkle',
    colorMode: 'brand_multicolor',
    opticalScale: 1.06,
  },
  gemma: {
    key: 'gemma',
    title: 'Google Gemma',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/gemma-color.svg)',
    license: 'MIT / Google Gemma Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1.04,
  },
  xai: {
    key: 'xai',
    title: 'xAI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/xai.svg)',
    license: 'MIT / xAI Corporate Emblem',
    colorMode: 'monochrome',
    opticalScale: 0.98,
  },
  grok: {
    key: 'grok',
    title: 'Grok',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/grok.svg)',
    license: 'MIT / Grok Orbital Mark',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  deepseek: {
    key: 'deepseek',
    title: 'DeepSeek',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/deepseek-color.svg)',
    license: 'MIT / Brand primary #4D6BFE',
    colorMode: 'brand_color',
    opticalScale: 1.06,
  },
  qwen: {
    key: 'qwen',
    title: 'Qwen / Alibaba DashScope',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/qwen.svg)',
    license: 'MIT / Monochrome dark-mode contrast',
    colorMode: 'monochrome',
    opticalScale: 1.02,
  },
  ollama: {
    key: 'ollama',
    title: 'Ollama',
    source: 'simple-icons@16.39.0 (icons/ollama.svg)',
    license: 'CC0-1.0 / Ollama Mascot',
    colorMode: 'monochrome',
    opticalScale: 1.02,
  },
  kimi: {
    key: 'kimi',
    title: 'Kimi / Moonshot AI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/kimi-color.svg)',
    license: 'MIT / Kimi Mark',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  zai: {
    key: 'zai',
    title: 'GLM / Z.ai (Zhipu AI)',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/zai.svg)',
    license: 'MIT / Z.ai Geometric Z',
    colorMode: 'monochrome',
    opticalScale: 0.96,
  },
  minimax: {
    key: 'minimax',
    title: 'MiniMax',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/minimax-color.svg)',
    license: 'MIT / MiniMax Waveform',
    colorMode: 'brand_multicolor',
    opticalScale: 1.04,
  },
  mistral: {
    key: 'mistral',
    title: 'Mistral AI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/mistral-color.svg)',
    license: 'MIT / Mistral Pixelated M',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  meta: {
    key: 'meta',
    title: 'Meta / Llama',
    source: 'simple-icons@16.39.0 (icons/meta.svg)',
    license: 'CC0-1.0 / Meta Infinity (#0082FB)',
    colorMode: 'brand_color',
    opticalScale: 1.04,
  },
  nvidia: {
    key: 'nvidia',
    title: 'NVIDIA',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/nvidia-color.svg)',
    license: 'MIT / NVIDIA Eye (#74B71B)',
    colorMode: 'brand_color',
    opticalScale: 1.04,
  },
  cohere: {
    key: 'cohere',
    title: 'Cohere',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/cohere-color.svg)',
    license: 'MIT / Cohere Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  huggingface: {
    key: 'huggingface',
    title: 'Hugging Face',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/huggingface-color.svg)',
    license: 'MIT / Hugging Face Emoji',
    colorMode: 'brand_multicolor',
    opticalScale: 1.04,
  },
  groq: {
    key: 'groq',
    title: 'Groq',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/groq.svg)',
    license: 'MIT / Groq Mark',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  openrouter: {
    key: 'openrouter',
    title: 'OpenRouter',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/openrouter.svg)',
    license: 'MIT / OpenRouter Emblem',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  pollinations: {
    key: 'pollinations',
    title: 'Pollinations',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/pollinations.svg)',
    license: 'MIT / Pollinations Emblem',
    colorMode: 'monochrome',
    opticalScale: 1.04,
  },
  ovh: {
    key: 'ovh',
    title: 'OVHcloud AI Endpoints',
    source: 'simple-icons@16.39.0 (icons/ovh.svg)',
    license: 'CC0-1.0 / OVHcloud Emblem',
    colorMode: 'monochrome',
    opticalScale: 1.02,
  },
  cloudflare: {
    key: 'cloudflare',
    title: 'Cloudflare Workers AI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/cloudflare-color.svg)',
    license: 'MIT / Cloudflare Cloud',
    colorMode: 'brand_multicolor',
    opticalScale: 1.06,
  },
  cerebras: {
    key: 'cerebras',
    title: 'Cerebras',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/cerebras-color.svg)',
    license: 'MIT / Cerebras Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1.02,
  },
  sambanova: {
    key: 'sambanova',
    title: 'SambaNova',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/sambanova-color.svg)',
    license: 'MIT / SambaNova Emblem (#EE7624)',
    colorMode: 'brand_color',
    opticalScale: 1,
  },
  modelscope: {
    key: 'modelscope',
    title: 'ModelScope',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/modelscope-color.svg)',
    license: 'MIT / ModelScope Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1.02,
  },
  kilocode: {
    key: 'kilocode',
    title: 'Kilo Gateway',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/kilocode.svg)',
    license: 'MIT / Kilo Emblem',
    colorMode: 'monochrome',
    opticalScale: 0.96,
  },
  microsoft: {
    key: 'microsoft',
    title: 'Microsoft / Phi',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/microsoft-color.svg)',
    license: 'MIT / Microsoft Squares',
    colorMode: 'brand_multicolor',
    opticalScale: 0.98,
  },
  perplexity: {
    key: 'perplexity',
    title: 'Perplexity / Sonar',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/perplexity-color.svg)',
    license: 'MIT / Perplexity Prism (#22B8CD)',
    colorMode: 'brand_color',
    opticalScale: 1,
  },
  hunyuan: {
    key: 'hunyuan',
    title: 'Tencent Hunyuan',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/hunyuan-color.svg)',
    license: 'MIT / Hunyuan Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  baidu: {
    key: 'baidu',
    title: 'Baidu / ERNIE',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/baidu-color.svg)',
    license: 'MIT / Baidu Paw (#2932E1)',
    colorMode: 'brand_color',
    opticalScale: 1.02,
  },
  doubao: {
    key: 'doubao',
    title: 'Doubao',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/doubao-color.svg)',
    license: 'MIT / Doubao Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  stepfun: {
    key: 'stepfun',
    title: 'StepFun',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/stepfun-color.svg)',
    license: 'MIT / StepFun Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 0.98,
  },
  yi: {
    key: 'yi',
    title: '01.AI / Yi',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/yi-color.svg)',
    license: 'MIT / Yi Emblem',
    colorMode: 'brand_multicolor',
    opticalScale: 1,
  },
  radeon: {
    key: 'radeon',
    title: 'AMD Radeon Cloud',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/amdradeoncloud.svg)',
    license: 'MIT / AMD Radeon Cloud Mark',
    colorMode: 'monochrome',
    opticalScale: 0.96,
  },
  liquid: {
    key: 'liquid',
    title: 'Liquid AI',
    source: '@lobehub/icons-static-svg@1.107.0 (icons/liquid.svg)',
    license: 'MIT / Liquid Emblem',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  xiaomi: {
    key: 'xiaomi',
    title: 'Xiaomi / MiMo',
    source: 'simple-icons@16.39.0 (icons/xiaomi.svg)',
    license: 'CC0-1.0 / Xiaomi Orange Emblem (#FF6900)',
    colorMode: 'brand_color',
    opticalScale: 0.96,
  },
  custom: {
    key: 'custom',
    title: 'Custom Provider',
    source: 'LORPH Neutral Modular Gateway Icon (internal non-branded vector)',
    license: 'Internal',
    colorMode: 'monochrome',
    opticalScale: 1,
  },
  model_generic: {
    key: 'model_generic',
    title: 'AI Model',
    source: 'LORPH Minimal Model Node Vector (neutral placeholder when family has no verified logo)',
    license: 'Internal',
    colorMode: 'monochrome',
    opticalScale: 0.96,
  },
};

export function resolveCanonicalBrand(provider?: BrandProviderKind): CanonicalBrandKey {
  const key = (provider || '').toLowerCase().trim();
  if (key === 'openai') return 'openai';
  if (key === 'anthropic' || key === 'claude') return 'anthropic';
  if (key === 'gemma') return 'gemma';
  if (key === 'gemini' || key === 'google' || key === 'googlegemini') return 'gemini';
  if (key === 'xai') return 'xai';
  if (key === 'grok') return 'grok';
  if (key === 'deepseek') return 'deepseek';
  if (key === 'dashscope' || key === 'qwen' || key === 'alibaba') return 'qwen';
  if (key === 'ollama' || key === 'ollama_cloud' || key === 'ollama_local') return 'ollama';
  if (key === 'kimi' || key === 'moonshot' || key === 'moonshotai') return 'kimi';
  if (key === 'zai' || key === 'z-ai' || key === 'z.ai' || key === 'zhipu' || key === 'glm') return 'zai';
  if (key === 'minimax') return 'minimax';
  if (key === 'mistral' || key === 'mistralai') return 'mistral';
  if (key === 'meta' || key === 'meta-llama' || key === 'llama') return 'meta';
  if (key === 'nvidia') return 'nvidia';
  if (key === 'cohere') return 'cohere';
  if (key === 'huggingface' || key === 'hugging face' || key === 'hugging face router') return 'huggingface';
  if (key === 'groq') return 'groq';
  if (key === 'openrouter') return 'openrouter';
  if (key === 'pollinations') return 'pollinations';
  if (key === 'ovh' || key === 'ovhcloud' || key === 'ovhcloud ai endpoints') return 'ovh';
  if (key === 'cloudflare' || key === 'cloudflare workers ai') return 'cloudflare';
  if (key === 'cerebras') return 'cerebras';
  if (key === 'sambanova') return 'sambanova';
  if (key === 'modelscope') return 'modelscope';
  if (key === 'kilo' || key === 'kilocode' || key === 'kilo gateway') return 'kilocode';
  if (key === 'microsoft' || key === 'azure') return 'microsoft';
  if (key === 'perplexity' || key === 'sonar') return 'perplexity';
  if (key === 'hunyuan') return 'hunyuan';
  if (key === 'baidu' || key === 'ernie') return 'baidu';
  if (key === 'doubao') return 'doubao';
  if (key === 'stepfun') return 'stepfun';
  if (key === 'yi' || key === '01-ai') return 'yi';
  if (key === 'radeon' || key === 'amdradeoncloud' || key === 'amd radeon cloud') return 'radeon';
  if (key === 'liquid') return 'liquid';
  if (key === 'xiaomi' || key === 'mimo') return 'xiaomi';
  if (key === 'model_generic' || key === 'generic') return 'model_generic';
  return 'custom';
}

/**
 * Returns the verified provider emblem ONLY for providers with authentic SVGs,
 * `'custom'` strictly for user-defined custom gateways, and `null` for smaller
 * Free Hub aggregators without a verified official logo (never guessing/faking).
 */
export function resolveProviderBadgeBrand(
  providerId?: string,
  providerLabel?: string,
  providerType?: string
): CanonicalBrandKey | null {
  const pid = (providerId || '').toLowerCase().trim();
  const label = (providerLabel || '').toLowerCase().trim();

  if (providerType === 'custom_provider' || pid.startsWith('custom_')) {
    return 'custom';
  }
  if (
    providerType === 'ollama_local' ||
    providerType === 'ollama_cloud' ||
    pid === 'ollama' ||
    pid === 'ollama_cloud' ||
    pid === 'ollama_local' ||
    label === 'ollama cloud' ||
    label === 'ollama local' ||
    label === 'ollama'
  ) {
    return 'ollama';
  }

  const candidates = [pid, label];
  for (const raw of candidates) {
    if (!raw) continue;
    if (raw === 'openai') return 'openai';
    if (raw === 'anthropic') return 'anthropic';
    if (raw === 'gemini' || raw === 'google gemini') return 'gemini';
    if (raw === 'xai') return 'xai';
    if (raw === 'deepseek') return 'deepseek';
    if (raw === 'dashscope' || raw.includes('qwen') || raw.includes('dashscope')) return 'qwen';
    if (raw === 'pollinations') return 'pollinations';
    if (raw === 'ovh' || raw.includes('ovhcloud')) return 'ovh';
    if (raw === 'kilo' || raw === 'kilocode' || raw.includes('kilo gateway')) return 'kilocode';
    if (raw === 'groq') return 'groq';
    if (raw === 'openrouter') return 'openrouter';
    if (raw === 'mistral' || raw === 'mistral ai') return 'mistral';
    if (raw === 'nvidia' || raw === 'nvidia nim') return 'nvidia';
    if (raw === 'cohere') return 'cohere';
    if (raw === 'cloudflare' || raw.includes('cloudflare')) return 'cloudflare';
    if (raw === 'zhipu' || raw.includes('z.ai') || raw.includes('zhipu')) return 'zai';
    if (raw === 'huggingface' || raw.includes('hugging face')) return 'huggingface';
    if (raw === 'cerebras') return 'cerebras';
    if (raw === 'sambanova') return 'sambanova';
    if (raw === 'modelscope') return 'modelscope';
    if (raw === 'radeon' || raw.includes('amd radeon')) return 'radeon';
  }

  return null;
}

/**
 * Splits `"Model Label [Provider Name]"` safely using the trailing `[Provider Name]`.
 */
export function parseModelDisplayAndProvider(
  rawName: string,
  providerId?: string,
  providerType?: string
): { modelLabel: string; providerLabel: string | null } {
  const trimmed = (rawName || '').trim();
  if (trimmed.endsWith(']')) {
    const openIdx = trimmed.lastIndexOf(' [');
    if (openIdx > 0) {
      const modelLabel = trimmed.slice(0, openIdx).trim();
      const providerLabel = trimmed.slice(openIdx + 2, -1).trim();
      if (modelLabel && providerLabel) {
        return { modelLabel, providerLabel };
      }
    }
  }
  if (providerType === 'ollama_local' || providerId === 'ollama_local') {
    return { modelLabel: trimmed, providerLabel: 'Ollama Local' };
  }
  if (providerType === 'ollama_cloud' || providerId === 'ollama_cloud') {
    return { modelLabel: trimmed, providerLabel: 'Ollama Cloud' };
  }
  return { modelLabel: trimmed, providerLabel: null };
}

function stripOuterProviderPrefix(rawId: string, providerId?: string): string {
  let clean = (rawId || '').replace(/^ollama_(?:local|cloud)::/i, '').trim();
  const lower = clean.toLowerCase();
  if (providerId) {
    const pLower = `${providerId.toLowerCase()}/`;
    if (lower.startsWith(pLower)) {
      clean = clean.slice(pLower.length);
    }
  } else if (clean.includes('/')) {
    // Strip outer Free Hub / Router wrapper slugs like `ovh/`, `router9/`, `xkiro/`, `kilo/`, `openrouter/`
    const [first, ...rest] = clean.split('/');
    const firstLower = first.toLowerCase();
    const wrapperSet = new Set([
      'pollinations',
      'ovh',
      'kilo',
      'aihorde',
      'llm7',
      'gemini',
      'groq',
      'openrouter',
      'mistral',
      'nvidia',
      'cohere',
      'cloudflare',
      'zhipu',
      'huggingface',
      'cerebras',
      'sambanova',
      'aclide',
      'agnes',
      'aion',
      'airforce',
      'bazaarlink',
      'blaze',
      'blockrun',
      'clod',
      'dreamprompting',
      'electronhub',
      'gizmo',
      'inferbase',
      'llmtr',
      'logfare',
      'modelscope',
      'moondream',
      'nara',
      'plugsky',
      'radeon',
      'requesty',
      'router9',
      'routeway',
      'sealion',
      'septor',
      'simplellm',
      'speka',
      'typhoon',
      'unorouter',
      'waterfall',
      'xkiro',
      'dashscope',
    ]);
    if (wrapperSet.has(firstLower) || firstLower.startsWith('custom_')) {
      clean = rest.join('/');
    }
  }
  return clean.replace(/^@cf\//i, '');
}

/**
 * Infers the authentic model family brand icon for a model row/selector button.
 * Falls back to `'ollama'` for custom Ollama modelfiles, official provider mark for
 * official providers, or `'model_generic'` for unknown models (never faking brand logos).
 */
export function inferBrandFromModelId(
  modelId?: string,
  providerType?: string,
  providerId?: string,
  displayName?: string
): CanonicalBrandKey {
  const cleanId = stripOuterProviderPrefix(modelId || '', providerId).toLowerCase();
  const cleanLabel = (displayName || '')
    .replace(/\s+\[[^\]]+\]$/, '')
    .trim()
    .toLowerCase();
  const targets = [cleanId, cleanLabel].filter(Boolean);

  for (const s of targets) {
    // Google Gemma must precede Gemini
    if (/(?:^|[\/_.\s-])(?:diffusion)?gemma(?:[\/_.:0-9\s-]|$)/.test(s)) return 'gemma';
    if (/(?:^|[\/_.\s-])gemini(?:[\/_.:0-9\s-]|$)/.test(s)) return 'gemini';

    // OpenAI
    if (
      /(?:^|[\/_.\s-])(?:openai|chatgpt|gpt|o[134])(?:[\/_.:0-9\s-]|$)/.test(s) ||
      s === 'openai' ||
      s.startsWith('openai-')
    ) {
      return 'openai';
    }

    // Anthropic
    if (/(?:^|[\/_.\s-])(?:anthropic|claude)(?:[\/_.:0-9\s-]|$)/.test(s)) return 'anthropic';

    // Grok / xAI
    if (/(?:^|[\/_.\s-])grok(?:[\/_.:0-9\s-]|$)/.test(s)) return 'grok';
    if (/(?:^|\/)xai(?:\/|$)/.test(s)) return 'xai';

    // DeepSeek
    if (/deepseek/.test(s)) return 'deepseek';

    // Alibaba Qwen / QwQ
    if (/(?:^|[\/_.\s-])(?:qwen|qwq)(?:[\/_.:0-9a-z\s-]|$)/.test(s) || /(?:^|\/)(?:qwen|alibaba|dashscope)\//.test(s)) {
      return 'qwen';
    }

    // Kimi / Moonshot AI
    if (/kimi|moonshot/.test(s)) return 'kimi';

    // GLM / Z.ai / Zhipu
    if (/(?:^|[\/_.\s-])(?:chatglm|glm|z-ai|zhipu)(?:[\/_.:0-9\s-]|$)/.test(s)) return 'zai';

    // MiniMax
    if (/minimax/.test(s)) return 'minimax';

    // Mistral AI
    if (
      /(?:mistral|mixtral|codestral|ministral|devstral|voxtral|leanstral|pixtral)/.test(s)
    ) {
      return 'mistral';
    }

    // Meta / Llama
    if (
      /(?:^|[\/_.\s-])(?:meta-llama|llama)(?:[\/_.:0-9\s-]|$)/.test(s) ||
      /(?:^|\/)meta\//.test(s)
    ) {
      return 'meta';
    }

    // NVIDIA
    if (
      /nemotron|nemoguard|ising-calibration/.test(s) ||
      /(?:^|\/)nvidia\//.test(s)
    ) {
      return 'nvidia';
    }

    // Cohere
    if (/(?:^|\/)(?:cohere\/|command-[ar]|c4ai-aya|north-mini-code)/.test(s)) return 'cohere';

    // Microsoft
    if (/(?:^|\/)microsoft\//.test(s) || /(?:^|[\/_.\s-])phi-[0-9]/.test(s)) return 'microsoft';

    // Liquid AI
    if (/(?:^|\/)liquid\//.test(s) || /(?:^|[\/_.\s-])lfm-/.test(s)) return 'liquid';

    // Xiaomi MiMo
    if (/(?:^|[\/_.\s-])mimo-[a-z0-9]/.test(s)) return 'xiaomi';

    // Tencent Hunyuan
    if (/hunyuan/.test(s)) return 'hunyuan';

    // Baidu ERNIE
    if (/(?:^|[\/_.\s-])ernie(?:[\/_.:0-9\s-]|$)/.test(s) || /(?:^|\/)baidu\//.test(s)) return 'baidu';

    // Doubao
    if (/doubao/.test(s)) return 'doubao';

    // StepFun
    if (/stepfun/.test(s) || /(?:^|[\/_.\s-])step-[0-9]/.test(s)) return 'stepfun';

    // 01.AI Yi
    if (/(?:^|\/)01-ai\//.test(s) || /(?:^|[\/_.\s-])yi-(?:large|medium|vision|coder|spark|1\.5|lightning)/.test(s)) {
      return 'yi';
    }

    // Perplexity Sonar
    if (/perplexity/.test(s) || /(?:^|[\/_.\s-])sonar(?:[\/_.:0-9\s-]|$)/.test(s)) return 'perplexity';

    // Aggregator auto aliases with verified branding
    if (s.includes('kilo-auto')) return 'kilocode';
    if (s === 'openrouter/free' || s === 'free') return 'openrouter';
  }

  // Fallback by provider ONLY when authentic
  if (
    providerType === 'ollama_local' ||
    providerType === 'ollama_cloud' ||
    providerId === 'ollama_local' ||
    providerId === 'ollama_cloud' ||
    (!providerId && modelId && (modelId.toLowerCase().includes(':cloud') || modelId.toLowerCase().includes('-cloud')))
  ) {
    return 'ollama';
  }

  if (providerType === 'official' && providerId) {
    return resolveCanonicalBrand(providerId);
  }

  return 'model_generic';
}

interface ProviderBrandIconProps {
  provider: BrandProviderKind;
  size?: number;
  className?: string;
}

export const ProviderBrandIcon: React.FC<ProviderBrandIconProps> = ({
  provider,
  size = 16,
  className = 'text-[#fafafa]',
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const brand = resolveCanonicalBrand(provider);
  const meta = BRAND_ICON_METADATA[brand];
  const renderSize = Math.max(9, Math.round(size * meta.opticalScale));

  // OpenAI
  if (brand === 'openai') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="openai"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
      </svg>
    );
  }

  // Anthropic
  if (brand === 'anthropic') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="anthropic"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z" />
      </svg>
    );
  }

  // Google Gemini
  if (brand === 'gemini') {
    const g0 = `lorph-gemini-g0-${uid}`;
    const g1 = `lorph-gemini-g1-${uid}`;
    const g2 = `lorph-gemini-g2-${uid}`;
    const geminiPath =
      'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z';

    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="gemini"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d={geminiPath} fill="#3186FF" />
        <path d={geminiPath} fill={`url(#${g0})`} />
        <path d={geminiPath} fill={`url(#${g1})`} />
        <path d={geminiPath} fill={`url(#${g2})`} />
        <defs>
          <linearGradient gradientUnits="userSpaceOnUse" id={g0} x1="7" x2="11" y1="15.5" y2="12">
            <stop stopColor="#08B962" />
            <stop offset="1" stopColor="#08B962" stopOpacity="0" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={g1} x1="8" x2="11.5" y1="5.5" y2="11">
            <stop stopColor="#F94543" />
            <stop offset="1" stopColor="#F94543" stopOpacity="0" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={g2} x1="3.5" x2="17.5" y1="13.5" y2="12">
            <stop stopColor="#FABC12" />
            <stop offset="0.46" stopColor="#FABC12" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    );
  }

  // Google Gemma
  if (brand === 'gemma') {
    const gemId = `lorph-gemma-g0-${uid}`;
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="gemma"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gemId} x1="24.419%" x2="75.194%" y1="75.581%" y2="25.194%">
            <stop offset="0%" stopColor="#446EFF" />
            <stop offset="36.661%" stopColor="#2E96FF" />
            <stop offset="83.221%" stopColor="#B1C5FF" />
          </linearGradient>
        </defs>
        <path
          d="M12.34 5.953a8.233 8.233 0 01-.247-1.125V3.72a8.25 8.25 0 015.562 2.232H12.34zm-.69 0c.113-.373.199-.755.257-1.145V3.72a8.25 8.25 0 00-5.562 2.232h5.304zm-5.433.187h5.373a7.98 7.98 0 01-.267.696 8.41 8.41 0 01-1.76 2.65L6.216 6.14zm-.264-.187H2.977v.187h2.915a8.436 8.436 0 00-2.357 5.767H0v.186h3.535a8.436 8.436 0 002.357 5.767H2.977v.186h2.976v2.977h.187v-2.915a8.436 8.436 0 005.767 2.357V24h.186v-3.535a8.436 8.436 0 005.767-2.357v2.915h.186v-2.977h2.977v-.186h-2.915a8.436 8.436 0 002.357-5.767H24v-.186h-3.535a8.436 8.436 0 00-2.357-5.767h2.915v-.187h-2.977V2.977h-.186v2.915a8.436 8.436 0 00-5.767-2.357V0h-.186v3.535A8.436 8.436 0 006.14 5.892V2.977h-.187v2.976zm6.14 14.326a8.25 8.25 0 005.562-2.233H12.34c-.108.367-.19.743-.247 1.126v1.107zm-.186-1.087a8.015 8.015 0 00-.258-1.146H6.345a8.25 8.25 0 005.562 2.233v-1.087zm-8.186-7.285h1.107a8.23 8.23 0 001.125-.247V6.345a8.25 8.25 0 00-2.232 5.562zm1.087.186H3.72a8.25 8.25 0 002.232 5.562v-5.304a8.012 8.012 0 00-1.145-.258zm15.47-.186a8.25 8.25 0 00-2.232-5.562v5.315c.367.108.743.19 1.126.247h1.107zm-1.086.186c-.39.058-.772.144-1.146.258v5.304a8.25 8.25 0 002.233-5.562h-1.087zm-1.332 5.69V12.41a7.97 7.97 0 00-.696.267 8.409 8.409 0 00-2.65 1.76l3.346 3.346zm0-6.18v-5.45l-.012-.013h-5.451c.076.235.162.468.26.696a8.698 8.698 0 001.819 2.688 8.698 8.698 0 002.688 1.82c.228.097.46.183.696.259zM6.14 17.848V12.41c.235.078.468.167.696.267a8.403 8.403 0 012.688 1.799 8.404 8.404 0 011.799 2.688c.1.228.19.46.267.696H6.152l-.012-.012zm0-6.245V6.326l3.29 3.29a8.716 8.716 0 01-2.594 1.728 8.14 8.14 0 01-.696.259zm6.257 6.257h5.277l-3.29-3.29a8.716 8.716 0 00-1.728 2.594 8.135 8.135 0 00-.259.696zm-2.347-7.81a9.435 9.435 0 01-2.88 1.96 9.14 9.14 0 012.88 1.94 9.14 9.14 0 011.94 2.88 9.435 9.435 0 011.96-2.88 9.14 9.14 0 012.88-1.94 9.435 9.435 0 01-2.88-1.96 9.434 9.434 0 01-1.96-2.88 9.14 9.14 0 01-1.94 2.88z"
          fill={`url(#${gemId})`}
          fillRule="evenodd"
        />
      </svg>
    );
  }

  // xAI
  if (brand === 'xai') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="xai"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M6.469 8.776L16.512 23h-4.464L2.005 8.776H6.47zm-.004 7.9l2.233 3.164L6.467 23H2l4.465-6.324zM22 2.582V23h-3.659V7.764L22 2.582zM22 1l-9.952 14.095-2.233-3.163L17.533 1H22z" />
      </svg>
    );
  }

  // Grok
  if (brand === 'grok') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="grok"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815" />
      </svg>
    );
  }

  // DeepSeek
  if (brand === 'deepseek') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="deepseek"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z"
          fill="#4D6BFE"
        />
      </svg>
    );
  }

  // Qwen / Alibaba DashScope
  if (brand === 'qwen') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="qwen"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M19.713 2.825h-5.907c0-.251-.066-.503-.196-.728L12.819.728A1.46 1.46 0 0 0 11.559 0h-1.58c-.52 0-1 .275-1.26.728l-2.42 4.19a1.45 1.45 0 0 0 0 1.453l.791 1.37c.26.448.74.727 1.26.727h11.36c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-.79-1.37a1.46 1.46 0 0 0-1.26-.728zM.195 9.905l2.951 5.115a1.46 1.46 0 0 0-.531.531l-.791 1.37a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h4.84c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451L5.086 7.083a1.46 1.46 0 0 0-1.26-.728h-1.58c-.52 0-1 .276-1.26.728l-.79 1.37a1.45 1.45 0 0 0 0 1.452m15.888 13.367 2.951-5.115c.217.125.469.196.728.196h1.582c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-2.42-4.191a1.46 1.46 0 0 0-1.259-.728h-1.582c-.52 0-1 .276-1.259.728l-5.678 9.838a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h1.582c.52 0 1-.275 1.26-.728z" />
      </svg>
    );
  }

  // Ollama
  if (brand === 'ollama') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="ollama"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M16.361 10.26a.894.894 0 0 0-.558.47l-.072.148.001.207c0 .193.004.217.059.353.076.193.152.312.291.448.24.238.51.3.872.205a.86.86 0 0 0 .517-.436.752.752 0 0 0 .08-.498c-.064-.453-.33-.782-.724-.897a1.06 1.06 0 0 0-.466 0zm-9.203.005c-.305.096-.533.32-.65.639a1.187 1.187 0 0 0-.06.52c.057.309.31.59.598.667.362.095.632.033.872-.205.14-.136.215-.255.291-.448.055-.136.059-.16.059-.353l.001-.207-.072-.148a.894.894 0 0 0-.565-.472 1.02 1.02 0 0 0-.474.007Zm4.184 2c-.131.071-.223.25-.195.383.031.143.157.288.353.407.105.063.112.072.117.136.004.038-.01.146-.029.243-.02.094-.036.194-.036.222.002.074.07.195.143.253.064.052.076.054.255.059.164.005.198.001.264-.03.169-.082.212-.234.15-.525-.052-.243-.042-.28.087-.355.137-.08.281-.219.324-.314a.365.365 0 0 0-.175-.48.394.394 0 0 0-.181-.033c-.126 0-.207.03-.355.124l-.085.053-.053-.032c-.219-.13-.259-.145-.391-.143a.396.396 0 0 0-.193.032zm.39-2.195c-.373.036-.475.05-.654.086-.291.06-.68.195-.951.328-.94.46-1.589 1.226-1.787 2.114-.04.176-.045.234-.045.53 0 .294.005.357.043.524.264 1.16 1.332 2.017 2.714 2.173.3.033 1.596.033 1.896 0 1.11-.125 2.064-.727 2.493-1.571.114-.226.169-.372.22-.602.039-.167.044-.23.044-.523 0-.297-.005-.355-.045-.531-.288-1.29-1.539-2.304-3.072-2.497a6.873 6.873 0 0 0-.855-.031zm.645.937a3.283 3.283 0 0 1 1.44.514c.223.148.537.458.671.662.166.251.26.508.303.82.02.143.01.251-.043.482-.08.345-.332.705-.672.957a3.115 3.115 0 0 1-.689.348c-.382.122-.632.144-1.525.138-.582-.006-.686-.01-.853-.042-.57-.107-1.022-.334-1.35-.68-.264-.28-.385-.535-.45-.946-.03-.192.025-.509.137-.776.136-.326.488-.73.836-.963.403-.269.934-.46 1.422-.512.187-.02.586-.02.773-.002zm-5.503-11a1.653 1.653 0 0 0-.683.298C5.617.74 5.173 1.666 4.985 2.819c-.07.436-.119 1.04-.119 1.503 0 .544.064 1.24.155 1.721.02.107.031.202.023.208a8.12 8.12 0 0 1-.187.152 5.324 5.324 0 0 0-.949 1.02 5.49 5.49 0 0 0-.94 2.339 6.625 6.625 0 0 0-.023 1.357c.091.78.325 1.438.727 2.04l.13.195-.037.064c-.269.452-.498 1.105-.605 1.732-.084.496-.095.629-.095 1.294 0 .67.009.803.088 1.266.095.555.288 1.143.503 1.534.071.128.243.393.264.407.007.003-.014.067-.046.141a7.405 7.405 0 0 0-.548 1.873c-.062.417-.071.552-.071.991 0 .56.031.832.148 1.279L3.42 24h1.478l-.05-.091c-.297-.552-.325-1.575-.068-2.597.117-.472.25-.819.498-1.296l.148-.29v-.177c0-.165-.003-.184-.057-.293a.915.915 0 0 0-.194-.25 1.74 1.74 0 0 1-.385-.543c-.424-.92-.506-2.286-.208-3.451.124-.486.329-.918.544-1.154a.787.787 0 0 0 .223-.531c0-.195-.07-.355-.224-.522a3.136 3.136 0 0 1-.817-1.729c-.14-.96.114-2.005.69-2.834.563-.814 1.353-1.336 2.237-1.475.199-.033.57-.028.776.01.226.04.367.028.512-.041.179-.085.268-.19.374-.431.093-.215.165-.333.36-.576.234-.29.46-.489.822-.729.413-.27.884-.467 1.352-.561.17-.035.25-.04.569-.04.319 0 .398.005.569.04a4.07 4.07 0 0 1 1.914.997c.117.109.398.457.488.602.034.057.095.177.132.267.105.241.195.346.374.43.14.068.286.082.503.045.343-.058.607-.053.943.016 1.144.23 2.14 1.173 2.581 2.437.385 1.108.276 2.267-.296 3.153-.097.15-.193.27-.333.419-.301.322-.301.722-.001 1.053.493.539.801 1.866.708 3.036-.062.772-.26 1.463-.533 1.854a2.096 2.096 0 0 1-.224.258.916.916 0 0 0-.194.25c-.054.109-.057.128-.057.293v.178l.148.29c.248.476.38.823.498 1.295.253 1.008.231 2.01-.059 2.581a.845.845 0 0 0-.044.098c0 .006.329.009.732.009h.73l.02-.074.036-.134c.019-.076.057-.3.088-.516.029-.217.029-1.016 0-1.258-.11-.875-.295-1.57-.597-2.226-.032-.074-.053-.138-.046-.141.008-.005.057-.074.108-.152.376-.569.607-1.284.724-2.228.031-.26.031-1.378 0-1.628-.083-.645-.182-1.082-.348-1.525a6.083 6.083 0 0 0-.329-.7l-.038-.064.131-.194c.402-.604.636-1.262.727-2.04a6.625 6.625 0 0 0-.024-1.358 5.512 5.512 0 0 0-.939-2.339 5.325 5.325 0 0 0-.95-1.02 8.097 8.097 0 0 1-.186-.152.692.692 0 0 1 .023-.208c.208-1.087.201-2.443-.017-3.503-.19-.924-.535-1.658-.98-2.082-.354-.338-.716-.482-1.15-.455-.996.059-1.8 1.205-2.116 3.01a6.805 6.805 0 0 0-.097.726c0 .036-.007.066-.015.066a.96.96 0 0 1-.149-.078A4.857 4.857 0 0 0 12 3.03c-.832 0-1.687.243-2.456.698a.958.958 0 0 1-.148.078c-.008 0-.015-.03-.015-.066a6.71 6.71 0 0 0-.097-.725C8.997 1.392 8.337.319 7.46.048a2.096 2.096 0 0 0-.585-.041Zm.293 1.402c.248.197.523.759.682 1.388.03.113.06.244.069.292.007.047.026.152.041.233.067.365.098.76.102 1.24l.002.475-.12.175-.118.178h-.278c-.324 0-.646.041-.954.124l-.238.06c-.033.007-.038-.003-.057-.144a8.438 8.438 0 0 1 .016-2.323c.124-.788.413-1.501.696-1.711.067-.05.079-.049.157.013zm9.825-.012c.17.126.358.46.498.888.28.854.36 2.028.212 3.145-.019.14-.024.151-.057.144l-.238-.06a3.693 3.693 0 0 0-.954-.124h-.278l-.119-.178-.119-.175.002-.474c.004-.669.066-1.19.214-1.772.157-.623.434-1.185.68-1.382.078-.062.09-.063.159-.012z" />
      </svg>
    );
  }

  // Kimi / Moonshot AI
  if (brand === 'kimi') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="kimi"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z"
          fill="#1783FF"
        />
        <path
          d="M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z"
          fill="currentColor"
        />
      </svg>
    );
  }

  // Z.ai / GLM / Zhipu AI
  if (brand === 'zai') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="zai"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M12.105 2L9.927 4.953H.653L2.83 2h9.276zM23.254 19.048L21.078 22h-9.242l2.174-2.952h9.244zM24 2L9.264 22H0L14.736 2H24z" />
      </svg>
    );
  }

  // MiniMax
  if (brand === 'minimax') {
    const mmId = `lorph-minimax-g0-${uid}`;
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="minimax"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={mmId} x1="0%" x2="100.182%" y1="50.057%" y2="50.057%">
            <stop offset="0%" stopColor="#E2167E" />
            <stop offset="100%" stopColor="#FE603C" />
          </linearGradient>
        </defs>
        <path
          d="M16.278 2c1.156 0 2.093.927 2.093 2.07v12.501a.74.74 0 00.744.709.74.74 0 00.743-.709V9.099a2.06 2.06 0 012.071-2.049A2.06 2.06 0 0124 9.1v6.561a.649.649 0 01-.652.645.649.649 0 01-.653-.645V9.1a.762.762 0 00-.766-.758.762.762 0 00-.766.758v7.472a2.037 2.037 0 01-2.048 2.026 2.037 2.037 0 01-2.048-2.026v-12.5a.785.785 0 00-.788-.753.785.785 0 00-.789.752l-.001 15.904A2.037 2.037 0 0113.441 22a2.037 2.037 0 01-2.048-2.026V18.04c0-.356.292-.645.652-.645.36 0 .652.289.652.645v1.934c0 .263.142.506.372.638.23.131.514.131.744 0a.734.734 0 00.372-.638V4.07c0-1.143.937-2.07 2.093-2.07zm-5.674 0c1.156 0 2.093.927 2.093 2.07v11.523a.648.648 0 01-.652.645.648.648 0 01-.652-.645V4.07a.785.785 0 00-.789-.78.785.785 0 00-.789.78v14.013a2.06 2.06 0 01-2.07 2.048 2.06 2.06 0 01-2.071-2.048V9.1a.762.762 0 00-.766-.758.762.762 0 00-.766.758v3.8a2.06 2.06 0 01-2.071 2.049A2.06 2.06 0 010 12.9v-1.378c0-.357.292-.646.652-.646.36 0 .653.29.653.646V12.9c0 .418.343.757.766.757s.766-.339.766-.757V9.099a2.06 2.06 0 012.07-2.048 2.06 2.06 0 012.071 2.048v8.984c0 .419.343.758.767.758.423 0 .766-.339.766-.758V4.07c0-1.143.937-2.07 2.093-2.07z"
          fill={`url(#${mmId})`}
          fillRule="nonzero"
        />
      </svg>
    );
  }

  // Mistral AI
  if (brand === 'mistral') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="mistral"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M3.428 3.4h3.429v3.428H3.428V3.4zm13.714 0h3.43v3.428h-3.43V3.4z" fill="gold" />
        <path d="M3.428 6.828h6.857v3.429H3.429V6.828zm10.286 0h6.857v3.429h-6.857V6.828z" fill="#FFAF00" />
        <path d="M3.428 10.258h17.144v3.428H3.428v-3.428z" fill="#FF8205" />
        <path
          d="M3.428 13.686h3.429v3.428H3.428v-3.428zm6.858 0h3.429v3.428h-3.429v-3.428zm6.856 0h3.43v3.428h-3.43v-3.428z"
          fill="#FA500F"
        />
        <path d="M0 17.114h10.286v3.429H0v-3.429zm13.714 0H24v3.429H13.714v-3.429z" fill="#E10500" />
      </svg>
    );
  }

  // Meta / Llama
  if (brand === 'meta') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="meta"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z"
          fill="#0082FB"
        />
      </svg>
    );
  }

  // NVIDIA
  if (brand === 'nvidia') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="nvidia"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M10.212 8.976V7.62c.127-.01.256-.017.388-.021 3.596-.117 5.957 3.184 5.957 3.184s-2.548 3.647-5.282 3.647a3.227 3.227 0 01-1.063-.175v-4.109c1.4.174 1.681.812 2.523 2.258l1.873-1.627a4.905 4.905 0 00-3.67-1.846 6.594 6.594 0 00-.729.044m0-4.476v2.025c.13-.01.259-.019.388-.024 5.002-.174 8.261 4.226 8.261 4.226s-3.743 4.69-7.643 4.69c-.338 0-.675-.031-1.007-.092v1.25c.278.038.558.057.838.057 3.629 0 6.253-1.91 8.794-4.169.421.347 2.146 1.193 2.501 1.564-2.416 2.083-8.048 3.763-11.24 3.763-.308 0-.603-.02-.894-.048V19.5H24v-15H10.21zm0 9.756v1.068c-3.356-.616-4.287-4.21-4.287-4.21a7.173 7.173 0 014.287-2.138v1.172h-.005a3.182 3.182 0 00-2.502 1.178s.615 2.276 2.507 2.931m-5.961-3.3c1.436-1.935 3.604-3.148 5.961-3.336V6.523C5.81 6.887 2 10.723 2 10.723s2.158 6.427 8.21 7.015v-1.166C5.77 16 4.25 10.958 4.25 10.958h-.002z"
          fill="#74B71B"
          fillRule="nonzero"
        />
      </svg>
    );
  }

  // Cohere
  if (brand === 'cohere') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="cohere"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          clipRule="evenodd"
          d="M8.128 14.099c.592 0 1.77-.033 3.398-.703 1.897-.781 5.672-2.2 8.395-3.656 1.905-1.018 2.74-2.366 2.74-4.18A4.56 4.56 0 0018.1 1H7.549A6.55 6.55 0 001 7.55c0 3.617 2.745 6.549 7.128 6.549z"
          fill="#39594D"
          fillRule="evenodd"
        />
        <path
          clipRule="evenodd"
          d="M9.912 18.61a4.387 4.387 0 012.705-4.052l3.323-1.38c3.361-1.394 7.06 1.076 7.06 4.715a5.104 5.104 0 01-5.105 5.104l-3.597-.001a4.386 4.386 0 01-4.386-4.387z"
          fill="#D18EE2"
          fillRule="evenodd"
        />
        <path
          d="M4.776 14.962A3.775 3.775 0 001 18.738v.489a3.776 3.776 0 007.551 0v-.49a3.775 3.775 0 00-3.775-3.775z"
          fill="#FF7759"
        />
      </svg>
    );
  }

  // Hugging Face
  if (brand === 'huggingface') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="huggingface"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M2.25 11.535c0-3.407 1.847-6.554 4.844-8.258a9.822 9.822 0 019.687 0c2.997 1.704 4.844 4.851 4.844 8.258 0 5.266-4.337 9.535-9.687 9.535S2.25 16.8 2.25 11.535z"
          fill="#FF9D0B"
        />
        <path
          d="M11.938 20.086c4.797 0 8.687-3.829 8.687-8.551 0-4.722-3.89-8.55-8.687-8.55-4.798 0-8.688 3.828-8.688 8.55 0 4.722 3.89 8.55 8.688 8.55z"
          fill="#FFD21E"
        />
        <path
          d="M11.875 15.113c2.457 0 3.25-2.156 3.25-3.263 0-.576-.393-.394-1.023-.089-.582.283-1.365.675-2.224.675-1.798 0-3.25-1.693-3.25-.586 0 1.107.79 3.263 3.25 3.263h-.003z"
          fill="#FF323D"
        />
        <path
          d="M14.76 9.21c.32.108.445.753.767.585.447-.233.707-.708.659-1.204a1.235 1.235 0 00-.879-1.059 1.262 1.262 0 00-1.33.394c-.322.384-.377.92-.14 1.36.153.283.638-.177.925-.079l-.002.003zm-5.887 0c-.32.108-.448.753-.768.585a1.226 1.226 0 01-.658-1.204c.048-.495.395-.913.878-1.059a1.262 1.262 0 011.33.394c.322.384.377.92.14 1.36-.152.283-.64-.177-.925-.079l.003.003zm1.12 5.34a2.166 2.166 0 011.325-1.106c.07-.02.144.06.219.171l.192.306c.069.1.139.175.209.175.074 0 .15-.074.223-.172l.205-.302c.08-.11.157-.188.234-.165.537.168.986.536 1.25 1.026.932-.724 1.275-1.905 1.275-2.633 0-.508-.306-.426-.81-.19l-.616.296c-.52.24-1.148.48-1.824.48-.676 0-1.302-.24-1.823-.48l-.589-.283c-.52-.248-.838-.342-.838.177 0 .703.32 1.831 1.187 2.56l.18.14z"
          fill="#3A3B45"
        />
        <path
          d="M17.812 10.366a.806.806 0 00.813-.8c0-.441-.364-.8-.813-.8a.806.806 0 00-.812.8c0 .442.364.8.812.8zm-11.624 0a.806.806 0 00.812-.8c0-.441-.364-.8-.812-.8a.806.806 0 00-.813.8c0 .442.364.8.813.8zM4.515 13.073c-.405 0-.765.162-1.017.46a1.455 1.455 0 00-.333.925 1.801 1.801 0 00-.485-.074c-.387 0-.737.146-.985.409a1.41 1.41 0 00-.2 1.722 1.302 1.302 0 00-.447.694c-.06.222-.12.69.2 1.166a1.267 1.267 0 00-.093 1.236c.238.533.81.958 1.89 1.405l.24.096c.768.3 1.473.492 1.478.494.89.243 1.808.375 2.732.394 1.465 0 2.513-.443 3.115-1.314.93-1.342.842-2.575-.274-3.763l-.151-.154c-.692-.684-1.155-1.69-1.25-1.912-.195-.655-.71-1.383-1.562-1.383-.46.007-.889.233-1.15.605-.25-.31-.495-.553-.715-.694a1.87 1.87 0 00-.993-.312zm14.97 0c.405 0 .767.162 1.017.46.216.262.333.588.333.925.158-.047.322-.071.487-.074.388 0 .738.146.985.409a1.41 1.41 0 01.2 1.722c.22.178.377.422.445.694.06.222.12.69-.2 1.166.244.37.279.836.093 1.236-.238.533-.81.958-1.889 1.405l-.239.096c-.77.3-1.475.492-1.48.494-.89.243-1.808.375-2.732.394-1.465 0-2.513-.443-3.115-1.314-.93-1.342-.842-2.575.274-3.763l.151-.154c.695-.684 1.157-1.69 1.252-1.912.195-.655.708-1.383 1.56-1.383.46.007.889.233 1.15.605.25-.31.495-.553.718-.694.244-.162.523-.265.814-.3l.176-.012z"
          fill="#FF9D0B"
        />
        <path
          d="M9.785 20.132c.688-.994.638-1.74-.305-2.667-.945-.928-1.495-2.288-1.495-2.288s-.205-.788-.672-.714c-.468.074-.81 1.25.17 1.971.977.721-.195 1.21-.573.534-.375-.677-1.405-2.416-1.94-2.751-.532-.332-.907-.148-.782.541.125.687 2.357 2.35 2.14 2.707-.218.362-.983-.42-.983-.42S2.953 14.9 2.43 15.46c-.52.558.398 1.026 1.7 1.803 1.308.778 1.41.985 1.225 1.28-.187.295-3.07-2.1-3.34-1.083-.27 1.011 2.943 1.304 2.745 2.006-.2.7-2.265-1.324-2.685-.537-.425.79 2.913 1.718 2.94 1.725 1.075.276 3.813.859 4.77-.522zm4.432 0c-.687-.994-.64-1.74.305-2.667.943-.928 1.493-2.288 1.493-2.288s.205-.788.675-.714c.465.074.807 1.25-.17 1.971-.98.721.195 1.21.57.534.377-.677 1.407-2.416 1.94-2.751.532-.332.91-.148.782.541-.125.687-2.355 2.35-2.137 2.707.215.362.98-.42.98-.42S21.05 14.9 21.57 15.46c.52.558-.395 1.026-1.7 1.803-1.308.778-1.408.985-1.225 1.28.187.295 3.07-2.1 3.34-1.083.27 1.011-2.94 1.304-2.743 2.006.2.7 2.263-1.324 2.685-.537.423.79-2.912 1.718-2.94 1.725-1.077.276-3.815.859-4.77-.522z"
          fill="#FFD21E"
        />
      </svg>
    );
  }

  // Groq
  if (brand === 'groq') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="groq"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M12.036 2c-3.853-.035-7 3-7.036 6.781-.035 3.782 3.055 6.872 6.908 6.907h2.42v-2.566h-2.292c-2.407.028-4.38-1.866-4.408-4.23-.029-2.362 1.901-4.298 4.308-4.326h.1c2.407 0 4.358 1.915 4.365 4.278v6.305c0 2.342-1.944 4.25-4.323 4.279a4.375 4.375 0 01-3.033-1.252l-1.851 1.818A7 7 0 0012.029 22h.092c3.803-.056 6.858-3.083 6.879-6.816v-6.5C18.907 4.963 15.817 2 12.036 2z" />
      </svg>
    );
  }

  // OpenRouter
  if (brand === 'openrouter') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="openrouter"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M18.654 3.87a5.087 5.087 0 110 10.174L23.7 19.09c.64.641.187 1.737-.72 1.737H8.48a8.479 8.479 0 010-16.958h10.175zM8.479 7.26a5.087 5.087 0 100 10.176 5.087 5.087 0 000-10.175z" />
      </svg>
    );
  }

  // Pollinations
  if (brand === 'pollinations') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="pollinations"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M11.823 22.145c.127.192.217.402.276.627.099.336.037.713-.377.725-.279.028-.506-.126-.54-.397-.066-.39.105-.75.299-1.083l.011-.018c.025-.037.057-.073.095-.078h.008c.074-.007.159.122.228.224zm1.596-1.247c.75.31.95 1.246-.084 1.256h-.015c-.52.017-.906-.472-.587-.92.15-.212.417-.42.686-.336zm-3.989-.594c.256.033.512.1.762.16l.037.011c.21.058.458.11.55.297.26.585-.47 1.093-.976 1.103h-.028v-.001c-.413.01-.809-.126-.942-.535-.11-.28-.085-.603.128-.827l.014-.015c.117-.124.282-.212.455-.193zm6.094.237v.014c-.004.302-.148.608-.42.751-.186.093-.417-.01-.588-.15-.171-.147-.283-.356-.382-.568l-.04-.087c-.193-.405.088-.552.405-.627l.04-.01c.058-.012.116-.022.173-.032l.042-.008c.578-.105.792.15.77.717zM2.827 2.991c1.15.86 2.286 1.734 3.376 2.67 2.476 2.166 3.346 5.568 3.452 8.766.048 1.103.108 2.205.199 3.306l.004.04c.019.182.078.563.25.522l.007-.003c.057-.04.086-.123.109-.192.114-.336.194-.693.323-1.026.09-.216.204-.344.377-.411.3-.12.702-.062.87.246.037.05.073.123.11.202l.036.078.02.044.015.03.013.026.013.026c.1.189.223.344.42.264.117-.059.221-.19.319-.283.2-.22.505-.292.713-.053.524.616.5 1.486 0 2.106-.451.585-1.182.7-1.862.586l-.054-.01c-.972-.162-1.555-.96-2.015-1.779l-.03-.055a141.48 141.48 0 00-1.583-2.577l-.03-.045c-.116-.165-.264-.35-.43-.445-.07-.015-.006.127.009.173.467 1.253 1.07 2.425 1.961 3.427l.011.02c.086.168-.045.122-.19.041l-.016-.01-.027-.015-.019-.011a3.561 3.561 0 01-.126-.082l-.075-.05a4.532 4.532 0 01-.78-.67c-.772-.87-1.42-1.838-2.054-2.816l-.375-.58-.165-.255a32.793 32.793 0 00-1.11-1.623c-.415-.567-.89-1.092-1.298-1.666-.774-1.071-1.251-2.312-1.519-3.61-.137-.56-.297-1.114-.438-1.672l-.06-.24c-.094-.38-.166-.784-.129-1.173.083-.894.815-1.97 1.778-1.222zm18.27 14.434c-1.048 1.176-3.299 2.527-4.609 2.154l.002-.002c.014-.019.125-.043.177-.055.838-.192 1.555-.639 2.285-1.058.556-.295 1.048-.682 1.525-1.1l.04-.032c.106-.089.223-.18.352-.214.226-.053.428.11.228.307zM2.012 11.4c1.647.403 2.589 1.718 3.455 3.08l.108.17.226.358c.25.398.502.79.77 1.155.213.305.442.598.666.894.048.058.115.21.05.216h-.011c-.051 0-.127-.062-.172-.106a41.465 41.465 0 01-.727-.698l-.24-.236a26.247 26.247 0 00-1.103-1.032c-.165-.079-.093.137-.027.238.187.286.463.497.695.747.353.352.711.7 1.094 1.018.805.66 1.68 1.232 2.534 1.832l.056.042c.099.074.211.172.205.28-.005.288-1.397.287-1.663.275H7.92c-1.797-.073-3.27-1.012-4.66-2.055l-.138-.105-.097-.073a68.65 68.65 0 01-.287-.22l-.501-.387c-.286-.224-.573-.443-.848-.681C.464 15.3.032 14.098.01 12.882c-.117-1.32.826-1.809 2.003-1.482zm20.708.695l.064.014c.369.078.673.288.899.618.253.37.387.827.28 1.26-.266.87-.806 1.621-1.446 2.26-.15.147-.309.283-.47.418-.178.135-.345.331-.571.376-.19.034-.402-.135-.597-.129-.158 0-.29.092-.41.193-.806.767-1.78 1.286-2.772 1.765l-.186.089-.186.089-.248.117-.017.007c-.189.076-.786.402-.87.234l-.004-.007c-.034-.07.03-.211.091-.298.968-1.244 1.618-2.666 2.246-4.097l.213-.486.255-.576.123-.26c.19-.4.397-.807.726-1.098.77-.65 1.924-.691 2.88-.49zM21.197 4.78c.161.335.22.69.327 1.054.022.084.04.171.04.257v.012a.977.977 0 01-.027.217l-.073.3a7.983 7.983 0 01-.331 1.104c-.32.797-.632 1.597-.942 2.399l-.373.962c-.688 1.776-1.381 3.551-2.15 5.292-.453.953-1.084 1.814-1.791 2.59-.197.227-.453.404-.777.323-.51-.124-.59-.456-.416-.918.187-.546.42-1.08.567-1.636.286-1.186.382-2.408.2-3.628-.094-.72-.458-.813-.943-1.199a.586.586 0 01-.207-.52c.034-.337.158-.684.264-1.01l.015-.046c.353-1.092 1.013-2.015 1.707-2.912l.08-.103.08-.103.162-.206c.12-.154.241-.308.36-.463.222-.296.529-.5.84-.688.48-.32.792-.816 1.258-1.146.566-.437 1.708-.666 2.13.068zM11.21 18.728c.007.54.965.728.996.052v-.013c.037-.614-.95-.599-.996-.04zm-5.78-.884h-.002c.8.623 1.737 1.182 2.757 1.33 0-.02-.09-.059-.123-.076-.876-.411-1.752-.862-2.632-1.254zM.76 14.145l.009.02c.88 1.917 2.523 3.067 4.354 3.903l.055.026.001-.001-.253-.159-.152-.095-.1-.064-.096-.06c-1.466-.93-2.883-1.934-3.767-3.51l-.049-.088c-.048-.083-.047-.07-.002.028zm14.154-1.55c.293.401.325.933.331 1.411v.013a7.8 7.8 0 01-.267 1.831c-.028.081-.05.171-.074.261l-.011.042-.012.04c-.052.18-.122.351-.274.444-.317.166-.444-.222-.414-.482.028-1 .078-2.002.128-3 .016-.199.013-.403.06-.6.02-.077.055-.143.106-.173.163-.077.33.093.427.212zm1.373-9.036c.609.393.956 1.003 1.052 1.716l.005.034a.666.666 0 01-.184.569c-2.37 2.286-3.416 5.563-3.605 8.805l-.026.204c-.045.34-.094.68-.165 1.014-.09.377-.438.46-.66.124-.112-.17-.122-.388-.138-.587a98.335 98.335 0 01-.098-1.872c-.044-.646.108-.898.588-1.298.259-.263.3-.595.232-.955l-.022-.102c-.077-.352-.167-.715-.4-.996-.362-.432-1.06-.554-1.495-.158-.556.515-.644 1.344-.361 2.021l.01.025c.232.546.445 1.108.533 1.695l.009.061c.064.427.05.867-.01 1.293l-.013.096c-.026.193-.042.423-.163.554-.089.1-.257.129-.389.082-.173-.055-.201-.263-.203-.427-.002-.637-.154-1.246-.32-1.852l-.084-.304a17.057 17.057 0 01-.174-.669l-.22-.949c-.2-.87-.396-1.742-.565-2.62-.504-1.985.138-3.798 1.852-4.934.37-.228.792-.434 1.236-.434.573-.004 1.156.34 1.4.88.082.188.093.394.086.597V5.2c-.031.816-.071 1.633-.11 2.45l-.02.412-.013.274c-.023.458-.042.915-.036 1.374.003.113-.005.24.016.347.01.047.023.07.037.06l.003-.001-.002-.002c.028-.024.05-.149.054-.208.019-.184.038-.369.054-.553.102-1.29.162-2.582.28-3.87.075-.899.953-2.621 2.03-1.925zM1.84 3.237c-.33.095-.365.509-.32.804l.02.167c.045.39.099.78.187 1.16l.054.224c.05.203.093.407.078.617-.03.253-.088.499-.007.746.177.7.449 1.363.78 1.999l.014.02c.107.15.073-.046.033-.135l-.195-.482c-.065-.16-.13-.321-.19-.483l-.082-.217c-.165-.446-.307-.895-.203-1.38.082-.268.08-.537-.037-.796-.228-.605-.363-1.25-.23-1.89.23-.935 1.874.88 2.082 1.23.205.29.379.614.512.948.257.655.505 1.304.743 1.964.849 2.276 1.312 4.665 1.713 7.065l.001.001a1.37 1.37 0 00-.011-.274l-.002-.012c-.07-.573-.135-1.15-.209-1.722-.245-2.102-.837-4.132-1.562-6.113l-.037-.103a6.717 6.717 0 00-1.063-1.937l-.023-.027C3.506 4.15 2.44 3.075 1.84 3.237zm5.688 10.665c.119.666.373.617.964.656h.013c.317.03.503-.115.559-.422l.003-.019c.146-.84-.385-1.915-1.262-2.068-.781-.079-.347 1.417-.277 1.853zm.67-1.185c.214.21.4.555.353.899l-.003.011c-.066.216-.397.167-.52.054a.392.392 0 01-.088-.172c-.07-.245-.134-.507-.127-.764.023-.264.264-.158.385-.028zm4.026-2.251c.4.147.491.734.273 1.078-.328.499-1.009.373-.966-.299v-.015c.006-.369.274-.886.693-.764zm7.163-5.23v.01c-.014.173.01.355.028.529.148 1.259.17 2.518-.015 3.775-.04.28-.093.555-.15.832-.024.175-.108.41-.094.571l.002.002c.01.009.036-.032.063-.101.054-.14.092-.3.126-.448.364-1.723.499-3.504.304-5.255-.075-.246-.25-.12-.264.085zm-.962.684c.271.565.321 1.175.35 1.784l.011.278c.008.172.016.342.03.511h.001c.14-.862.114-1.766-.35-2.544l-.02-.035c-.053-.084-.064-.09-.022.006zm2.225-.994c-.021.01-.02.095-.024.133-.027.705-.073 1.37-.086 2.033h.001l.054-.243c.124-.57.231-1.16.103-1.79l-.009-.036c-.01-.04-.023-.09-.039-.097zm-12.524-2.2c.281.257.521.567.68.917.282.646-.196 1.064-.811 1.063h-.032c-.55.015-1.096-.403-1.18-.955l-.002-.02c-.11-.691.705-1.576 1.345-1.005zm5.76-1.494l.007.012c.094.15.17.315.247.475l.017.036c.064.136.131.253.098.395l-.002.01v.001l-.017.064c-.037.139-.087.302-.187.404-.227.264-.684.22-.867-.073l-.009-.015c-.239-.394-.148-1.039.19-1.344.147-.133.41-.141.523.035zM20.337.5c.96.022.681 1.21-.15 1.16a.568.568 0 01-.493-.65c.035-.33.279-.505.61-.51h.033z" />
      </svg>
    );
  }

  // OVHcloud
  if (brand === 'ovh') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="ovh"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M19.881 10.095l2.563-4.45C23.434 7.389 24 9.404 24 11.555c0 2.88-1.017 5.523-2.71 7.594h-6.62l2.04-3.541h-2.696l3.176-5.513h2.691zm-2.32-5.243L9.333 19.14l.003.009H2.709C1.014 17.077 0 14.435 0 11.555c0-2.152.57-4.17 1.561-5.918L5.855 13.1 10.6 4.852h6.961z" />
      </svg>
    );
  }

  // Cloudflare
  if (brand === 'cloudflare') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="cloudflare"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M16.493 17.4c.135-.52.08-.983-.161-1.338-.215-.328-.592-.519-1.05-.519l-8.663-.109a.148.148 0 01-.135-.082c-.027-.054-.027-.109-.027-.163.027-.082.108-.164.189-.164l8.744-.11c1.05-.054 2.153-.9 2.556-1.937l.511-1.31c.027-.055.027-.11.027-.164C17.92 8.91 15.66 7 12.942 7c-2.503 0-4.628 1.638-5.381 3.903a2.432 2.432 0 00-1.803-.491c-1.21.109-2.153 1.092-2.287 2.32-.027.328 0 .628.054.9C1.56 13.688 0 15.326 0 17.319c0 .19.027.355.027.545 0 .082.08.137.161.137h15.983c.08 0 .188-.055.215-.164l.107-.437"
          fill="#F38020"
        />
        <path
          d="M19.238 11.75h-.242c-.054 0-.108.054-.135.109l-.35 1.2c-.134.52-.08.983.162 1.338.215.328.592.518 1.05.518l1.855.11c.054 0 .108.027.135.082.027.054.027.109.027.163-.027.082-.108.164-.188.164l-1.91.11c-1.05.054-2.153.9-2.557 1.937l-.134.355c-.027.055.026.137.107.137h6.592c.081 0 .162-.055.162-.137.107-.41.188-.846.188-1.31-.027-2.62-2.153-4.777-4.762-4.777"
          fill="#FCAD32"
        />
      </svg>
    );
  }

  // Cerebras
  if (brand === 'cerebras') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="cerebras"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          clipRule="evenodd"
          d="M14.121 2.701a9.299 9.299 0 000 18.598V22.7c-5.91 0-10.7-4.791-10.7-10.701S8.21 1.299 14.12 1.299V2.7zm4.752 3.677A7.353 7.353 0 109.42 17.643l-.901 1.074a8.754 8.754 0 01-1.08-12.334 8.755 8.755 0 0112.335-1.08l-.901 1.075zm-2.255.844a5.407 5.407 0 00-5.048 9.563l-.656 1.24a6.81 6.81 0 016.358-12.043l-.654 1.24zM14.12 8.539a3.46 3.46 0 100 6.922v1.402a4.863 4.863 0 010-9.726v1.402z"
          fill="#F15A29"
          fillRule="evenodd"
        />
        <path d="M15.407 10.836a2.24 2.24 0 00-.51-.409 1.084 1.084 0 00-.544-.152c-.255 0-.483.047-.684.14a1.58 1.58 0 00-.84.912c-.074.203-.11.416-.11.631 0 .218.036.43.11.631a1.594 1.594 0 00.84.913c.2.093.43.14.684.14.216 0 .417-.046.602-.135.188-.09.35-.225.475-.392l.928 1.006c-.14.14-.3.261-.482.363a3.367 3.367 0 01-1.083.38c-.17.026-.317.04-.44.04a3.315 3.315 0 01-1.182-.21 2.825 2.825 0 01-.961-.597 2.816 2.816 0 01-.644-.929 2.987 2.987 0 01-.238-1.21c0-.444.08-.847.238-1.21.15-.35.368-.666.643-.929.278-.261.605-.464.962-.596a3.315 3.315 0 011.182-.21c.355 0 .712.068 1.072.204.361.138.685.36.944.649l-.962.97z" />
      </svg>
    );
  }

  // SambaNova
  if (brand === 'sambanova') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="sambanova"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M23 23h-1.223V8.028c0-3.118-2.568-5.806-5.744-5.806H8.027c-3.176 0-5.744 2.565-5.744 5.686 0 3.119 2.568 5.684 5.744 5.684h.794c1.346 0 2.445 1.1 2.445 2.444 0 1.346-1.1 2.446-2.445 2.446H1v-1.223h7.761c.671 0 1.223-.551 1.223-1.16 0-.67-.552-1.16-1.223-1.16h-.794C4.177 14.872 1 11.756 1 7.909 1 4.058 4.176 1 8.027 1h8.066C19.88 1 23 4.239 23 8.028V23z"
          fill="#EE7624"
        />
        <path
          d="M8.884 12.672c1.71.06 3.361 1.588 3.361 3.422 0 1.833-1.528 3.421-3.421 3.421H1v1.223h7.761c2.568 0 4.705-2.077 4.705-4.644 0-.672-.123-1.283-.43-1.894-.245-.551-.67-1.1-1.099-1.528-.489-.429-1.039-.734-1.65-.977-.525-.175-1.048-.193-1.594-.212-.218-.008-.441-.016-.669-.034-.428 0-1.406-.245-1.956-.61a3.369 3.369 0 01-1.223-1.406c-.183-.489-.305-.977-.305-1.528A3.417 3.417 0 017.96 4.482h8.066c1.895 0 3.422 1.65 3.422 3.483v15.032h1.223V8.027c0-2.568-2.077-4.768-4.645-4.768h-8c-2.568 0-4.705 2.077-4.705 4.646 0 .67.123 1.282.43 1.894a4.45 4.45 0 001.099 1.528c.429.428 1.039.734 1.588.976.306.123.611.183.976.246.857.06 1.406.123 1.466.123h.003z"
          fill="#EE7624"
        />
        <path
          d="M1 23h7.761v-.003c3.85 0 7.03-3.116 7.09-7.026 0-3.79-3.117-6.906-6.967-6.906H8.09c-.672 0-1.222-.552-1.222-1.16 0-.608.487-1.16 1.159-1.16h8.069c.608 0 1.159.611 1.159 1.283v14.97h1.223V8.024c0-1.345-1.1-2.505-2.445-2.505H7.967a2.451 2.451 0 00-2.445 2.445 2.45 2.45 0 002.445 2.445h.794c3.176 0 5.744 2.568 5.744 5.684s-2.568 5.684-5.744 5.684H1V23z"
          fill="#EE7624"
        />
      </svg>
    );
  }

  // ModelScope
  if (brand === 'modelscope') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="modelscope"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M0 7.967h2.667v2.667H0zM8 10.633h2.667V13.3H8z" fill="#36CED0" />
        <path
          d="M0 10.633h2.667V13.3H0zM2.667 13.3h2.666v2.667H8v2.666H2.667V13.3zM2.667 5.3H8v2.667H5.333v2.666H2.667V5.3zM10.667 13.3h2.667v2.667h-2.667z"
          fill="#624AFF"
        />
        <path d="M24 7.967h-2.667v2.667H24zM16 10.633h-2.667V13.3H16z" fill="#36CED0" />
        <path
          d="M24 10.633h-2.667V13.3H24zM21.333 13.3h-2.666v2.667H16v2.666h5.333V13.3zM21.333 5.3H16v2.667h2.667v2.666h2.666V5.3z"
          fill="#624AFF"
        />
      </svg>
    );
  }

  // Kilo Gateway
  if (brand === 'kilocode') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="kilocode"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M0 0v24h24V0H0zm22.222 22.222H1.778V1.778h20.444v20.444zm-7.555-4.964h2.222v1.778h-2.794L12.89 17.83v-2.794h1.778v2.222zm4 0h-1.778v-2.222h-2.222v-1.778h2.793l1.207 1.207v2.793zm-7.556-2.591H9.333v-1.778h1.778v1.778zm-5.778-1.778h1.778v4h4v1.778H6.54L5.333 17.46V12.89zm13.334-3.556v1.778h-5.778V9.333h1.987V7.111h-1.987V5.333h2.558l1.206 1.207v2.793h2.014zm-11.556-2h2.222l1.778 1.778v2H9.333v-2H7.111v2H5.333V5.333h1.778v2zm4 0H9.333v-2h1.778v2z" />
      </svg>
    );
  }

  // Microsoft
  if (brand === 'microsoft') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="microsoft"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M11.49 2H2v9.492h9.492V2h-.002z" fill="#F25022" />
        <path d="M22 2h-9.492v9.492H22V2z" fill="#7FBA00" />
        <path d="M11.49 12.508H2V22h9.492v-9.492h-.002z" fill="#00A4EF" />
        <path d="M22 12.508h-9.492V22H22v-9.492z" fill="#FFB900" />
      </svg>
    );
  }

  // Perplexity / Sonar
  if (brand === 'perplexity') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="perplexity"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M19.785 0v7.272H22.5V17.62h-2.935V24l-7.037-6.194v6.145h-1.091v-6.152L4.392 24v-6.465H1.5V7.188h2.884V0l7.053 6.494V.19h1.09v6.49L19.786 0zm-7.257 9.044v7.319l5.946 5.234V14.44l-5.946-5.397zm-1.099-.08l-5.946 5.398v7.235l5.946-5.234V8.965zm8.136 7.58h1.844V8.349H13.46l6.105 5.54v2.655zm-8.982-8.28H2.59v8.195h1.8v-2.576l6.192-5.62zM5.475 2.476v4.71h5.115l-5.115-4.71zm13.219 0l-5.115 4.71h5.115v-4.71z"
          fill="#22B8CD"
          fillRule="nonzero"
        />
      </svg>
    );
  }

  // Tencent Hunyuan
  if (brand === 'hunyuan') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="hunyuan"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" fill="#0055E9" r="12" />
        <path
          d="M12 0c.518 0 1.028.033 1.528.096A6.188 6.188 0 0112.12 12.28l-.12.001c-2.99 0-5.242 2.179-5.554 5.11-.223 2.086.353 4.412 2.242 6.146C3.672 22.1 0 17.479 0 12 0 5.373 5.373 0 12 0z"
          fill="#A8DFF5"
        />
        <path
          d="M5.286 5a2.438 2.438 0 01.682 3.38c-3.962 5.966-3.215 10.743 2.648 15.136C3.636 22.056 0 17.452 0 12c0-1.787.39-3.482 1.09-5.006.253-.435.525-.872.817-1.311A2.438 2.438 0 015.286 5z"
          fill="#0055E9"
        />
        <path
          d="M12.98.04c.272.021.543.053.81.093.583.106 1.117.254 1.538.44 6.638 2.927 8.07 10.052 1.748 15.642a4.125 4.125 0 01-5.822-.358c-1.51-1.706-1.3-4.184.357-5.822.858-.848 3.108-1.223 4.045-2.441 1.257-1.634 2.122-6.009-2.523-7.506L12.98.039z"
          fill="#00BCFF"
        />
        <path
          d="M13.528.096A6.187 6.187 0 0112 12.281a5.75 5.75 0 00-1.71.255c.147-.905.595-1.784 1.321-2.501.858-.848 3.108-1.223 4.045-2.441 1.27-1.651 2.14-6.104-2.676-7.554.184.014.367.033.548.056z"
          fill="#ECECEE"
        />
      </svg>
    );
  }

  // Baidu / ERNIE
  if (brand === 'baidu') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="baidu"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M8.859 11.735c1.017-1.71 4.059-3.083 6.202.286 1.579 2.284 4.284 4.397 4.284 4.397s2.027 1.601.73 4.684c-1.24 2.956-5.64 1.607-6.005 1.49l-.024-.009s-1.746-.568-3.776-.112c-2.026.458-3.773.286-3.773.286l-.045-.001c-.328-.01-2.38-.187-3.001-2.968-.675-3.028 2.365-4.687 2.592-4.968.226-.288 1.802-1.37 2.816-3.085zm.986 1.738v2.032h-1.64s-1.64.138-2.213 2.014c-.2 1.252.177 1.99.242 2.148.067.157.596 1.073 1.927 1.342h3.078v-7.514l-1.394-.022zm3.588 2.191l-1.44.024v3.956s.064.985 1.44 1.344h3.541v-5.3h-1.528v3.979h-1.46s-.466-.068-.553-.447v-3.556zM9.82 16.715v3.06H8.58s-.863-.045-1.126-1.049c-.136-.445.02-.959.088-1.16.063-.203.353-.671.951-.85H9.82zm9.525-9.036c2.086 0 2.646 2.06 2.646 2.742 0 .688.284 3.597-2.309 3.655-2.595.057-2.704-1.77-2.704-3.08 0-1.374.277-3.317 2.367-3.317zM4.24 6.08c1.523-.135 2.645 1.55 2.762 2.513.07.625.393 3.486-1.975 4-2.364.515-3.244-2.249-2.984-3.544 0 0 .28-2.797 2.197-2.969zm8.847-1.483c.14-1.31 1.69-3.316 2.931-3.028 1.236.285 2.367 1.944 2.137 3.37-.224 1.428-1.345 3.313-3.095 3.082-1.748-.226-2.143-1.823-1.973-3.424zM9.425 1c1.307 0 2.364 1.519 2.364 3.398 0 1.879-1.057 3.4-2.364 3.4s-2.367-1.521-2.367-3.4C7.058 2.518 8.118 1 9.425 1z"
          fill="#2932E1"
          fillRule="nonzero"
        />
      </svg>
    );
  }

  // Doubao
  if (brand === 'doubao') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="doubao"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M5.31 15.756c.172-3.75 1.883-5.999 2.549-6.739-3.26 2.058-5.425 5.658-6.358 8.308v1.12C1.501 21.513 4.226 24 7.59 24a6.59 6.59 0 002.2-.375c.353-.12.7-.248 1.039-.378.913-.899 1.65-1.91 2.243-2.992-4.877 2.431-7.974.072-7.763-4.5l.002.001z"
          fill="#1E37FC"
        />
        <path
          d="M22.57 10.283c-1.212-.901-4.109-2.404-7.397-2.8.295 3.792.093 8.766-2.1 12.773a12.782 12.782 0 01-2.244 2.992c3.764-1.448 6.746-3.457 8.596-5.219 2.82-2.683 3.353-5.178 3.361-6.66a2.737 2.737 0 00-.216-1.084v-.002z"
          fill="#37E1BE"
        />
        <path
          d="M14.303 1.867C12.955.7 11.248 0 9.39 0 7.532 0 5.883.677 4.545 1.807 2.791 3.29 1.627 5.557 1.5 8.125v9.201c.932-2.65 3.097-6.25 6.357-8.307.5-.318 1.025-.595 1.569-.829 1.883-.801 3.878-.932 5.746-.706-.222-2.83-.718-5.002-.87-5.617h.001z"
          fill="#A569FF"
        />
        <path
          d="M17.305 4.961a199.47 199.47 0 01-1.08-1.094c-.202-.213-.398-.419-.586-.622l-1.333-1.378c.151.615.648 2.786.869 5.617 3.288.395 6.185 1.898 7.396 2.8-1.306-1.275-3.475-3.487-5.266-5.323z"
          fill="#1E37FC"
        />
      </svg>
    );
  }

  // StepFun
  if (brand === 'stepfun') {
    const sfId = `lorph-stepfun-g0-${uid}`;
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="stepfun"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M22.012 0h1.032v.927H24v.968h-.956V3.78h-1.032V1.896h-1.878v-.97h1.878V0zM2.6 12.371V1.87h.969v10.502h-.97zm10.423.66h10.95v.918h-6.208v9.579h-4.742V13.03zM5.629 3.333v12.356H0v4.51h10.386V8L20.859 8l-.003-4.668-15.227.001z"
          fill={`url(#${sfId})`}
          fillRule="evenodd"
        />
        <defs>
          <linearGradient gradientUnits="userSpaceOnUse" id={sfId} x1="1.646" x2="18.342" y1="1.916" y2="22.091">
            <stop stopColor="#01A9FF" />
            <stop offset="1" stopColor="#0160FF" />
          </linearGradient>
        </defs>
      </svg>
    );
  }

  // 01.AI / Yi
  if (brand === 'yi') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="yi"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M18.62 13.927c.611 0 1.107.505 1.107 1.128v5.817c0 .623-.496 1.128-1.108 1.128a1.118 1.118 0 01-1.108-1.128v-5.817c0-.623.496-1.128 1.108-1.128zM16.59 3.052a1.094 1.094 0 011.562-.129c.466.404.522 1.116.126 1.59l-5.938 7.111v9.147c0 .624-.496 1.129-1.108 1.129a1.118 1.118 0 01-1.108-1.129v-9.477l.003-.088.01-.087c.015-.232.102-.462.261-.654l6.192-7.413zM2.906 2.256a1.094 1.094 0 011.559.157l4.387 5.45a1.142 1.142 0 01-.155 1.587 1.094 1.094 0 01-1.559-.157l-4.387-5.45a1.144 1.144 0 01.06-1.498l.095-.09z" />
        <ellipse cx="20.146" cy="10.692" fill="#00FF25" rx="1.354" ry="1.379" />
      </svg>
    );
  }

  // AMD Radeon Cloud
  if (brand === 'radeon') {
    const radClipId = `lorph-radeon-clip-${uid}`;
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="radeon"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <g clipPath={`url(#${radClipId})`}>
          <path
            clipRule="evenodd"
            d="m.197 0 6.538 6.539h10.719v10.717L24 23.795V0zm6.53 7.85L0 14.57V24h9.419l6.726-6.736H6.727z"
          />
        </g>
        <defs>
          <clipPath id={radClipId}>
            <path d="M0 0h24v24H0z" />
          </clipPath>
        </defs>
      </svg>
    );
  }

  // Liquid AI
  if (brand === 'liquid') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="currentColor"
        fillRule="evenodd"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="liquid"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M12.028 8.546l-.008.005 3.03 5.25a3.94 3.94 0 01.643 2.162c0 .754-.212 1.46-.58 2.062l6.173-1.991L11.63 0 9.304 3.872l2.724 4.674zM6.837 24l4.85-4.053h-.013c-2.219 0-4.017-1.784-4.017-3.984 0-.794.235-1.534.64-2.156l2.865-4.976-2.381-4.087L2 16.034 6.83 24h.007zM13.737 19.382h-.001L8.222 24h8.182l4.148-6.769-6.815 2.151z" />
      </svg>
    );
  }

  // Xiaomi / MiMo
  if (brand === 'xiaomi') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="xiaomi"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M12 0C8.016 0 4.756.255 2.493 2.516.23 4.776 0 8.033 0 12.012c0 3.98.23 7.235 2.494 9.497C4.757 23.77 8.017 24 12 24c3.983 0 7.243-.23 9.506-2.491C23.77 19.247 24 15.99 24 12.012c0-3.984-.233-7.243-2.502-9.504C19.234.252 15.978 0 12 0zM4.906 7.405h5.624c1.47 0 3.007.068 3.764.827.746.746.827 2.233.83 3.676v4.54a.15.15 0 0 1-.152.147h-1.947a.15.15 0 0 1-.152-.148V11.83c-.002-.806-.048-1.634-.464-2.051-.358-.36-1.026-.441-1.72-.458H7.158a.15.15 0 0 0-.151.147v6.98a.15.15 0 0 1-.152.148H4.906a.15.15 0 0 1-.15-.148V7.554a.15.15 0 0 1 .15-.149zm12.131 0h1.949a.15.15 0 0 1 .15.15v8.892a.15.15 0 0 1-.15.148h-1.949a.15.15 0 0 1-.151-.148V7.554a.15.15 0 0 1 .151-.149zM8.92 10.948h2.046c.083 0 .15.066.15.147v5.352a.15.15 0 0 1-.15.148H8.92a.15.15 0 0 1-.152-.148v-5.352a.15.15 0 0 1 .152-.147Z"
          fill="#FF6900"
        />
      </svg>
    );
  }

  // Generic AI Model fallback (clean minimal chip/model vector, never faking a company brand)
  if (brand === 'model_generic') {
    return (
      <svg
        width={renderSize}
        height={renderSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        preserveAspectRatio="xMidYMid meet"
        data-brand-icon="model_generic"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect x="6" y="6" width="12" height="12" rx="2.5" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
        <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
      </svg>
    );
  }

  // Custom Provider Gateway (strictly reserved for user-defined custom gateways)
  return (
    <svg
      width={renderSize}
      height={renderSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      preserveAspectRatio="xMidYMid meet"
      data-brand-icon="custom"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <path d="M10.5 7.25h4.25a2 2 0 0 1 2 2v4.25" />
      <path d="M7.25 10.5v4.25a2 2 0 0 0 2 2h4.25" />
    </svg>
  );
};
