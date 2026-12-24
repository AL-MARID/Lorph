// Auto-synchronized verified Free LLM Catalog (generated from attached freellmapi models registry)
export interface CatalogProviderEntry {
  id: string;
  name: string;
  tierLabel: string;
  category: "keyless" | "key_optional" | "key_required";
  signupUrl: string;
  keyHint?: string;
  baseUrl: string;
  format: "openai" | "ollama" | "gemini" | "aihorde";
  customHeaders?: Record<string, string>;
  keyEnvVar: string;
  key: string;
  isEnabled: boolean;
  status: "healthy" | "degraded" | "fail" | "not_configured";
  latencyMs: number;
  models: Array<{ id: string; name: string; providerId: string; providerName: string; isKeyless?: boolean; description?: string }>;
}

export const FREELMM_CATALOG_PROVIDERS: CatalogProviderEntry[] = [
  {
    "id": "pollinations",
    "name": "Pollinations",
    "tierLabel": "Keyless · No API Key",
    "category": "keyless",
    "signupUrl": "https://enter.pollinations.ai",
    "baseUrl": "https://text.pollinations.ai/openai",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": true,
    "status": "healthy",
    "latencyMs": 700,
    "models": [
      {
        "id": "pollinations/openai",
        "name": "openai",
        "providerId": "pollinations",
        "providerName": "Pollinations",
        "isKeyless": true,
        "description": "openai (Pollinations)"
      },
      {
        "id": "pollinations/gpt-oss",
        "name": "gpt-oss",
        "providerId": "pollinations",
        "providerName": "Pollinations",
        "isKeyless": true,
        "description": "gpt-oss (Pollinations)"
      },
      {
        "id": "pollinations/openai-fast",
        "name": "openai-fast",
        "providerId": "pollinations",
        "providerName": "Pollinations",
        "isKeyless": true,
        "description": "openai-fast alias -> openai (Pollinations)"
      }
    ]
  },
  {
    "id": "ovh",
    "name": "OVHcloud AI Endpoints",
    "tierLabel": "Keyless · No API Key",
    "category": "keyless",
    "signupUrl": "https://endpoints.ai.cloud.ovh.net/",
    "baseUrl": "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": true,
    "status": "healthy",
    "latencyMs": 700,
    "models": [
      {
        "id": "ovh/Meta-Llama-3_3-70B-Instruct",
        "name": "Meta-Llama-3_3-70B-Instruct",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Llama 3.3 70B (OVH)"
      },
      {
        "id": "ovh/Mistral-Small-3.2-24B-Instruct-2506",
        "name": "Mistral-Small-3.2-24B-Instruct-2506",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Mistral Small 3.2 24B (OVH)"
      },
      {
        "id": "ovh/Qwen2.5-VL-72B-Instruct",
        "name": "Qwen2.5-VL-72B-Instruct",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen2.5 VL 72B (OVH)"
      },
      {
        "id": "ovh/Qwen3.5-397B-A17B",
        "name": "Qwen3.5-397B-A17B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3.5 397B (OVH)"
      },
      {
        "id": "ovh/Qwen3.5-9B",
        "name": "Qwen3.5-9B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3.5 9B (OVH)"
      },
      {
        "id": "ovh/Qwen3.6-27B",
        "name": "Qwen3.6-27B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3.6 27B (OVH)"
      },
      {
        "id": "ovh/Qwen3.8-27B",
        "name": "Qwen3.8-27B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3.8 27B (OVH)"
      },
      {
        "id": "ovh/Qwen3Guard-Gen-0.6B",
        "name": "Qwen3Guard-Gen-0.6B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3Guard Gen 0.6B (OVH safety)"
      },
      {
        "id": "ovh/Qwen3Guard-Gen-8B",
        "name": "Qwen3Guard-Gen-8B",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "Qwen3Guard Gen 8B (OVH safety)"
      },
      {
        "id": "ovh/gpt-oss-120b",
        "name": "gpt-oss-120b",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "GPT-OSS 120B (OVH)"
      },
      {
        "id": "ovh/gpt-oss-20b",
        "name": "gpt-oss-20b",
        "providerId": "ovh",
        "providerName": "OVHcloud AI Endpoints",
        "isKeyless": true,
        "description": "GPT-OSS 20B (OVH)"
      }
    ]
  },
  {
    "id": "kilo",
    "name": "Kilo Gateway",
    "tierLabel": "Keyless · 200 req/hr Free",
    "category": "keyless",
    "signupUrl": "https://app.kilo.ai/",
    "baseUrl": "https://api.kilo.ai/api/gateway",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": true,
    "status": "healthy",
    "latencyMs": 700,
    "models": [
      {
        "id": "kilo/cohere/north-mini-code:free",
        "name": "cohere/north-mini-code:free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "North Mini Code (Kilo)"
      },
      {
        "id": "kilo/dots-studio/dots-3-note-preview:free",
        "name": "dots-studio/dots-3-note-preview:free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Dots3 Note Preview (Kilo)"
      },
      {
        "id": "kilo/kilo-auto/free",
        "name": "kilo-auto/free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Kilo Auto Free"
      },
      {
        "id": "kilo/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        "name": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Nemotron 3 Nano Omni Reasoning (Kilo)"
      },
      {
        "id": "kilo/nvidia/nemotron-3-ultra-550b-a55b:free",
        "name": "nvidia/nemotron-3-ultra-550b-a55b:free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Nemotron 3 Ultra 550B (Kilo)"
      },
      {
        "id": "kilo/nvidia/nemotron-3.5-lightning:free",
        "name": "nvidia/nemotron-3.5-lightning:free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Nemotron 3.5 Lightning (Kilo)"
      },
      {
        "id": "kilo/openrouter/free",
        "name": "openrouter/free",
        "providerId": "kilo",
        "providerName": "Kilo Gateway",
        "isKeyless": true,
        "description": "Free Router (Kilo)"
      }
    ]
  },
  {
    "id": "aihorde",
    "name": "AI Horde",
    "tierLabel": "Keyless · Volunteer Cluster (Slow)",
    "category": "keyless",
    "signupUrl": "https://aihorde.net/register",
    "keyHint": "Optional aihorde.net key for higher priority (defaults to 0000000000)",
    "baseUrl": "https://oai.aihorde.net/v1",
    "format": "aihorde",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": true,
    "status": "healthy",
    "latencyMs": 700,
    "models": [
      {
        "id": "aihorde/aphrodite/SicariusSicariiStuff/Impish_Bloodmoon_12B",
        "name": "aphrodite/SicariusSicariiStuff/Impish_Bloodmoon_12B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Impish Bloodmoon 12B (AI Horde)"
      },
      {
        "id": "aihorde/aphrodite/SicariusSicariiStuff/Impish_LLAMA_4B",
        "name": "aphrodite/SicariusSicariiStuff/Impish_LLAMA_4B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Impish LLAMA 4B (AI Horde)"
      },
      {
        "id": "aihorde/aphrodite/TheDrummer/Behemoth-X-123B-v2.1",
        "name": "aphrodite/TheDrummer/Behemoth-X-123B-v2.1",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Behemoth-X-123B-v2 1 (AI Horde)"
      },
      {
        "id": "aihorde/aphrodite/TheDrummer/Cydonia-24B-v4.3",
        "name": "aphrodite/TheDrummer/Cydonia-24B-v4.3",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Cydonia 24B v4.3 (AI Horde)"
      },
      {
        "id": "aihorde/aphrodite/TheDrummer/Skyfall-31B-v4.2",
        "name": "aphrodite/TheDrummer/Skyfall-31B-v4.2",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Skyfall 31B v4.2 (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Angelic_Eclipse-12B",
        "name": "koboldcpp/Angelic_Eclipse-12B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Angelic Eclipse 12B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Cydonia-24B-v4.3",
        "name": "koboldcpp/Cydonia-24B-v4.3",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Cydonia 24B v4.3 (AI Horde koboldcpp)"
      },
      {
        "id": "aihorde/koboldcpp/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive",
        "name": "koboldcpp/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Gemma 4 E4B Uncensored Aggressive (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M",
        "name": "koboldcpp/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4 K M (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Gemma-4-E4B-it-Ultra-Uncensored-Heretic",
        "name": "koboldcpp/Gemma-4-E4B-it-Ultra-Uncensored-Heretic",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Gemma 4 E4B Ultra Uncensored (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/L3-8B-Stheno-v3.2",
        "name": "koboldcpp/L3-8B-Stheno-v3.2",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama 3 Stheno 8B v3.2 (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/L3-8B-Stheno-v3.2-Q5_K_M",
        "name": "koboldcpp/L3-8B-Stheno-v3.2-Q5_K_M",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "L3-8B-Stheno-v3 2-Q5 K M (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/L3-Super-Nova-RP-8B",
        "name": "koboldcpp/L3-Super-Nova-RP-8B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama 3 Super Nova RP 8B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Llama-3.2-1B-Instruct",
        "name": "koboldcpp/Llama-3.2-1B-Instruct",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama-3 2-1B-Instruct (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Llama-3.2-3B",
        "name": "koboldcpp/Llama-3.2-3B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama 3.2 3B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Llama-3.2-3B-Instruct-Q4_K_M",
        "name": "koboldcpp/Llama-3.2-3B-Instruct-Q4_K_M",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama-3 2-3B-Instruct-Q4 K M (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/MN-Violet-Lotus-12B.Q8_0",
        "name": "koboldcpp/MN-Violet-Lotus-12B.Q8_0",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "MN-Violet-Lotus-12B Q8 0 (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Qwen/Qwen3.5-0.8B",
        "name": "koboldcpp/Qwen/Qwen3.5-0.8B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Qwen3.5 0.8B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Qwen3-4B-Nymphaea-RP.i1-Q4_K_S",
        "name": "koboldcpp/Qwen3-4B-Nymphaea-RP.i1-Q4_K_S",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Qwen3-4B-Nymphaea-RP i1-Q4 K S (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Qwen_Qwen3-0.6B-IQ4_XS",
        "name": "koboldcpp/Qwen_Qwen3-0.6B-IQ4_XS",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Qwen3 0.6B IQ4 (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/ReadyArt/Forgotten-Safeword-22B",
        "name": "koboldcpp/ReadyArt/Forgotten-Safeword-22B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Forgotten-Safeword-22B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/Rocinante-X-12B",
        "name": "koboldcpp/Rocinante-X-12B",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Rocinante-X-12B (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/TheDrummer_Behemoth-128B-v3-Q4_K_M",
        "name": "koboldcpp/TheDrummer_Behemoth-128B-v3-Q4_K_M",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "TheDrummer Behemoth-128B-v3-Q4 K M (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/[ctx:65536] Magidonia-24B-heretic-",
        "name": "koboldcpp/[ctx:65536] Magidonia-24B-heretic-",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "[ctx:65536] Magidonia-24B-heretic- (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/digo-prayudha/unsloth-llama-3.2-1b-gguf",
        "name": "koboldcpp/digo-prayudha/unsloth-llama-3.2-1b-gguf",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama 3.2 1B Unsloth (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/gemma-4-31B-it-heretic",
        "name": "koboldcpp/gemma-4-31B-it-heretic",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Gemma 4 31B Heretic (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/lunahr/thea-rp-3b-25r",
        "name": "koboldcpp/lunahr/thea-rp-3b-25r",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "thea-rp-3b-25r (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/mini-magnum-12b-v1.1",
        "name": "koboldcpp/mini-magnum-12b-v1.1",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Mini Magnum 12B v1.1 (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/mradermacher/Cerebras-GPT-111M-instruction-GGUF",
        "name": "koboldcpp/mradermacher/Cerebras-GPT-111M-instruction-GGUF",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Cerebras GPT 111M Instruct (AI Horde)"
      },
      {
        "id": "aihorde/koboldcpp/mradermacher/pythia-70m-deduped.f16.gguf",
        "name": "koboldcpp/mradermacher/pythia-70m-deduped.f16.gguf",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Pythia 70M Deduped (AI Horde)"
      },
      {
        "id": "aihorde/meta-llama/Llama-3.2-3B-Instruct",
        "name": "meta-llama/Llama-3.2-3B-Instruct",
        "providerId": "aihorde",
        "providerName": "AI Horde",
        "isKeyless": true,
        "description": "Llama-3 2-3B-Instruct (AI Horde)"
      }
    ]
  },
  {
    "id": "llm7",
    "name": "LLM7",
    "tierLabel": "Key Optional · Works Keyless",
    "category": "key_optional",
    "signupUrl": "https://token.llm7.io/",
    "keyHint": "Optional token from token.llm7.io for higher limits",
    "baseUrl": "https://api.llm7.io/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": true,
    "status": "healthy",
    "latencyMs": 700,
    "models": [
      {
        "id": "llm7/codestral-latest",
        "name": "codestral-latest",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "Codestral (LLM7)"
      },
      {
        "id": "llm7/default",
        "name": "default",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "Default (LLM7)"
      },
      {
        "id": "llm7/gpt-oss:20b",
        "name": "gpt-oss:20b",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "gpt-oss:20b (LLM7)"
      },
      {
        "id": "llm7/mistral-Nemo-Instruct-2407",
        "name": "mistral-Nemo-Instruct-2407",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "Mistral Nemo Instruct 2407 (LLM7)"
      },
      {
        "id": "llm7/fast",
        "name": "fast",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "fast"
      },
      {
        "id": "llm7/llama-4-maverick",
        "name": "llama-4-maverick",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "llama-4-maverick"
      },
      {
        "id": "llm7/deepseek-v4.1-flash",
        "name": "deepseek-v4.1-flash",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "deepseek-v4.1-flash"
      },
      {
        "id": "llm7/gemini-3-flash",
        "name": "gemini-3-flash",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "gemini-3-flash"
      },
      {
        "id": "llm7/gemma4:31b",
        "name": "gemma4:31b",
        "providerId": "llm7",
        "providerName": "LLM7",
        "isKeyless": true,
        "description": "gemma4:31b"
      }
    ]
  },
  {
    "id": "gemini",
    "name": "Google Gemini",
    "tierLabel": "Free AI Studio Tier",
    "category": "key_required",
    "signupUrl": "https://aistudio.google.com/apikey",
    "keyHint": "AIza...",
    "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "gemini/gemini-2.5-flash",
        "name": "gemini-2.5-flash",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 2.5 Flash"
      },
      {
        "id": "gemini/gemini-2.5-flash-lite",
        "name": "gemini-2.5-flash-lite",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 2.5 Flash-Lite"
      },
      {
        "id": "gemini/gemini-3-flash-preview",
        "name": "gemini-3-flash-preview",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3 Flash Preview"
      },
      {
        "id": "gemini/gemini-3.1-flash-lite",
        "name": "gemini-3.1-flash-lite",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.1 Flash-Lite"
      },
      {
        "id": "gemini/gemini-3.1-flash-lite-preview",
        "name": "gemini-3.1-flash-lite-preview",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.1 Flash Lite Preview (Google AI Studio)"
      },
      {
        "id": "gemini/gemini-3.5-flash",
        "name": "gemini-3.5-flash",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.5 Flash"
      },
      {
        "id": "gemini/gemini-3.5-flash-lite",
        "name": "gemini-3.5-flash-lite",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.5 Flash Lite"
      },
      {
        "id": "gemini/gemini-3.6-flash",
        "name": "gemini-3.6-flash",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.6 Flash"
      },
      {
        "id": "gemini/gemini-3.7-flash",
        "name": "gemini-3.7-flash",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.7 Flash"
      },
      {
        "id": "gemini/gemini-3.8-flash",
        "name": "gemini-3.8-flash",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini 3.8 Flash"
      },
      {
        "id": "gemini/gemini-flash-latest",
        "name": "gemini-flash-latest",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini Flash (latest alias) (Google AI Studio)"
      },
      {
        "id": "gemini/gemini-flash-lite-latest",
        "name": "gemini-flash-lite-latest",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini Flash Lite (latest alias) (Google AI Studio)"
      },
      {
        "id": "gemini/gemini-robotics-er-2-preview",
        "name": "gemini-robotics-er-2-preview",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemini Robotics-ER 2 Preview"
      },
      {
        "id": "gemini/gemma-4-26b-a4b-it",
        "name": "gemma-4-26b-a4b-it",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemma 4 26B IT"
      },
      {
        "id": "gemini/gemma-4-31b-it",
        "name": "gemma-4-31b-it",
        "providerId": "gemini",
        "providerName": "Google Gemini",
        "isKeyless": false,
        "description": "Gemma 4 31B IT"
      }
    ]
  },
  {
    "id": "groq",
    "name": "Groq",
    "tierLabel": "Free Tier · No Card",
    "category": "key_required",
    "signupUrl": "https://console.groq.com/keys",
    "keyHint": "gsk_...",
    "baseUrl": "https://api.groq.com/openai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "groq/allam-2-7b",
        "name": "allam-2-7b",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "ALLaM 2 7B (Groq)"
      },
      {
        "id": "groq/meta-llama/llama-prompt-guard-2-22m",
        "name": "meta-llama/llama-prompt-guard-2-22m",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "Llama Prompt Guard 2 22M (Groq)"
      },
      {
        "id": "groq/meta-llama/llama-prompt-guard-2-86m",
        "name": "meta-llama/llama-prompt-guard-2-86m",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "Llama Prompt Guard 2 86M (Groq)"
      },
      {
        "id": "groq/openai/gpt-oss-120b",
        "name": "openai/gpt-oss-120b",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "GPT-OSS 120B (Groq)"
      },
      {
        "id": "groq/openai/gpt-oss-20b",
        "name": "openai/gpt-oss-20b",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "GPT-OSS 20B (Groq)"
      },
      {
        "id": "groq/openai/gpt-oss-safeguard-20b",
        "name": "openai/gpt-oss-safeguard-20b",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "GPT-OSS Safeguard 20B (Groq)"
      },
      {
        "id": "groq/qwen/qwen3.8-27b",
        "name": "qwen/qwen3.8-27b",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "Qwen3.8 27B (Groq)"
      },
      {
        "id": "groq/llama-3.3-70b-versatile",
        "name": "llama-3.3-70b-versatile",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "llama-3.3-70b-versatile"
      },
      {
        "id": "groq/llama-3.1-8b-instant",
        "name": "llama-3.1-8b-instant",
        "providerId": "groq",
        "providerName": "Groq",
        "isKeyless": false,
        "description": "llama-3.1-8b-instant"
      }
    ]
  },
  {
    "id": "openrouter",
    "name": "OpenRouter",
    "tierLabel": "Free :free Models",
    "category": "key_required",
    "signupUrl": "https://openrouter.ai/keys",
    "keyHint": "sk-or-...",
    "baseUrl": "https://openrouter.ai/api/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "openrouter/cohere/north-mini-code:free",
        "name": "cohere/north-mini-code:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "North Mini Code (free)"
      },
      {
        "id": "openrouter/dots-studio/dots-3-note-preview:free",
        "name": "dots-studio/dots-3-note-preview:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "Dots3 Note Preview (free)"
      },
      {
        "id": "openrouter/google/gemma-4-26b-a4b-it:free",
        "name": "google/gemma-4-26b-a4b-it:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "Gemma 4 26B-A4B (free)"
      },
      {
        "id": "openrouter/google/gemma-4-31b-it:free",
        "name": "google/gemma-4-31b-it:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "Gemma 4 31B (free)"
      },
      {
        "id": "openrouter/liquid/lfm-2.5-2.6b:free",
        "name": "liquid/lfm-2.5-2.6b:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "LFM2.5 2.6B (free)"
      },
      {
        "id": "openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        "name": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "Nemotron 3 Nano 30B Reasoning (free)"
      },
      {
        "id": "openrouter/nvidia/nemotron-3.5-lightning:free",
        "name": "nvidia/nemotron-3.5-lightning:free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning (free)"
      },
      {
        "id": "openrouter/openrouter/free",
        "name": "openrouter/free",
        "providerId": "openrouter",
        "providerName": "OpenRouter",
        "isKeyless": false,
        "description": "openrouter/free"
      }
    ]
  },
  {
    "id": "mistral",
    "name": "Mistral AI",
    "tierLabel": "Free Experiment Tier",
    "category": "key_required",
    "signupUrl": "https://console.mistral.ai/api-keys/",
    "keyHint": "Mistral API key",
    "baseUrl": "https://api.mistral.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "mistral/codestral-2508",
        "name": "codestral-2508",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Codestral 2508"
      },
      {
        "id": "mistral/codestral-latest",
        "name": "codestral-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Codestral"
      },
      {
        "id": "mistral/ministral-14b-2512",
        "name": "ministral-14b-2512",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 14B (2512)"
      },
      {
        "id": "mistral/ministral-14b-latest",
        "name": "ministral-14b-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 14B"
      },
      {
        "id": "mistral/ministral-3b-2512",
        "name": "ministral-3b-2512",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 3B (2512)"
      },
      {
        "id": "mistral/ministral-3b-latest",
        "name": "ministral-3b-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 3B"
      },
      {
        "id": "mistral/ministral-8b-2512",
        "name": "ministral-8b-2512",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 8B (2512)"
      },
      {
        "id": "mistral/ministral-8b-latest",
        "name": "ministral-8b-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Ministral 3 8B"
      },
      {
        "id": "mistral/mistral-code-fim-latest",
        "name": "mistral-code-fim-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Mistral Code FIM"
      },
      {
        "id": "mistral/mistral-code-latest",
        "name": "mistral-code-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Mistral Code"
      },
      {
        "id": "mistral/voxtral-small-2507",
        "name": "voxtral-small-2507",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Voxtral Small 2507"
      },
      {
        "id": "mistral/voxtral-small-latest",
        "name": "voxtral-small-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "Voxtral Small"
      },
      {
        "id": "mistral/mistral-small-latest",
        "name": "mistral-small-latest",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "mistral-small-latest"
      },
      {
        "id": "mistral/open-mistral-nemo",
        "name": "open-mistral-nemo",
        "providerId": "mistral",
        "providerName": "Mistral AI",
        "isKeyless": false,
        "description": "open-mistral-nemo"
      }
    ]
  },
  {
    "id": "nvidia",
    "name": "NVIDIA NIM",
    "tierLabel": "Free Trial Credits",
    "category": "key_required",
    "signupUrl": "https://build.nvidia.com/settings/api-keys",
    "keyHint": "nvapi-...",
    "baseUrl": "https://integrate.api.nvidia.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "nvidia/google/diffusiongemma-26b-a4b-it",
        "name": "google/diffusiongemma-26b-a4b-it",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "DiffusionGemma 26B A4B IT (NV)"
      },
      {
        "id": "nvidia/meta/llama-3.2-90b-vision-instruct",
        "name": "meta/llama-3.2-90b-vision-instruct",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Llama 3.2 90B Vision (NV)"
      },
      {
        "id": "nvidia/meta/muse-glimmer-30b",
        "name": "meta/muse-glimmer-30b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Muse Glimmer 30B (NV)"
      },
      {
        "id": "nvidia/nvidia/ising-calibration-1.5-31b",
        "name": "nvidia/ising-calibration-1.5-31b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Ising Calibration 1.5 31B (NV)"
      },
      {
        "id": "nvidia/nvidia/llama-3.1-nemoguard-8b-content-safety",
        "name": "nvidia/llama-3.1-nemoguard-8b-content-safety",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Llama 3.1 NemoGuard 8B Content Safety (NVIDIA NIM)"
      },
      {
        "id": "nvidia/nvidia/llama-3.1-nemoguard-8b-topic-control",
        "name": "nvidia/llama-3.1-nemoguard-8b-topic-control",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Llama 3.1 NemoGuard 8B Topic Control (NVIDIA NIM)"
      },
      {
        "id": "nvidia/nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
        "name": "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Llama 3.1 Nemotron Safety Guard 8B v3 (NVIDIA NIM)"
      },
      {
        "id": "nvidia/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "name": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron 3 Nano Omni 30B A3B Reasoning (NVIDIA NIM)"
      },
      {
        "id": "nvidia/nvidia/nemotron-3-super-120b-a12b",
        "name": "nvidia/nemotron-3-super-120b-a12b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron 3 Super 120B (NV)"
      },
      {
        "id": "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
        "name": "nvidia/nemotron-3-ultra-550b-a55b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron-3 Ultra 550B (NV)"
      },
      {
        "id": "nvidia/nvidia/nemotron-3.5-content-safety",
        "name": "nvidia/nemotron-3.5-content-safety",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron 3.5 Content Safety (NV)"
      },
      {
        "id": "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b",
        "name": "nvidia/nemotron-3.5-lightning-30b-a3b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning 30B A3B (NV)"
      },
      {
        "id": "nvidia/nvidia/nemotron-parse-2.0",
        "name": "nvidia/nemotron-parse-2.0",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Nemotron Parse 2.0 (NVIDIA NIM)"
      },
      {
        "id": "nvidia/nvidia/riva-translate-4b-instruct-v2",
        "name": "nvidia/riva-translate-4b-instruct-v2",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Riva Translate 4B Instruct v2 (NVIDIA NIM)"
      },
      {
        "id": "nvidia/openai/gpt-oss-20b",
        "name": "openai/gpt-oss-20b",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "GPT-OSS 20B (NV)"
      },
      {
        "id": "nvidia/poolside/laguna-xs-2.1",
        "name": "poolside/laguna-xs-2.1",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "Poolside Laguna XS 2.1 (NV)"
      },
      {
        "id": "nvidia/z-ai/glm-5.3-flash",
        "name": "z-ai/glm-5.3-flash",
        "providerId": "nvidia",
        "providerName": "NVIDIA NIM",
        "isKeyless": false,
        "description": "GLM 5.3 Flash (NV)"
      }
    ]
  },
  {
    "id": "cohere",
    "name": "Cohere",
    "tierLabel": "Free Trial Key",
    "category": "key_required",
    "signupUrl": "https://dashboard.cohere.com/api-keys",
    "keyHint": "Cohere Trial key",
    "baseUrl": "https://api.cohere.ai/compatibility/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "cohere/c4ai-aya-expanse-32b",
        "name": "c4ai-aya-expanse-32b",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Aya Expanse 32B"
      },
      {
        "id": "cohere/c4ai-aya-vision-32b",
        "name": "c4ai-aya-vision-32b",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Aya Vision 32B"
      },
      {
        "id": "cohere/command-a-03-2025",
        "name": "command-a-03-2025",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command-A (03-2025)"
      },
      {
        "id": "cohere/command-a-plus-05-2026",
        "name": "command-a-plus-05-2026",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command A+ (05-2026)"
      },
      {
        "id": "cohere/command-a-reasoning-08-2025",
        "name": "command-a-reasoning-08-2025",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command A Reasoning (08-2025)"
      },
      {
        "id": "cohere/command-a-translate-08-2025",
        "name": "command-a-translate-08-2025",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command A Translate (08-2025)"
      },
      {
        "id": "cohere/command-a-vision-07-2025",
        "name": "command-a-vision-07-2025",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command A Vision (07-2025)"
      },
      {
        "id": "cohere/command-r-08-2024",
        "name": "command-r-08-2024",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command R (08-2024)"
      },
      {
        "id": "cohere/command-r-plus-08-2024",
        "name": "command-r-plus-08-2024",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command R+ (08-2024)"
      },
      {
        "id": "cohere/command-r7b-12-2024",
        "name": "command-r7b-12-2024",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command R7B (12-2024)"
      },
      {
        "id": "cohere/command-r7b-arabic-02-2025",
        "name": "command-r7b-arabic-02-2025",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Command R7B Arabic (02-2025)"
      },
      {
        "id": "cohere/north-mini-code-1-0",
        "name": "north-mini-code-1-0",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "North Mini Code"
      },
      {
        "id": "cohere/north-small-translate-09-2026",
        "name": "north-small-translate-09-2026",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "North Small Translate (Cohere)"
      },
      {
        "id": "cohere/tiny-aya-earth",
        "name": "tiny-aya-earth",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Tiny Aya Earth"
      },
      {
        "id": "cohere/tiny-aya-fire",
        "name": "tiny-aya-fire",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Tiny Aya Fire"
      },
      {
        "id": "cohere/tiny-aya-global",
        "name": "tiny-aya-global",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Tiny Aya Global"
      },
      {
        "id": "cohere/tiny-aya-water",
        "name": "tiny-aya-water",
        "providerId": "cohere",
        "providerName": "Cohere",
        "isKeyless": false,
        "description": "Tiny Aya Water"
      }
    ]
  },
  {
    "id": "cloudflare",
    "name": "Cloudflare Workers AI",
    "tierLabel": "10k Neurons/Day · AccountID:Token",
    "category": "key_required",
    "signupUrl": "https://dash.cloudflare.com/profile/api-tokens",
    "keyHint": "Format: <ACCOUNT_ID>:<API_TOKEN>",
    "baseUrl": "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "cloudflare/@cf/aisingapore/gemma-sea-lion-v4-27b-it",
        "name": "@cf/aisingapore/gemma-sea-lion-v4-27b-it",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Gemma SEA-LION v4 27B (CF)"
      },
      {
        "id": "cloudflare/@cf/deepseek-ai/deepseek-r1-distill-qwen-32b",
        "name": "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "DeepSeek R1 Distill Qwen 32B (CF)"
      },
      {
        "id": "cloudflare/@cf/google/gemma-2b-it-lora",
        "name": "@cf/google/gemma-2b-it-lora",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Gemma 2B IT LoRA (CF)"
      },
      {
        "id": "cloudflare/@cf/google/gemma-4-26b-a4b-it",
        "name": "@cf/google/gemma-4-26b-a4b-it",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Gemma 4 26B-A4B it (CF)"
      },
      {
        "id": "cloudflare/@cf/google/gemma-7b-it-lora",
        "name": "@cf/google/gemma-7b-it-lora",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Gemma 7B IT LoRA (CF)"
      },
      {
        "id": "cloudflare/@cf/ibm-granite/granite-4.0-h-micro",
        "name": "@cf/ibm-granite/granite-4.0-h-micro",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Granite 4.0 H Micro (CF)"
      },
      {
        "id": "cloudflare/@cf/llava-hf/llava-1.5-7b-hf",
        "name": "@cf/llava-hf/llava-1.5-7b-hf",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "LLaVA 1.5 7B (Cloudflare Workers AI)"
      },
      {
        "id": "cloudflare/@cf/meta-llama/llama-2-7b-chat-hf-lora",
        "name": "@cf/meta-llama/llama-2-7b-chat-hf-lora",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 2 7B Chat LoRA (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-3.1-8b-instruct-fp8",
        "name": "@cf/meta/llama-3.1-8b-instruct-fp8",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 3.1 8B (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-3.2-11b-vision-instruct",
        "name": "@cf/meta/llama-3.2-11b-vision-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 3.2 11B Vision (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-3.2-1b-instruct",
        "name": "@cf/meta/llama-3.2-1b-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 3.2 1B Instruct (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-3.2-3b-instruct",
        "name": "@cf/meta/llama-3.2-3b-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 3.2 3B (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "name": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 3.3 70B fp8-fast (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-4-scout-17b-16e-instruct",
        "name": "@cf/meta/llama-4-scout-17b-16e-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama 4 Scout (CF)"
      },
      {
        "id": "cloudflare/@cf/meta/llama-guard-3-8b",
        "name": "@cf/meta/llama-guard-3-8b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Llama Guard 3 8B (CF)"
      },
      {
        "id": "cloudflare/@cf/mistral/mistral-7b-instruct-v0.2-lora",
        "name": "@cf/mistral/mistral-7b-instruct-v0.2-lora",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Mistral 7B Instruct v0.2 LoRA (CF)"
      },
      {
        "id": "cloudflare/@cf/mistralai/mistral-small-3.1-24b-instruct",
        "name": "@cf/mistralai/mistral-small-3.1-24b-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Mistral Small 3.1 24B (CF)"
      },
      {
        "id": "cloudflare/@cf/moondream/moondream3.1-9B-A2B",
        "name": "@cf/moondream/moondream3.1-9B-A2B",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Moondream 3.1 9B A2B (CF)"
      },
      {
        "id": "cloudflare/@cf/nvidia/nemotron-3-120b-a12b",
        "name": "@cf/nvidia/nemotron-3-120b-a12b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Nemotron 3 120B (CF)"
      },
      {
        "id": "cloudflare/@cf/openai/gpt-oss-120b",
        "name": "@cf/openai/gpt-oss-120b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "GPT-OSS 120B (CF)"
      },
      {
        "id": "cloudflare/@cf/openai/gpt-oss-20b",
        "name": "@cf/openai/gpt-oss-20b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "GPT-OSS 20B (CF)"
      },
      {
        "id": "cloudflare/@cf/qwen/qwen2.5-coder-32b-instruct",
        "name": "@cf/qwen/qwen2.5-coder-32b-instruct",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Qwen2.5 Coder 32B (CF)"
      },
      {
        "id": "cloudflare/@cf/qwen/qwen3-30b-a3b-fp8",
        "name": "@cf/qwen/qwen3-30b-a3b-fp8",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Qwen3 30B-A3B fp8 (CF)"
      },
      {
        "id": "cloudflare/@cf/qwen/qwen3.8-27b",
        "name": "@cf/qwen/qwen3.8-27b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "Qwen 3.8 27B (Cloudflare Workers AI)"
      },
      {
        "id": "cloudflare/@cf/qwen/qwq-32b",
        "name": "@cf/qwen/qwq-32b",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "QwQ 32B (CF)"
      },
      {
        "id": "cloudflare/@cf/zai-org/glm-4.7-flash",
        "name": "@cf/zai-org/glm-4.7-flash",
        "providerId": "cloudflare",
        "providerName": "Cloudflare Workers AI",
        "isKeyless": false,
        "description": "GLM-4.7 Flash (CF)"
      }
    ]
  },
  {
    "id": "zhipu",
    "name": "Zhipu AI (Z.ai)",
    "tierLabel": "Free GLM-4.7-Flash Tier",
    "category": "key_required",
    "signupUrl": "https://z.ai/manage-apikey/apikey-list",
    "keyHint": "Z.ai or bigmodel.cn API key",
    "baseUrl": "https://open.bigmodel.cn/api/paas/v4",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "zhipu/glm-4.5-flash",
        "name": "glm-4.5-flash",
        "providerId": "zhipu",
        "providerName": "Zhipu AI (Z.ai)",
        "isKeyless": false,
        "description": "GLM-4.5 Flash"
      },
      {
        "id": "zhipu/glm-4.6v-flash",
        "name": "glm-4.6v-flash",
        "providerId": "zhipu",
        "providerName": "Zhipu AI (Z.ai)",
        "isKeyless": false,
        "description": "GLM-4.6V Flash"
      },
      {
        "id": "zhipu/glm-4.7-flash",
        "name": "glm-4.7-flash",
        "providerId": "zhipu",
        "providerName": "Zhipu AI (Z.ai)",
        "isKeyless": false,
        "description": "GLM-4.7 Flash"
      }
    ]
  },
  {
    "id": "huggingface",
    "name": "Hugging Face Router",
    "tierLabel": "Monthly Free Credits",
    "category": "key_required",
    "signupUrl": "https://huggingface.co/settings/tokens",
    "keyHint": "hf_...",
    "baseUrl": "https://router.huggingface.co/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "huggingface/deepseek-ai/DeepSeek-V4.1-Flash",
        "name": "deepseek-ai/DeepSeek-V4.1-Flash",
        "providerId": "huggingface",
        "providerName": "Hugging Face Router",
        "isKeyless": false,
        "description": "DeepSeek-V4.1-Flash"
      },
      {
        "id": "huggingface/deepseek-ai/DeepSeek-R1",
        "name": "deepseek-ai/DeepSeek-R1",
        "providerId": "huggingface",
        "providerName": "Hugging Face Router",
        "isKeyless": false,
        "description": "DeepSeek-R1"
      },
      {
        "id": "huggingface/Qwen/Qwen3.8-27B",
        "name": "Qwen/Qwen3.8-27B",
        "providerId": "huggingface",
        "providerName": "Hugging Face Router",
        "isKeyless": false,
        "description": "Qwen3.8-27B"
      },
      {
        "id": "huggingface/google/gemma-4-31B-it",
        "name": "google/gemma-4-31B-it",
        "providerId": "huggingface",
        "providerName": "Hugging Face Router",
        "isKeyless": false,
        "description": "gemma-4-31B-it"
      },
      {
        "id": "huggingface/meta-llama/Llama-3.3-70B-Instruct",
        "name": "meta-llama/Llama-3.3-70B-Instruct",
        "providerId": "huggingface",
        "providerName": "Hugging Face Router",
        "isKeyless": false,
        "description": "Llama-3.3-70B-Instruct"
      }
    ]
  },
  {
    "id": "cerebras",
    "name": "Cerebras",
    "tierLabel": "Free Inference Key",
    "category": "key_required",
    "signupUrl": "https://cloud.cerebras.ai/",
    "keyHint": "csk-...",
    "baseUrl": "https://api.cerebras.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "cerebras/llama3.1-8b",
        "name": "llama3.1-8b",
        "providerId": "cerebras",
        "providerName": "Cerebras",
        "isKeyless": false,
        "description": "llama3.1-8b"
      },
      {
        "id": "cerebras/gpt-oss-120b",
        "name": "gpt-oss-120b",
        "providerId": "cerebras",
        "providerName": "Cerebras",
        "isKeyless": false,
        "description": "gpt-oss-120b"
      },
      {
        "id": "cerebras/qwen-3-32b",
        "name": "qwen-3-32b",
        "providerId": "cerebras",
        "providerName": "Cerebras",
        "isKeyless": false,
        "description": "qwen-3-32b"
      }
    ]
  },
  {
    "id": "sambanova",
    "name": "SambaNova",
    "tierLabel": "Free Tier Credits",
    "category": "key_required",
    "signupUrl": "https://cloud.sambanova.ai/apis",
    "keyHint": "SambaNova API key",
    "baseUrl": "https://api.sambanova.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "sambanova/Meta-Llama-3.3-70B-Instruct",
        "name": "Meta-Llama-3.3-70B-Instruct",
        "providerId": "sambanova",
        "providerName": "SambaNova",
        "isKeyless": false,
        "description": "Meta-Llama-3.3-70B-Instruct"
      },
      {
        "id": "sambanova/DeepSeek-R1",
        "name": "DeepSeek-R1",
        "providerId": "sambanova",
        "providerName": "SambaNova",
        "isKeyless": false,
        "description": "DeepSeek-R1"
      }
    ]
  },
  {
    "id": "aclide",
    "name": "ACLIDE",
    "tierLabel": "Shared Monthly Credits",
    "category": "key_required",
    "signupUrl": "https://aclide.com/en/dashboard/api-keys",
    "keyHint": "ACLIDE API key",
    "baseUrl": "https://aclide.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "aclide/anthropic/claude-haiku-4.5",
        "name": "anthropic/claude-haiku-4.5",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Claude Haiku 4.5 (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/codestral-2508",
        "name": "mistralai/codestral-2508",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Codestral 2508 (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/devstral-medium",
        "name": "mistralai/devstral-medium",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Devstral 2 (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/ministral-14b",
        "name": "mistralai/ministral-14b",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Ministral 3 14B (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/ministral-3b",
        "name": "mistralai/ministral-3b",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Ministral 3 3B (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/ministral-8b",
        "name": "mistralai/ministral-8b",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Ministral 3 8B (ACLIDE)"
      },
      {
        "id": "aclide/mistralai/mistral-medium-3.5",
        "name": "mistralai/mistral-medium-3.5",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Mistral Medium 3.5 (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen-plus-2025-07-28:free",
        "name": "qwen/qwen-plus-2025-07-28:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen Plus 2025-07-28 (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3-coder-plus:free",
        "name": "qwen/qwen3-coder-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3 Coder Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3-max:free",
        "name": "qwen/qwen3-max:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3 Max (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3-omni-flash:free",
        "name": "qwen/qwen3-omni-flash:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3 Omni Flash (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3-vl-plus:free",
        "name": "qwen/qwen3-vl-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3 VL Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.5-397b-a17b:free",
        "name": "qwen/qwen3.5-397b-a17b:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.5 397B (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.5-flash:free",
        "name": "qwen/qwen3.5-flash:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.5 Flash (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.5-omni-flash:free",
        "name": "qwen/qwen3.5-omni-flash:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.5 Omni Flash (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.5-omni-plus:free",
        "name": "qwen/qwen3.5-omni-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.5 Omni Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.5-plus:free",
        "name": "qwen/qwen3.5-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.5 Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.6-27b:free",
        "name": "qwen/qwen3.6-27b:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.6 27B (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.6-35b-a3b:free",
        "name": "qwen/qwen3.6-35b-a3b:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.6 35B A3B (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.6-max-preview:free",
        "name": "qwen/qwen3.6-max-preview:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.6 Max Preview (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.6-plus:free",
        "name": "qwen/qwen3.6-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.6 Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.7-max:free",
        "name": "qwen/qwen3.7-max:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.7 Max (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.7-plus:free",
        "name": "qwen/qwen3.7-plus:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.7 Plus (ACLIDE)"
      },
      {
        "id": "aclide/qwen/qwen3.8-max:free",
        "name": "qwen/qwen3.8-max:free",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "Qwen3.8 Max (ACLIDE)"
      },
      {
        "id": "aclide/z-ai/glm-4.5-airx",
        "name": "z-ai/glm-4.5-airx",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "GLM-4.5 AirX (ACLIDE)"
      },
      {
        "id": "aclide/z-ai/glm-4.7-flashx",
        "name": "z-ai/glm-4.7-flashx",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "GLM-4.7 FlashX (ACLIDE)"
      },
      {
        "id": "aclide/z-ai/glm-5",
        "name": "z-ai/glm-5",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "GLM 5 (ACLIDE)"
      },
      {
        "id": "aclide/z-ai/glm-5-turbo",
        "name": "z-ai/glm-5-turbo",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "GLM-5 Turbo (ACLIDE)"
      },
      {
        "id": "aclide/z-ai/glm-5v-turbo",
        "name": "z-ai/glm-5v-turbo",
        "providerId": "aclide",
        "providerName": "ACLIDE",
        "isKeyless": false,
        "description": "GLM-5V Turbo (ACLIDE)"
      }
    ]
  },
  {
    "id": "agnes",
    "name": "Agnes AI",
    "tierLabel": "Free Key · No Card",
    "category": "key_required",
    "signupUrl": "https://platform.agnes-ai.com",
    "keyHint": "Agnes AI API key",
    "baseUrl": "https://apihub.agnes-ai.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "agnes/agnes-2.0-flash",
        "name": "agnes-2.0-flash",
        "providerId": "agnes",
        "providerName": "Agnes AI",
        "isKeyless": false,
        "description": "Agnes 2.0 Flash"
      },
      {
        "id": "agnes/agnes-2.5-flash",
        "name": "agnes-2.5-flash",
        "providerId": "agnes",
        "providerName": "Agnes AI",
        "isKeyless": false,
        "description": "Agnes 2.5 Flash"
      },
      {
        "id": "agnes/agnes-2.5-pro",
        "name": "agnes-2.5-pro",
        "providerId": "agnes",
        "providerName": "Agnes AI",
        "isKeyless": false,
        "description": "Agnes 2.5 Pro (Agnes AI)"
      },
      {
        "id": "agnes/agnes-2.5-pro-alpha",
        "name": "agnes-2.5-pro-alpha",
        "providerId": "agnes",
        "providerName": "Agnes AI",
        "isKeyless": false,
        "description": "Agnes 2.5 Pro Alpha (Agnes AI)"
      },
      {
        "id": "agnes/agnes-3.0-flash",
        "name": "agnes-3.0-flash",
        "providerId": "agnes",
        "providerName": "Agnes AI",
        "isKeyless": false,
        "description": "Agnes 3.0 Flash (Agnes AI)"
      }
    ]
  },
  {
    "id": "aion",
    "name": "Aion Labs",
    "tierLabel": "Free Key · No Card",
    "category": "key_required",
    "signupUrl": "https://www.aionlabs.ai",
    "keyHint": "Aion Labs API key",
    "baseUrl": "https://api.aionlabs.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "aion/aion-labs/aion-2.0",
        "name": "aion-labs/aion-2.0",
        "providerId": "aion",
        "providerName": "Aion Labs",
        "isKeyless": false,
        "description": "Aion 2.0"
      },
      {
        "id": "aion/aion-labs/aion-3.0",
        "name": "aion-labs/aion-3.0",
        "providerId": "aion",
        "providerName": "Aion Labs",
        "isKeyless": false,
        "description": "Aion 3.0"
      },
      {
        "id": "aion/aion-labs/aion-3.0-mini",
        "name": "aion-labs/aion-3.0-mini",
        "providerId": "aion",
        "providerName": "Aion Labs",
        "isKeyless": false,
        "description": "Aion 3.0 Mini"
      },
      {
        "id": "aion/aion-labs/aion-rp-llama-3.1-8b",
        "name": "aion-labs/aion-rp-llama-3.1-8b",
        "providerId": "aion",
        "providerName": "Aion Labs",
        "isKeyless": false,
        "description": "Aion-RP Llama 3.1 8B"
      }
    ]
  },
  {
    "id": "airforce",
    "name": "Api.Airforce",
    "tierLabel": "Daily Free Requests",
    "category": "key_required",
    "signupUrl": "https://api.airforce",
    "keyHint": "Api.Airforce API key",
    "baseUrl": "https://api.airforce/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "airforce/codestral-2508",
        "name": "codestral-2508",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "codestral-2508 (Api.Airforce)"
      },
      {
        "id": "airforce/codestral-latest",
        "name": "codestral-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "codestral-latest (Api.Airforce)"
      },
      {
        "id": "airforce/gpt-oss-20b",
        "name": "gpt-oss-20b",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "gpt-oss-20b (Api.Airforce)"
      },
      {
        "id": "airforce/llama-instant",
        "name": "llama-instant",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "llama-instant (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-14b-2512",
        "name": "ministral-14b-2512",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-14b-2512 (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-14b-latest",
        "name": "ministral-14b-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-14b-latest (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-3b-2512",
        "name": "ministral-3b-2512",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-3b-2512 (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-3b-latest",
        "name": "ministral-3b-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-3b-latest (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-8b-2512",
        "name": "ministral-8b-2512",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-8b-2512 (Api.Airforce)"
      },
      {
        "id": "airforce/ministral-8b-latest",
        "name": "ministral-8b-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "ministral-8b-latest (Api.Airforce)"
      },
      {
        "id": "airforce/mistral-code-fim-latest",
        "name": "mistral-code-fim-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "mistral-code-fim-latest (Api.Airforce)"
      },
      {
        "id": "airforce/mistral-code-latest",
        "name": "mistral-code-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "mistral-code-latest (Api.Airforce)"
      },
      {
        "id": "airforce/mistral-tiny-2407",
        "name": "mistral-tiny-2407",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "mistral-tiny-2407 (Api.Airforce)"
      },
      {
        "id": "airforce/mistral-tiny-latest",
        "name": "mistral-tiny-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "mistral-tiny-latest (Api.Airforce)"
      },
      {
        "id": "airforce/open-mistral-nemo",
        "name": "open-mistral-nemo",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "open-mistral-nemo (Api.Airforce)"
      },
      {
        "id": "airforce/open-mistral-nemo-2407",
        "name": "open-mistral-nemo-2407",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "open-mistral-nemo-2407 (Api.Airforce)"
      },
      {
        "id": "airforce/rnj-1",
        "name": "rnj-1",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "rnj-1 (Api.Airforce)"
      },
      {
        "id": "airforce/unmoderated-gpt",
        "name": "unmoderated-gpt",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "unmoderated-gpt (Api.Airforce)"
      },
      {
        "id": "airforce/voxtral-small-2507",
        "name": "voxtral-small-2507",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "voxtral-small-2507 (Api.Airforce)"
      },
      {
        "id": "airforce/voxtral-small-latest",
        "name": "voxtral-small-latest",
        "providerId": "airforce",
        "providerName": "Api.Airforce",
        "isKeyless": false,
        "description": "voxtral-small-latest (Api.Airforce)"
      }
    ]
  },
  {
    "id": "bazaarlink",
    "name": "BazaarLink",
    "tierLabel": "Free Key · :free Routes",
    "category": "key_required",
    "signupUrl": "https://bazaarlink.ai",
    "keyHint": "BazaarLink API key",
    "baseUrl": "https://bazaarlink.ai/api/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "bazaarlink/auto:free",
        "name": "auto:free",
        "providerId": "bazaarlink",
        "providerName": "BazaarLink",
        "isKeyless": false,
        "description": "BazaarLink Auto (free router)"
      },
      {
        "id": "bazaarlink/deepseek/deepseek-v4-flash-0731free:free",
        "name": "deepseek/deepseek-v4-flash-0731free:free",
        "providerId": "bazaarlink",
        "providerName": "BazaarLink",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash (BazaarLink free)"
      },
      {
        "id": "bazaarlink/qwen/qwen3.7-flash:free",
        "name": "qwen/qwen3.7-flash:free",
        "providerId": "bazaarlink",
        "providerName": "BazaarLink",
        "isKeyless": false,
        "description": "Qwen3.7 Flash (BazaarLink free)"
      }
    ]
  },
  {
    "id": "blaze",
    "name": "BlazeAPI",
    "tierLabel": "Daily Free Tokens",
    "category": "key_required",
    "signupUrl": "https://blazeapi.org/dashboard",
    "keyHint": "BlazeAPI key",
    "baseUrl": "https://api.blazeapi.org/paid/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "blaze/free/deepseek-v4.1-flash",
        "name": "free/deepseek-v4.1-flash",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "DeepSeek V4.1 Flash (BlazeAPI)"
      },
      {
        "id": "blaze/free/glm-5.3-flash",
        "name": "free/glm-5.3-flash",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "GLM 5.3 Flash (BlazeAPI)"
      },
      {
        "id": "blaze/free/mimo-v2.6-flash",
        "name": "free/mimo-v2.6-flash",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "MiMo V2.6 Flash (BlazeAPI)"
      },
      {
        "id": "blaze/free/qwen3.8-27b",
        "name": "free/qwen3.8-27b",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "Qwen3.8 27B (BlazeAPI)"
      },
      {
        "id": "blaze/free/qwen3.8-flash-next",
        "name": "free/qwen3.8-flash-next",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "Qwen3.8 Flash Next (BlazeAPI)"
      },
      {
        "id": "blaze/free/sensenova-6.8-flash-lite",
        "name": "free/sensenova-6.8-flash-lite",
        "providerId": "blaze",
        "providerName": "BlazeAPI",
        "isKeyless": false,
        "description": "SenseNova 6.8 Flash-Lite (BlazeAPI)"
      }
    ]
  },
  {
    "id": "blockrun",
    "name": "BlockRun",
    "tierLabel": "Zero-Priced Models",
    "category": "key_required",
    "signupUrl": "https://user.blockrun.ai/dashboard/keys",
    "keyHint": "BlockRun API key",
    "baseUrl": "https://api.blockrun.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "blockrun/nvidia/llama-3.2-11b-vision",
        "name": "nvidia/llama-3.2-11b-vision",
        "providerId": "blockrun",
        "providerName": "BlockRun",
        "isKeyless": false,
        "description": "Llama 3.2 11B Vision (BlockRun)"
      },
      {
        "id": "blockrun/nvidia/muse-glimmer-30b",
        "name": "nvidia/muse-glimmer-30b",
        "providerId": "blockrun",
        "providerName": "BlockRun",
        "isKeyless": false,
        "description": "Muse Glimmer 30B (BlockRun)"
      },
      {
        "id": "blockrun/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "name": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "providerId": "blockrun",
        "providerName": "BlockRun",
        "isKeyless": false,
        "description": "Nemotron 3 Nano Omni Reasoning (BlockRun)"
      },
      {
        "id": "blockrun/poolside/laguna-xs-2.1",
        "name": "poolside/laguna-xs-2.1",
        "providerId": "blockrun",
        "providerName": "BlockRun",
        "isKeyless": false,
        "description": "Poolside Laguna XS 2.1 (BlockRun)"
      }
    ]
  },
  {
    "id": "clod",
    "name": "CLōD",
    "tierLabel": "Shared Daily Free Requests",
    "category": "key_required",
    "signupUrl": "https://app.clod.io",
    "keyHint": "CLōD API key",
    "baseUrl": "https://api.clod.io/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "clod/GPT OSS 120B",
        "name": "GPT OSS 120B",
        "providerId": "clod",
        "providerName": "CLōD",
        "isKeyless": false,
        "description": "GPT OSS 120B (CLōD)"
      },
      {
        "id": "clod/GPT OSS 20B",
        "name": "GPT OSS 20B",
        "providerId": "clod",
        "providerName": "CLōD",
        "isKeyless": false,
        "description": "GPT OSS 20B (CLōD)"
      },
      {
        "id": "clod/Gemma 4 31B IT",
        "name": "Gemma 4 31B IT",
        "providerId": "clod",
        "providerName": "CLōD",
        "isKeyless": false,
        "description": "Gemma 4 31B IT (CLōD)"
      },
      {
        "id": "clod/Qwen 3.5 9B",
        "name": "Qwen 3.5 9B",
        "providerId": "clod",
        "providerName": "CLōD",
        "isKeyless": false,
        "description": "Qwen 3.5 9B (CLōD)"
      }
    ]
  },
  {
    "id": "dreamprompting",
    "name": "DreamPrompting",
    "tierLabel": "Rolling 24h Free Tokens",
    "category": "key_required",
    "signupUrl": "https://dreamprompting.com",
    "keyHint": "DreamPrompting API key",
    "baseUrl": "https://dreamprompting.com/api/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "dreamprompting/auto",
        "name": "auto",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Auto route (DreamPrompting)"
      },
      {
        "id": "dreamprompting/chat/ch.at",
        "name": "chat/ch.at",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "ch.at (DreamPrompting)"
      },
      {
        "id": "dreamprompting/cloudflare-vision/@cf/meta/llama-4-scout-17b-16e-instruct",
        "name": "cloudflare-vision/@cf/meta/llama-4-scout-17b-16e-instruct",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Llama 4 Scout (CF)"
      },
      {
        "id": "dreamprompting/cloudflare/@cf/ibm-granite/granite-4.0-h-micro",
        "name": "cloudflare/@cf/ibm-granite/granite-4.0-h-micro",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Granite 4.0 H Micro (CF)"
      },
      {
        "id": "dreamprompting/cloudflare/@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "name": "cloudflare/@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Llama 3.3 70B fp8-fast (CF)"
      },
      {
        "id": "dreamprompting/codestral/codestral-latest",
        "name": "codestral/codestral-latest",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Codestral (DreamPrompting)"
      },
      {
        "id": "dreamprompting/google/gemini-2.5-flash",
        "name": "google/gemini-2.5-flash",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Gemini 2.5 Flash"
      },
      {
        "id": "dreamprompting/google/gemini-3.1-flash-lite",
        "name": "google/gemini-3.1-flash-lite",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Gemini 3.1 Flash-Lite"
      },
      {
        "id": "dreamprompting/groq/groq/compound-mini",
        "name": "groq/groq/compound-mini",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Groq Compound Mini (DreamPrompting)"
      },
      {
        "id": "dreamprompting/groq/openai/gpt-oss-120b",
        "name": "groq/openai/gpt-oss-120b",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "GPT-OSS 120B (via Groq) (DreamPrompting)"
      },
      {
        "id": "dreamprompting/groq/openai/gpt-oss-20b",
        "name": "groq/openai/gpt-oss-20b",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "GPT-OSS 20B (via Groq) (DreamPrompting)"
      },
      {
        "id": "dreamprompting/nvidia-vision/meta/llama-3.2-11b-vision-instruct",
        "name": "nvidia-vision/meta/llama-3.2-11b-vision-instruct",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Llama 3.2 11B Vision (DreamPrompting)"
      },
      {
        "id": "dreamprompting/nvidia/nvidia/nemotron-3-super-120b-a12b",
        "name": "nvidia/nvidia/nemotron-3-super-120b-a12b",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Nemotron 3 Super 120B (via NVIDIA) (DreamPrompting)"
      },
      {
        "id": "dreamprompting/openrouter/nvidia/nemotron-3-super-120b-a12b:free",
        "name": "openrouter/nvidia/nemotron-3-super-120b-a12b:free",
        "providerId": "dreamprompting",
        "providerName": "DreamPrompting",
        "isKeyless": false,
        "description": "Nemotron 3 Super 120B (via OpenRouter) (DreamPrompting)"
      }
    ]
  },
  {
    "id": "electronhub",
    "name": "ElectronHub",
    "tierLabel": "Weekly Free Credits",
    "category": "key_required",
    "signupUrl": "https://app.electronhub.ai",
    "keyHint": "ElectronHub API key",
    "baseUrl": "https://api.electronhub.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "electronhub/codestral-2508",
        "name": "codestral-2508",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Codestral 2508 (ElectronHub)"
      },
      {
        "id": "electronhub/command-r-08-2024",
        "name": "command-r-08-2024",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Command R (08-2024) (ElectronHub)"
      },
      {
        "id": "electronhub/deepseek-r1-distill-qwen-32b",
        "name": "deepseek-r1-distill-qwen-32b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "R1 Distill Qwen 32B (ElectronHub)"
      },
      {
        "id": "electronhub/deepseek-v4-flash",
        "name": "deepseek-v4-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/deepseek-v4-flash-0731",
        "name": "deepseek-v4-flash-0731",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "DeepSeek-V4-Flash-0731 (ElectronHub)"
      },
      {
        "id": "electronhub/deepseek-v4-flash-thinking",
        "name": "deepseek-v4-flash-thinking",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash Thinking (ElectronHub)"
      },
      {
        "id": "electronhub/devstral-2512",
        "name": "devstral-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Mistral: Devstral 2512 (ElectronHub)"
      },
      {
        "id": "electronhub/gemini-2.5-flash",
        "name": "gemini-2.5-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemini 2.5 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/gemini-2.5-flash-lite",
        "name": "gemini-2.5-flash-lite",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemini 2.5 Flash-Lite (ElectronHub)"
      },
      {
        "id": "electronhub/gemini-3.5-flash-lite",
        "name": "gemini-3.5-flash-lite",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemini 3.5 Flash Lite (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-2-27b-it",
        "name": "gemma-2-27b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Google: Gemma 2 27B (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-2-9b-it",
        "name": "gemma-2-9b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemma 2 9B (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-3-12b-it",
        "name": "gemma-3-12b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "gemma 3 12b it (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-3-1b-it",
        "name": "gemma-3-1b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemma 3 1B (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-3-4b-it",
        "name": "gemma-3-4b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "gemma 3 4b it (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-4-26b-a4b-it",
        "name": "gemma-4-26b-a4b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-4-31b-aura-large-v1.1",
        "name": "gemma-4-31b-aura-large-v1.1",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemma-4-31B-Aura-Large-v1.1 (ElectronHub)"
      },
      {
        "id": "electronhub/gemma-4-31b-it",
        "name": "gemma-4-31b-it",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Gemma 4 31B (ElectronHub)"
      },
      {
        "id": "electronhub/glm-4.5-air",
        "name": "glm-4.5-air",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "ZhipuAI: GLM 4.5 Air (ElectronHub)"
      },
      {
        "id": "electronhub/glm-4.7-flash",
        "name": "glm-4.7-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GLM 4.7 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-4.1",
        "name": "gpt-4.1",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 4.1 (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-4.1-mini",
        "name": "gpt-4.1-mini",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 4.1 Mini (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-4o",
        "name": "gpt-4o",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 4o (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-4o-mini",
        "name": "gpt-4o-mini",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 4o Mini (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-5-mini",
        "name": "gpt-5-mini",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 5 Mini (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-5-nano",
        "name": "gpt-5-nano",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 5 Nano (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-5.4-mini",
        "name": "gpt-5.4-mini",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 5.4 Mini (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-5.4-nano",
        "name": "gpt-5.4-nano",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT 5.4 Nano (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-5.6-luna",
        "name": "gpt-5.6-luna",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT-5.6 Luna (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-6-luna",
        "name": "gpt-6-luna",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "OpenAI: GPT-6 Luna (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-oss-120b",
        "name": "gpt-oss-120b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "GPT OSS 120B (ElectronHub)"
      },
      {
        "id": "electronhub/gpt-oss-20b",
        "name": "gpt-oss-20b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "OpenAI: GPT OSS 20B (ElectronHub)"
      },
      {
        "id": "electronhub/hermes-4-14b",
        "name": "hermes-4-14b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Hermes 4 14B (ElectronHub)"
      },
      {
        "id": "electronhub/hunyuan-a13b-instruct",
        "name": "hunyuan-a13b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Hunyuan A13B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/hy4-preview",
        "name": "hy4-preview",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Tencent: Hy4 Preview (ElectronHub)"
      },
      {
        "id": "electronhub/l3-lunaris-8b",
        "name": "l3-lunaris-8b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "L3 8B Lunaris v1 (ElectronHub)"
      },
      {
        "id": "electronhub/labs-devstral-small-2512",
        "name": "labs-devstral-small-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Devstral Small 2 (ElectronHub)"
      },
      {
        "id": "electronhub/laguna-s-2.1",
        "name": "laguna-s-2.1",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Laguna S 2.1 (ElectronHub)"
      },
      {
        "id": "electronhub/laguna-xs-2.1",
        "name": "laguna-xs-2.1",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Laguna XS 2.1 (ElectronHub)"
      },
      {
        "id": "electronhub/llama-3.2-1b",
        "name": "llama-3.2-1b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Llama 3.2 1B (ElectronHub)"
      },
      {
        "id": "electronhub/llama-3.2-3b",
        "name": "llama-3.2-3b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Llama 3.2 3B (ElectronHub)"
      },
      {
        "id": "electronhub/llama-4-scout-17b-16e-instruct",
        "name": "llama-4-scout-17b-16e-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Llama 4 Scout (ElectronHub)"
      },
      {
        "id": "electronhub/longcat-flash-chat",
        "name": "longcat-flash-chat",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "LongCat Flash Chat (ElectronHub)"
      },
      {
        "id": "electronhub/mimo-v2.6-flash",
        "name": "mimo-v2.6-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Xiaomi: MiMo V2.6 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/mimo-v2.6-flash-mopd",
        "name": "mimo-v2.6-flash-mopd",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "MiMo-V2.6-Flash-MOPD (ElectronHub)"
      },
      {
        "id": "electronhub/minimax-m2.5",
        "name": "minimax-m2.5",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "MiniMax M2.5 (ElectronHub)"
      },
      {
        "id": "electronhub/minimax-m2.7",
        "name": "minimax-m2.7",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "MiniMax M2.7 (ElectronHub)"
      },
      {
        "id": "electronhub/minimax-m3",
        "name": "minimax-m3",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "MiniMax M3 (ElectronHub)"
      },
      {
        "id": "electronhub/ministral-14b-2512",
        "name": "ministral-14b-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Ministral 14B (2512) (ElectronHub)"
      },
      {
        "id": "electronhub/ministral-3b-2512",
        "name": "ministral-3b-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Ministral 3B (2512) (ElectronHub)"
      },
      {
        "id": "electronhub/ministral-8b-2512",
        "name": "ministral-8b-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Ministral 8B (2512) (ElectronHub)"
      },
      {
        "id": "electronhub/mistral-large-2512",
        "name": "mistral-large-2512",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Mistral: Mistral Large 3 (ElectronHub)"
      },
      {
        "id": "electronhub/mistral-medium-3-5",
        "name": "mistral-medium-3-5",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Mistral: Mistral Medium 3.5 (ElectronHub)"
      },
      {
        "id": "electronhub/mistral-small-2603",
        "name": "mistral-small-2603",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Mistral: Mistral Small 4 (ElectronHub)"
      },
      {
        "id": "electronhub/mistral-small-3.2-24b-instruct",
        "name": "mistral-small-3.2-24b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Mistral Small 3.2 24B (ElectronHub)"
      },
      {
        "id": "electronhub/mytho-max-l2-13b",
        "name": "mytho-max-l2-13b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "MythoMax L2 13B (ElectronHub)"
      },
      {
        "id": "electronhub/nemotron-3-nano-omni-30b-a3b-reasoning",
        "name": "nemotron-3-nano-omni-30b-a3b-reasoning",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Nemotron 3 Nano Omni  (ElectronHub)"
      },
      {
        "id": "electronhub/nemotron-3-ultra-550b-a55b",
        "name": "nemotron-3-ultra-550b-a55b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra (ElectronHub)"
      },
      {
        "id": "electronhub/nemotron-3.5-lightning",
        "name": "nemotron-3.5-lightning",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning (ElectronHub)"
      },
      {
        "id": "electronhub/open-mistral-nemo-2407",
        "name": "open-mistral-nemo-2407",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Open Mistral Nemo 2407 (ElectronHub)"
      },
      {
        "id": "electronhub/phi-4",
        "name": "phi-4",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "phi 4 (ElectronHub)"
      },
      {
        "id": "electronhub/qwen-2.5-32b-instruct",
        "name": "qwen-2.5-32b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen2.5 32B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen-2.5-72b-instruct",
        "name": "qwen-2.5-72b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen2.5 72B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen-2.5-7b-instruct",
        "name": "qwen-2.5-7b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen2.5 7B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen-2.5-coder-32b-instruct",
        "name": "qwen-2.5-coder-32b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen2.5 Coder 32B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen-2.5-coder-7b-instruct",
        "name": "qwen-2.5-coder-7b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen2.5 Coder 7B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3-30b-a3b-instruct-2507",
        "name": "qwen3-30b-a3b-instruct-2507",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3 30B A3B Instruct 2507 (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3-coder-30-a3b-instruct",
        "name": "qwen3-coder-30-a3b-instruct",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3 Coder 30B A3B Instruct (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.7-flash",
        "name": "qwen3.7-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.7 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.8-27b",
        "name": "qwen3.8-27b",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.8 27B (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.8-27b-omnimerge-v6",
        "name": "qwen3.8-27b-omnimerge-v6",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.8-27B-Omnimerge-v6 (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.8-27b-swift",
        "name": "qwen3.8-27b-swift",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.8-27B-Swift (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.8-flash",
        "name": "qwen3.8-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.8 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/qwen3.8-flash-next",
        "name": "qwen3.8-flash-next",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Qwen3.8-Flash-Next (ElectronHub)"
      },
      {
        "id": "electronhub/step-3.5-flash",
        "name": "step-3.5-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Step 3.5 Flash (ElectronHub)"
      },
      {
        "id": "electronhub/step-3.7-flash",
        "name": "step-3.7-flash",
        "providerId": "electronhub",
        "providerName": "ElectronHub",
        "isKeyless": false,
        "description": "Step 3.7 Flash (ElectronHub)"
      }
    ]
  },
  {
    "id": "gizmo",
    "name": "Gizmo",
    "tierLabel": "Monthly Free Requests",
    "category": "key_required",
    "signupUrl": "https://gizmoplatforms.com/developers",
    "keyHint": "Gizmo API key",
    "baseUrl": "https://api.gizmoplatforms.com/api/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "gizmo/nvidia/nemotron-3-super-120b-a12b:free",
        "name": "nvidia/nemotron-3-super-120b-a12b:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Nemotron 3 Super 120B (Gizmo)"
      },
      {
        "id": "gizmo/nvidia/nemotron-3-ultra-550b-a55b:free",
        "name": "nvidia/nemotron-3-ultra-550b-a55b:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra 550B (Gizmo)"
      },
      {
        "id": "gizmo/nvidia/nemotron-3.5-lightning:free",
        "name": "nvidia/nemotron-3.5-lightning:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning (Gizmo)"
      },
      {
        "id": "gizmo/poolside/laguna-s-2.1:free",
        "name": "poolside/laguna-s-2.1:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Poolside Laguna S 2.1 (Gizmo)"
      },
      {
        "id": "gizmo/poolside/laguna-xs-2.1:free",
        "name": "poolside/laguna-xs-2.1:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Poolside Laguna XS 2.1 (Gizmo)"
      },
      {
        "id": "gizmo/qwen/qwen3.8-27b:free",
        "name": "qwen/qwen3.8-27b:free",
        "providerId": "gizmo",
        "providerName": "Gizmo",
        "isKeyless": false,
        "description": "Qwen3.8 27B (Gizmo)"
      }
    ]
  },
  {
    "id": "inferbase",
    "name": "Inferbase",
    "tierLabel": "Shared Monthly & Daily Quota",
    "category": "key_required",
    "signupUrl": "https://inferbase.ai",
    "keyHint": "Inferbase API key",
    "baseUrl": "https://api.inferbase.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "inferbase/bytedance-seed-1-8",
        "name": "bytedance-seed-1-8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Seed 1.8 (Inferbase)"
      },
      {
        "id": "inferbase/bytedance-seed-2-0-mini",
        "name": "bytedance-seed-2-0-mini",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Seed 2.0 Mini (Inferbase)"
      },
      {
        "id": "inferbase/deepseek-v4-flash-0731",
        "name": "deepseek-v4-flash-0731",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash 0731 (Inferbase)"
      },
      {
        "id": "inferbase/deepseek-v4-flash:fp8",
        "name": "deepseek-v4-flash:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/google-gemma-3-27b-it",
        "name": "google-gemma-3-27b-it",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Gemma 3 27B (Inferbase)"
      },
      {
        "id": "inferbase/google-gemma-4-26b-a4b-it",
        "name": "google-gemma-4-26b-a4b-it",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT (Inferbase)"
      },
      {
        "id": "inferbase/google-gemma-4-31b-it",
        "name": "google-gemma-4-31b-it",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Gemma 4 31B IT (Inferbase)"
      },
      {
        "id": "inferbase/meta-llama-3-3-70b-instruct",
        "name": "meta-llama-3-3-70b-instruct",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Llama 3.3 70B Instruct (Inferbase)"
      },
      {
        "id": "inferbase/meta-llama-4-maverick-17b-128e-instruct:fp8",
        "name": "meta-llama-4-maverick-17b-128e-instruct:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Llama 4 Maverick 17B 128E Instruct (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/meta-llama-4-scout-17b-16e-instruct:fp8",
        "name": "meta-llama-4-scout-17b-16e-instruct:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Llama 4 Scout 17B 16E Instruct (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/minimax-m3",
        "name": "minimax-m3",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "MiniMax M3 (Inferbase)"
      },
      {
        "id": "inferbase/mistral-small-3-2-24b-instruct-2506:fp8",
        "name": "mistral-small-3-2-24b-instruct-2506:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Mistral Small 3.2 24B Instruct 2506 (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/nvidia-nemotron-3-nano-30b-a3b",
        "name": "nvidia-nemotron-3-nano-30b-a3b",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "NVIDIA Nemotron 3 Nano 30B A3B (Inferbase)"
      },
      {
        "id": "inferbase/openai-gpt-oss-120b",
        "name": "openai-gpt-oss-120b",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GPT Oss 120B (Inferbase)"
      },
      {
        "id": "inferbase/openai-gpt-oss-20b",
        "name": "openai-gpt-oss-20b",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GPT Oss 20B (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-14b:fp8",
        "name": "qwen3-14b:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen 3 14B (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-5-9b",
        "name": "qwen3-5-9b",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen 3.5 9B (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-6-35b-a3b",
        "name": "qwen3-6-35b-a3b",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen 3.6 35B A3B (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-8-flash",
        "name": "qwen3-8-flash",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen3.8 Flash (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-coder-480b-a35b-instruct:turbo",
        "name": "qwen3-coder-480b-a35b-instruct:turbo",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen3 Coder 480B A35B Instruct (turbo) (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-next-80b-a3b-instruct:fp8",
        "name": "qwen3-next-80b-a3b-instruct:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen3 Next 80B A3B Instruct (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-vl-235b-a22b-instruct:fp8",
        "name": "qwen3-vl-235b-a22b-instruct:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen 3 VL 235B A22B Instruct (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/qwen3-vl-30b-a3b-instruct:fp8",
        "name": "qwen3-vl-30b-a3b-instruct:fp8",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "Qwen 3 VL 30B A3B Instruct (fp8) (Inferbase)"
      },
      {
        "id": "inferbase/zai-glm-4-5-air",
        "name": "zai-glm-4-5-air",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GLM 4.5 Air (Inferbase)"
      },
      {
        "id": "inferbase/zai-glm-4-5v",
        "name": "zai-glm-4-5v",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GLM 4.5V (Inferbase)"
      },
      {
        "id": "inferbase/zai-glm-4-6v",
        "name": "zai-glm-4-6v",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GLM 4.6V (Inferbase)"
      },
      {
        "id": "inferbase/zai-glm-4-7-flash",
        "name": "zai-glm-4-7-flash",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GLM 4.7 Flash (Inferbase)"
      },
      {
        "id": "inferbase/zai-glm-4-7:fp4",
        "name": "zai-glm-4-7:fp4",
        "providerId": "inferbase",
        "providerName": "Inferbase",
        "isKeyless": false,
        "description": "GLM 4.7 (FP4)"
      }
    ]
  },
  {
    "id": "llmtr",
    "name": "LLMTR",
    "tierLabel": "Daily Free Quotas",
    "category": "key_required",
    "signupUrl": "https://llmtr.com",
    "keyHint": "LLMTR API key",
    "baseUrl": "https://llmtr.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "llmtr/nvidia/nemotron-3-ultra-550b-a55b",
        "name": "nvidia/nemotron-3-ultra-550b-a55b",
        "providerId": "llmtr",
        "providerName": "LLMTR",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra 550B (LLMTR)"
      },
      {
        "id": "llmtr/openai/gpt-oss-safeguard-20b",
        "name": "openai/gpt-oss-safeguard-20b",
        "providerId": "llmtr",
        "providerName": "LLMTR",
        "isKeyless": false,
        "description": "GPT OSS Safeguard 20B (LLMTR)"
      },
      {
        "id": "llmtr/qwen/qwen3.8-27b-free",
        "name": "qwen/qwen3.8-27b-free",
        "providerId": "llmtr",
        "providerName": "LLMTR",
        "isKeyless": false,
        "description": "Qwen3.8 27B (LLMTR)"
      }
    ]
  },
  {
    "id": "logfare",
    "name": "Logfare",
    "tierLabel": "Fair-Use Free Tier",
    "category": "key_required",
    "signupUrl": "https://logfare.ai",
    "keyHint": "Logfare API key",
    "baseUrl": "https://logfare.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "logfare/gemma-4-26b",
        "name": "gemma-4-26b",
        "providerId": "logfare",
        "providerName": "Logfare",
        "isKeyless": false,
        "description": "Gemma 4 26B (Logfare)"
      },
      {
        "id": "logfare/logfare/auto",
        "name": "logfare/auto",
        "providerId": "logfare",
        "providerName": "Logfare",
        "isKeyless": false,
        "description": "Logfare Auto (Logfare)"
      }
    ]
  },
  {
    "id": "modelscope",
    "name": "ModelScope",
    "tierLabel": "Free Daily Requests",
    "category": "key_required",
    "signupUrl": "https://modelscope.cn/my/myaccesstoken",
    "keyHint": "ModelScope Access Token",
    "baseUrl": "https://api-inference.modelscope.cn/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "modelscope/MiniMax/MiniMax-M3",
        "name": "MiniMax/MiniMax-M3",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "MiniMax M3 (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-235B-A22B-Instruct-2507",
        "name": "Qwen/Qwen3-235B-A22B-Instruct-2507",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 235B A22B Instruct 2507 (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-235B-A22B-Thinking-2507",
        "name": "Qwen/Qwen3-235B-A22B-Thinking-2507",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 235B A22B Thinking 2507 (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-Coder-30B-A3B-Instruct",
        "name": "Qwen/Qwen3-Coder-30B-A3B-Instruct",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 Coder 30B A3B Instruct (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-Next-80B-A3B-Instruct",
        "name": "Qwen/Qwen3-Next-80B-A3B-Instruct",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 Next 80B A3B Instruct (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-Next-80B-A3B-Thinking",
        "name": "Qwen/Qwen3-Next-80B-A3B-Thinking",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 Next 80B A3B Thinking (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3-VL-235B-A22B-Instruct",
        "name": "Qwen/Qwen3-VL-235B-A22B-Instruct",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3 VL 235B A22B Instruct (ModelScope)"
      },
      {
        "id": "modelscope/Qwen/Qwen3.5-397B-A17B",
        "name": "Qwen/Qwen3.5-397B-A17B",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "Qwen3.5 397B A17B (ModelScope)"
      },
      {
        "id": "modelscope/ZhipuAI/GLM-4.7-Flash",
        "name": "ZhipuAI/GLM-4.7-Flash",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "GLM-4.7 Flash (ModelScope)"
      },
      {
        "id": "modelscope/ZhipuAI/GLM-5.2",
        "name": "ZhipuAI/GLM-5.2",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "GLM-5.2 (ModelScope)"
      },
      {
        "id": "modelscope/deepseek-ai/DeepSeek-V4-Pro",
        "name": "deepseek-ai/DeepSeek-V4-Pro",
        "providerId": "modelscope",
        "providerName": "ModelScope",
        "isKeyless": false,
        "description": "DeepSeek V4 Pro (ModelScope)"
      }
    ]
  },
  {
    "id": "moondream",
    "name": "Moondream",
    "tierLabel": " Monthly Free Credits",
    "category": "key_required",
    "signupUrl": "https://moondream.ai/c/cloud/api-keys",
    "keyHint": "Moondream API key",
    "baseUrl": "https://api.moondream.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "moondream/moondream3-preview",
        "name": "moondream3-preview",
        "providerId": "moondream",
        "providerName": "Moondream",
        "isKeyless": false,
        "description": "Moondream 3 Preview"
      },
      {
        "id": "moondream/moondream3.1-9B-A2B",
        "name": "moondream3.1-9B-A2B",
        "providerId": "moondream",
        "providerName": "Moondream",
        "isKeyless": false,
        "description": "Moondream 3.1 9B A2B"
      }
    ]
  },
  {
    "id": "nara",
    "name": "NaraRouter",
    "tierLabel": "Free Key · Multi-Provider",
    "category": "key_required",
    "signupUrl": "https://router.bynara.id",
    "keyHint": "NaraRouter API key",
    "baseUrl": "https://router.bynara.id/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "nara/agnes-2.5-flash",
        "name": "agnes-2.5-flash",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Agnes 2.5 Flash (NaraRouter)"
      },
      {
        "id": "nara/laguna-s-2.1",
        "name": "laguna-s-2.1",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Laguna S 2.1 (NaraRouter free)"
      },
      {
        "id": "nara/ling-3.0-flash-fin-free",
        "name": "ling-3.0-flash-fin-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Ling 3.0 Flash Free (OpenCode Zen)"
      },
      {
        "id": "nara/ling-3.0-flash-sante-free",
        "name": "ling-3.0-flash-sante-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Ling 3.0 Flash Sante (OpenRouter free)"
      },
      {
        "id": "nara/ling-3.0-flash-vl-free",
        "name": "ling-3.0-flash-vl-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Ling 3.0 Flash VL (OpenRouter)"
      },
      {
        "id": "nara/nemotron-3-super-free",
        "name": "nemotron-3-super-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Nemotron 3 Super (NavyAI)"
      },
      {
        "id": "nara/nemotron-3-ultra-free",
        "name": "nemotron-3-ultra-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra Free (OpenCode Zen)"
      },
      {
        "id": "nara/nemotron-3.5-lightning-free",
        "name": "nemotron-3.5-lightning-free",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning (free)"
      },
      {
        "id": "nara/nex-n2.5-pro",
        "name": "nex-n2.5-pro",
        "providerId": "nara",
        "providerName": "NaraRouter",
        "isKeyless": false,
        "description": "Nex-N2.5-Pro (OpenRouter)"
      }
    ]
  },
  {
    "id": "plugsky",
    "name": "Plugsky",
    "tierLabel": "Free Chat Aliases",
    "category": "key_required",
    "signupUrl": "https://plugsky.com/dashboard",
    "keyHint": "Plugsky API key",
    "baseUrl": "https://plugsky.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "plugsky/plugsky-lite",
        "name": "plugsky-lite",
        "providerId": "plugsky",
        "providerName": "Plugsky",
        "isKeyless": false,
        "description": "Plugsky Lite"
      },
      {
        "id": "plugsky/plugsky-micro",
        "name": "plugsky-micro",
        "providerId": "plugsky",
        "providerName": "Plugsky",
        "isKeyless": false,
        "description": "Plugsky Micro"
      }
    ]
  },
  {
    "id": "radeon",
    "name": "AMD Radeon Cloud",
    "tierLabel": "Free Shared Models",
    "category": "key_required",
    "signupUrl": "https://developer.amd.com.cn/radeon/tokenfactory",
    "keyHint": "Radeon TokenFactory key",
    "baseUrl": "https://developer.amd.com.cn/radeon/api/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "radeon/DeepSeek-V4-Flash",
        "name": "DeepSeek-V4-Flash",
        "providerId": "radeon",
        "providerName": "AMD Radeon Cloud",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash (AMD Radeon Cloud)"
      },
      {
        "id": "radeon/Qwen3.8-Flash-Next",
        "name": "Qwen3.8-Flash-Next",
        "providerId": "radeon",
        "providerName": "AMD Radeon Cloud",
        "isKeyless": false,
        "description": "Qwen3.8 Flash Next (AMD Radeon Cloud)"
      }
    ]
  },
  {
    "id": "requesty",
    "name": "Requesty",
    "tierLabel": "200 Free Requests/Day",
    "category": "key_required",
    "signupUrl": "https://www.requesty.ai",
    "keyHint": "Requesty API key",
    "baseUrl": "https://router.requesty.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "requesty/google/gemma-4-31b-it",
        "name": "google/gemma-4-31b-it",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Gemma 4 31B (Requesty)"
      },
      {
        "id": "requesty/mistral/leanstral-1-5",
        "name": "mistral/leanstral-1-5",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Leanstral 1.5 (Requesty)"
      },
      {
        "id": "requesty/nvidia/muse-glimmer-30b",
        "name": "nvidia/muse-glimmer-30b",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Muse Glimmer 30B (Requesty)"
      },
      {
        "id": "requesty/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "name": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Nemotron 3 Nano Omni Reasoning (Requesty)"
      },
      {
        "id": "requesty/nvidia/nemotron-3-ultra-550b-a55b",
        "name": "nvidia/nemotron-3-ultra-550b-a55b",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra 550B (Requesty)"
      },
      {
        "id": "requesty/nvidia/nemotron-3.5-lightning-30b-a3b",
        "name": "nvidia/nemotron-3.5-lightning-30b-a3b",
        "providerId": "requesty",
        "providerName": "Requesty",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning 30B (Requesty)"
      }
    ]
  },
  {
    "id": "router9",
    "name": "Router9",
    "tierLabel": "Shared Monthly Credits",
    "category": "key_required",
    "signupUrl": "https://www.router9.com",
    "keyHint": "Router9 API key",
    "baseUrl": "https://api.router9.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "router9/deepseek/deepseek-v4-flash",
        "name": "deepseek/deepseek-v4-flash",
        "providerId": "router9",
        "providerName": "Router9",
        "isKeyless": false,
        "description": "DeepSeek V4 Flash 0731 (Router9)"
      },
      {
        "id": "router9/deepseek/deepseek-v4-pro",
        "name": "deepseek/deepseek-v4-pro",
        "providerId": "router9",
        "providerName": "Router9",
        "isKeyless": false,
        "description": "DeepSeek V4 Pro (Router9)"
      },
      {
        "id": "router9/qwen/qwen3-235b-a22b-2507",
        "name": "qwen/qwen3-235b-a22b-2507",
        "providerId": "router9",
        "providerName": "Router9",
        "isKeyless": false,
        "description": "Qwen3 235B A22B Instruct 2507 (Router9)"
      },
      {
        "id": "router9/z-ai/glm-5.2",
        "name": "z-ai/glm-5.2",
        "providerId": "router9",
        "providerName": "Router9",
        "isKeyless": false,
        "description": "GLM 5.2 (Router9)"
      }
    ]
  },
  {
    "id": "routeway",
    "name": "Routeway",
    "tierLabel": "Free Key · :free Models",
    "category": "key_required",
    "signupUrl": "https://routeway.ai",
    "keyHint": "Routeway API key",
    "baseUrl": "https://api.routeway.ai/v1",
    "format": "openai",
    "customHeaders": {
      "User-Agent": "Mozilla/5.0 FreeLLMAPI/1.0"
    },
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "routeway/gemma-4-26b-a4b-it-chimerax:free",
        "name": "gemma-4-26b-a4b-it-chimerax:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT chimerax (Routeway free)"
      },
      {
        "id": "routeway/gemma-4-26b-a4b-it-darksoul:free",
        "name": "gemma-4-26b-a4b-it-darksoul:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT darksoul (Routeway free)"
      },
      {
        "id": "routeway/gemma-4-26b-a4b-it-luminous:free",
        "name": "gemma-4-26b-a4b-it-luminous:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT luminous (Routeway free)"
      },
      {
        "id": "routeway/gemma-4-26b-a4b-it-meromero:free",
        "name": "gemma-4-26b-a4b-it-meromero:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT meromero (Routeway free)"
      },
      {
        "id": "routeway/gemma-4-26b-a4b-it-moonlight:free",
        "name": "gemma-4-26b-a4b-it-moonlight:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT moonlight (Routeway free)"
      },
      {
        "id": "routeway/gemma-4-26b-a4b-it-musica:free",
        "name": "gemma-4-26b-a4b-it-musica:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Gemma 4 26B A4B IT musica (Routeway free)"
      },
      {
        "id": "routeway/muse-glimmer-30b:free",
        "name": "muse-glimmer-30b:free",
        "providerId": "routeway",
        "providerName": "Routeway",
        "isKeyless": false,
        "description": "Muse Glimmer 30B (Routeway free)"
      }
    ]
  },
  {
    "id": "sealion",
    "name": "SEA-LION",
    "tierLabel": "Free Key · Multimodal/SEA",
    "category": "key_required",
    "signupUrl": "https://sea-lion.ai",
    "keyHint": "SEA-LION API key",
    "baseUrl": "https://api.sea-lion.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "sealion/aisingapore/Gemma-SEA-LION-v4-27B-IT",
        "name": "aisingapore/Gemma-SEA-LION-v4-27B-IT",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "Gemma SEA-LION v4 27B (SEA-LION)"
      },
      {
        "id": "sealion/aisingapore/Llama-SEA-LION-v3-70B-IT",
        "name": "aisingapore/Llama-SEA-LION-v3-70B-IT",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "Llama SEA-LION v3 70B (SEA-LION)"
      },
      {
        "id": "sealion/aisingapore/Nemotron-SEA-LION-v4.8-120B-A12B",
        "name": "aisingapore/Nemotron-SEA-LION-v4.8-120B-A12B",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "Nemotron 3 Super 120B (NV)"
      },
      {
        "id": "sealion/aisingapore/Qwen-SEA-LION-v4-32B-IT",
        "name": "aisingapore/Qwen-SEA-LION-v4-32B-IT",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "Qwen SEA-LION v4 32B (SEA-LION)"
      },
      {
        "id": "sealion/aisingapore/Qwen-SEA-LION-v4.5-27B-IT",
        "name": "aisingapore/Qwen-SEA-LION-v4.5-27B-IT",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "Qwen SEA-LION v4.5 27B (SEA-LION)"
      },
      {
        "id": "sealion/aisingapore/SEA-Guard",
        "name": "aisingapore/SEA-Guard",
        "providerId": "sealion",
        "providerName": "SEA-LION",
        "isKeyless": false,
        "description": "SEA-Guard (SEA-LION)"
      }
    ]
  },
  {
    "id": "septor",
    "name": "Septor Labs",
    "tierLabel": "Daily Free Quota",
    "category": "key_required",
    "signupUrl": "https://septorlabs.com/dashboard",
    "keyHint": "Septor Labs API key",
    "baseUrl": "https://api.septorlabs.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "septor/gemma-4-31b-it-free",
        "name": "gemma-4-31b-it-free",
        "providerId": "septor",
        "providerName": "Septor Labs",
        "isKeyless": false,
        "description": "Gemma 4 31B IT (Septor Labs)"
      },
      {
        "id": "septor/hermes-3-llama-3.1-405b-free",
        "name": "hermes-3-llama-3.1-405b-free",
        "providerId": "septor",
        "providerName": "Septor Labs",
        "isKeyless": false,
        "description": "Hermes 3 Llama 3.1 405B (Septor Labs)"
      },
      {
        "id": "septor/minimax-m2.5-free",
        "name": "minimax-m2.5-free",
        "providerId": "septor",
        "providerName": "Septor Labs",
        "isKeyless": false,
        "description": "MiniMax M2.5 (Septor Labs)"
      },
      {
        "id": "septor/qwen3-coder-free",
        "name": "qwen3-coder-free",
        "providerId": "septor",
        "providerName": "Septor Labs",
        "isKeyless": false,
        "description": "Qwen3 Coder (Septor Labs)"
      },
      {
        "id": "septor/qwen3-next-80b-a3b-instruct-free",
        "name": "qwen3-next-80b-a3b-instruct-free",
        "providerId": "septor",
        "providerName": "Septor Labs",
        "isKeyless": false,
        "description": "Qwen3 Next 80B A3B Instruct (Septor Labs)"
      }
    ]
  },
  {
    "id": "simplellm",
    "name": "SimpleLLM",
    "tierLabel": "Hourly & Daily Free Quota",
    "category": "key_required",
    "signupUrl": "https://app.simplellm.eu",
    "keyHint": "SimpleLLM API key",
    "baseUrl": "https://api.simplellm.eu/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "simplellm/free-Llama-3.1-8B-Instruct",
        "name": "free-Llama-3.1-8B-Instruct",
        "providerId": "simplellm",
        "providerName": "SimpleLLM",
        "isKeyless": false,
        "description": "Llama 3.1 8B Free (SimpleLLM)"
      },
      {
        "id": "simplellm/free-gemma-4-E4B",
        "name": "free-gemma-4-E4B",
        "providerId": "simplellm",
        "providerName": "SimpleLLM",
        "isKeyless": false,
        "description": "Gemma E4B Free (SimpleLLM)"
      }
    ]
  },
  {
    "id": "speka",
    "name": "Speka",
    "tierLabel": " Monthly Free Credits",
    "category": "key_required",
    "signupUrl": "https://speka.me/dashboard/keys",
    "keyHint": "Speka API key",
    "baseUrl": "https://speka.me/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "speka/google/gemma-4-31b-it",
        "name": "google/gemma-4-31b-it",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "Gemma 4 31B IT (Speka)"
      },
      {
        "id": "speka/meta/muse-glimmer-30b",
        "name": "meta/muse-glimmer-30b",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "Muse Glimmer 30B (Speka)"
      },
      {
        "id": "speka/nvidia/nemotron-3-ultra-550b-a55b",
        "name": "nvidia/nemotron-3-ultra-550b-a55b",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "Nemotron 3 Ultra 550B (Speka)"
      },
      {
        "id": "speka/nvidia/nemotron-3.5-lightning-30b-a3b",
        "name": "nvidia/nemotron-3.5-lightning-30b-a3b",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "Nemotron 3.5 Lightning 30B (Speka)"
      },
      {
        "id": "speka/openai/gpt-oss-20b",
        "name": "openai/gpt-oss-20b",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "GPT-OSS 20B (Speka)"
      },
      {
        "id": "speka/poolside/laguna-xs-2.1",
        "name": "poolside/laguna-xs-2.1",
        "providerId": "speka",
        "providerName": "Speka",
        "isKeyless": false,
        "description": "Poolside Laguna XS 2.1 (Speka)"
      }
    ]
  },
  {
    "id": "typhoon",
    "name": "Typhoon",
    "tierLabel": "Free Research API",
    "category": "key_required",
    "signupUrl": "https://playground.opentyphoon.ai",
    "keyHint": "Typhoon API key",
    "baseUrl": "https://api.opentyphoon.ai/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "typhoon/typhoon-v2.5-30b-a3b-instruct",
        "name": "typhoon-v2.5-30b-a3b-instruct",
        "providerId": "typhoon",
        "providerName": "Typhoon",
        "isKeyless": false,
        "description": "Typhoon 2.5 30B A3B Instruct"
      }
    ]
  },
  {
    "id": "unorouter",
    "name": "UnoRouter",
    "tierLabel": "Free Tier :free Models",
    "category": "key_required",
    "signupUrl": "https://unorouter.com",
    "keyHint": "UnoRouter API key",
    "baseUrl": "https://api.unorouter.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "unorouter/glm-5.3-flash:free",
        "name": "glm-5.3-flash:free",
        "providerId": "unorouter",
        "providerName": "UnoRouter",
        "isKeyless": false,
        "description": "GLM 5.3 Flash (UnoRouter free)"
      },
      {
        "id": "unorouter/glm-5.3:free",
        "name": "glm-5.3:free",
        "providerId": "unorouter",
        "providerName": "UnoRouter",
        "isKeyless": false,
        "description": "GLM 5.3 (UnoRouter free)"
      }
    ]
  },
  {
    "id": "waterfall",
    "name": "Waterfall",
    "tierLabel": "Community Free Models",
    "category": "key_required",
    "signupUrl": "https://getwaterfall.org",
    "keyHint": "Waterfall API key",
    "baseUrl": "https://api.getwaterfall.org/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "waterfall/kimi-k3-nvidia-direct",
        "name": "kimi-k3-nvidia-direct",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "Kimi K3 NVIDIA Direct (Waterfall)"
      },
      {
        "id": "waterfall/laguna-s-2.1-free",
        "name": "laguna-s-2.1-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "laguna-s-2.1 (Waterfall)"
      },
      {
        "id": "waterfall/lfm-2.5-2.6b-free",
        "name": "lfm-2.5-2.6b-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "lfm-2.5-2.6b (Waterfall)"
      },
      {
        "id": "waterfall/ling-3.0-flash-sante-free",
        "name": "ling-3.0-flash-sante-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "ling-3.0-flash-sante (Waterfall)"
      },
      {
        "id": "waterfall/ling-3.0-flash-vl-free",
        "name": "ling-3.0-flash-vl-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "ling-3.0-flash-vl (Waterfall)"
      },
      {
        "id": "waterfall/nemotron-3-nano-omni-30b-a3b-reasoning-free",
        "name": "nemotron-3-nano-omni-30b-a3b-reasoning-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nemotron-3-nano-omni-30b-a3b-reasoning (Waterfall)"
      },
      {
        "id": "waterfall/nemotron-3-super-120b-a12b-free",
        "name": "nemotron-3-super-120b-a12b-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nemotron-3-super-120b-a12b (Waterfall)"
      },
      {
        "id": "waterfall/nemotron-3-super-120b-free",
        "name": "nemotron-3-super-120b-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nemotron-3-super-120b (Waterfall)"
      },
      {
        "id": "waterfall/nemotron-3.5-lightning-free",
        "name": "nemotron-3.5-lightning-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nemotron-3.5-lightning (Waterfall)"
      },
      {
        "id": "waterfall/nex-n2.5-mini-free",
        "name": "nex-n2.5-mini-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nex-n2.5-mini (Waterfall)"
      },
      {
        "id": "waterfall/nex-n2.5-pro-free",
        "name": "nex-n2.5-pro-free",
        "providerId": "waterfall",
        "providerName": "Waterfall",
        "isKeyless": false,
        "description": "nex-n2.5-pro (Waterfall)"
      }
    ]
  },
  {
    "id": "xkiro",
    "name": "xKiro",
    "tierLabel": "5M Free Tokens/Day",
    "category": "key_required",
    "signupUrl": "https://xkiro.com",
    "keyHint": "xKiro API key",
    "baseUrl": "https://api.xkiro.com/v1",
    "format": "openai",
    "keyEnvVar": "",
    "key": "",
    "isEnabled": false,
    "status": "not_configured",
    "latencyMs": 0,
    "models": [
      {
        "id": "xkiro/mistralai/codestral-2508",
        "name": "mistralai/codestral-2508",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Codestral (xKiro)"
      },
      {
        "id": "xkiro/mistralai/devstral-medium",
        "name": "mistralai/devstral-medium",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Devstral 2 (xKiro)"
      },
      {
        "id": "xkiro/mistralai/ministral-14b",
        "name": "mistralai/ministral-14b",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Ministral 3 14B (xKiro)"
      },
      {
        "id": "xkiro/mistralai/ministral-3b",
        "name": "mistralai/ministral-3b",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Ministral 3 3B (xKiro)"
      },
      {
        "id": "xkiro/mistralai/ministral-8b",
        "name": "mistralai/ministral-8b",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Ministral 3 8B (xKiro)"
      },
      {
        "id": "xkiro/mistralai/mistral-large-2512",
        "name": "mistralai/mistral-large-2512",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Mistral Large 3 (xKiro)"
      },
      {
        "id": "xkiro/mistralai/mistral-medium-3.5",
        "name": "mistralai/mistral-medium-3.5",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Mistral Medium 3.5 (xKiro)"
      },
      {
        "id": "xkiro/mistralai/mistral-small-2603",
        "name": "mistralai/mistral-small-2603",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Mistral Small 4 (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen-plus-2025-07-28:free",
        "name": "qwen/qwen-plus-2025-07-28:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen Plus 2025-07-28 (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3-coder-plus:free",
        "name": "qwen/qwen3-coder-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3 Coder Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3-max:free",
        "name": "qwen/qwen3-max:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3 Max (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3-omni-flash:free",
        "name": "qwen/qwen3-omni-flash:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3 Omni Flash (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3-vl-plus:free",
        "name": "qwen/qwen3-vl-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3 VL Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.5-397b-a17b:free",
        "name": "qwen/qwen3.5-397b-a17b:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.5 397B A17B (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.5-flash:free",
        "name": "qwen/qwen3.5-flash:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.5 Flash (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.5-omni-flash:free",
        "name": "qwen/qwen3.5-omni-flash:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.5 Omni Flash (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.5-omni-plus:free",
        "name": "qwen/qwen3.5-omni-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.5 Omni Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.5-plus:free",
        "name": "qwen/qwen3.5-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.5 Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.6-27b:free",
        "name": "qwen/qwen3.6-27b:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.6 27B (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.6-35b-a3b:free",
        "name": "qwen/qwen3.6-35b-a3b:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.6 35B A3B (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.6-max-preview:free",
        "name": "qwen/qwen3.6-max-preview:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.6 Max Preview (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.6-plus:free",
        "name": "qwen/qwen3.6-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.6 Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.7-flash:free",
        "name": "qwen/qwen3.7-flash:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.7 Flash (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.7-max:free",
        "name": "qwen/qwen3.7-max:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.7 Max (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.7-plus:free",
        "name": "qwen/qwen3.7-plus:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.7 Plus (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.8-max:free",
        "name": "qwen/qwen3.8-max:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.8 Max (xKiro)"
      },
      {
        "id": "xkiro/qwen/qwen3.8-omni-flash:free",
        "name": "qwen/qwen3.8-omni-flash:free",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "Qwen3.8 Omni Flash (xKiro)"
      },
      {
        "id": "xkiro/sensenova/sensenova-6.8-flash-lite",
        "name": "sensenova/sensenova-6.8-flash-lite",
        "providerId": "xkiro",
        "providerName": "xKiro",
        "isKeyless": false,
        "description": "SenseNova 6.8 Flash-Lite (xKiro)"
      }
    ]
  }
];
