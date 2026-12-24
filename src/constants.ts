import { Model, ApiConfig } from './types';

export const API_CONFIG: ApiConfig = {
  endpoint: '/api/chat',
  apiKey: '', // API key is handled securely on the backend
};

export const AVAILABLE_MODELS: Model[] = [
  { id: 'deepseek-v3.1:671b-cloud', name: 'deepseek-v3.1:671b-cloud [Ollama Cloud]' },
  { id: 'gpt-oss:20b-cloud', name: 'gpt-oss:20b-cloud [Ollama Cloud]' },
  { id: 'gpt-oss:120b-cloud', name: 'gpt-oss:120b-cloud [Ollama Cloud]' },
  { id: 'kimi-k2:1t-cloud', name: 'kimi-k2:1t-cloud [Ollama Cloud]' },
  { id: 'qwen3-coder:480b-cloud', name: 'qwen3-coder:480b-cloud [Ollama Cloud]' },
  { id: 'glm-4.6:cloud', name: 'glm-4.6:cloud [Ollama Cloud]' },
  { id: 'minimax-m2:cloud', name: 'minimax-m2:cloud [Ollama Cloud]' },
  { id: 'mistral-large-3:675b-cloud', name: 'mistral-large-3:675b-cloud [Ollama Cloud]' },
  { id: 'glm-4.7:cloud', name: 'glm-4.7:cloud [Ollama Cloud]' }
];

export const DEFAULT_MODEL = AVAILABLE_MODELS[0].id;

