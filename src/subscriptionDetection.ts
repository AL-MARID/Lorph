export type SubscriptionErrorKind =
  | "subscription_required"
  | "invalid_api_key"
  | "other";

export type SubscriptionProviderBrand = "ollama" | "gemini" | "provider";

const STOP_WORDS = new Set([
  "a", "an", "and", "after", "again", "all", "another", "any", "as", "at",
  "be", "before", "between", "but", "by", "can", "could", "different", "do",
  "each", "else", "few", "for", "from", "get", "have", "here", "hour", "hours",
  "if", "in", "instead", "into", "is", "it", "later", "less", "like", "many",
  "may", "minute", "minutes", "mode", "model", "models", "more", "most", "much",
  "must", "need", "new", "next", "no", "not", "now", "of", "on", "one", "only",
  "or", "other", "our", "out", "please", "provider", "providers", "retry",
  "second", "seconds", "see", "some", "soon", "switch", "than", "that", "the",
  "their", "them", "then", "there", "these", "they", "this", "those", "time",
  "to", "today", "tomorrow", "try", "until", "up", "use", "using", "wait",
  "when", "where", "which", "while", "with", "would", "you", "your"
]);

function isValidSuggestedModelSlug(candidate: string): boolean {
  const clean = candidate.replace(/[,.)("';:]+$/, '').trim();
  if (!clean || clean.length < 3) return false;
  const lower = clean.toLowerCase();
  if (STOP_WORDS.has(lower)) return false;
  if (/^\d+$/.test(clean)) return false;
  const hasSlugStructure = /[-:./\d]/.test(clean);
  const knownFamily = /^(gpt|llama|gemma|gemini|qwen|deepseek|mistral|mixtral|claude|phi|nemotron|kimi|glm|command|aya|codestral|devstral|minimax|ernie|agnes|typhoon)/i.test(clean);
  return hasSlugStructure || knownFamily;
}

export function detectSubscriptionProvider(error: unknown, currentModelId = ""): SubscriptionProviderBrand {
  const msg = (error instanceof Error ? error.message : String(error ?? "")).toLowerCase();
  const model = (currentModelId || "").toLowerCase();

  if (
    msg.includes("ollama") ||
    msg.includes("ollama.com/plans") ||
    msg.includes("add usage credits") ||
    model.includes("-cloud") ||
    (!model.includes("/") && (model.includes(":") || model.includes("ollama")))
  ) {
    return "ollama";
  }

  if (
    msg.includes("aistudio.google.com") ||
    msg.includes("generativelanguage.googleapis.com") ||
    msg.includes("ai.google.dev") ||
    msg.includes("billing details") ||
    model.startsWith("gemini/") ||
    model.startsWith("google/") ||
    model.startsWith("gemini-") ||
    model.startsWith("gemma-")
  ) {
    return "gemini";
  }

  return "provider";
}

function isOllamaOrGeminiScope(message: string, modelId = ""): boolean {
  const model = (modelId || "").trim().toLowerCase();
  const isExplicitOllamaMsg =
    message.includes("ollama.com/plans") ||
    message.includes("add usage credits or subscribe") ||
    message.includes("invalid or missing ollama cloud");
  const isExplicitGeminiMsg =
    message.includes("aistudio.google.com") ||
    message.includes("generativelanguage.googleapis.com") ||
    message.includes("ai.google.dev");

  if (isExplicitOllamaMsg || isExplicitGeminiMsg) {
    return true;
  }

  // When a modelId from another provider (e.g. ovh/, pollinations/, groq/, kilo/, openrouter/) is active, never show subscription modal
  if (model) {
    if (
      model.startsWith("gemini/") ||
      model.startsWith("google/") ||
      model.startsWith("gemini-") ||
      model.startsWith("gemma-") ||
      model.includes("-cloud") ||
      model.includes("ollama") ||
      (!model.includes("/") && model.includes(":"))
    ) {
      return true;
    }
    return false;
  }

  return message.includes("ollama") || message.includes("gemini");
}

/**
 * Detects whether an error message indicates an invalid/missing API key,
 * a subscription/plan/billing upgrade error (strictly for Ollama plans or Google Gemini AI Studio quota/plan),
 * or another error.
 */
export function detectSubscriptionError(
  error: unknown,
  modelId = ""
): SubscriptionErrorKind {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error ?? "").toLowerCase();

  if (isOllamaOrGeminiScope(message, modelId)) {
    const isTransientCooldown =
      (message.includes("daily token quota exceeded") ||
        message.includes("retry after") ||
        message.includes("tokens per minute") ||
        message.includes("requests per minute")) &&
      !message.includes("plan and billing") &&
      !message.includes("aistudio.google.com") &&
      !message.includes("ollama.com/plans");

    const isOllamaOrGeminiBillingUpgrade =
      message.includes("add usage credits") ||
      message.includes("usage credits") ||
      message.includes("ollama.com/plans") ||
      message.includes("requires a subscription") ||
      message.includes("upgrade for access") ||
      message.includes("subscription") ||
      /\bsubscribe\b/.test(message) ||
      message.includes("payment required") ||
      message.includes("insufficient_quota") ||
      message.includes("insufficient quota") ||
      message.includes("insufficient balance") ||
      message.includes("exceeded your current quota") ||
      message.includes("check your plan and billing") ||
      message.includes("billing details") ||
      message.includes("402") ||
      message.includes("retired") ||
      message.includes("free plan") ||
      (!isTransientCooldown && message.includes("limit exceeded"));

    if (isOllamaOrGeminiBillingUpgrade) {
      return "subscription_required";
    }
  }

  if (
    /invalid(?:\s+or\s+missing)?[\w\s]*api\s*key/i.test(message) ||
    message.includes("missing required fields") ||
    message.includes("apikey=false")
  ) {
    return "invalid_api_key";
  }

  return "other";
}

/**
 * Parses out all suggested alternative models mentioned in an error message.
 * Uses strict word boundaries and model-identifier validation so prose like
 * "Retry after 3599 seconds" never yields "after".
 */
export function extractSuggestedModels(error: unknown): string[] {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const found: string[] = [];

  const regex = /\b(?:try|suggest(?:ed)?|switch to|use)\s+([a-zA-Z0-9_\-\.\/:]+(?:-cloud)?)/gi;
  let match;
  while ((match = regex.exec(raw)) !== null) {
    if (match[1]) {
      const clean = match[1].replace(/[,.)("';:]+$/, '').trim();
      if (clean && isValidSuggestedModelSlug(clean) && !found.includes(clean)) {
        found.push(clean);
      }
    }
  }

  const modelPattern = /\b([a-zA-Z0-9_\-]+:[a-zA-Z0-9_\.\-]+(?:-cloud)?)\b/g;
  while ((match = modelPattern.exec(raw)) !== null) {
    if (match[1]) {
      const clean = match[1].replace(/[,.)("';:]+$/, '').trim();
      const lowerRaw = raw.toLowerCase();
      const lowerClean = clean.toLowerCase();
      const isRetired = lowerRaw.includes(`${lowerClean} was retired`) || lowerRaw.includes(`${lowerClean} is retired`);
      if (clean && isValidSuggestedModelSlug(clean) && !found.includes(clean) && !isRetired) {
        found.push(clean);
      }
    }
  }

  // Built-in Google Gemini free-tier fallback suggestions when Pro/Preview quota requires billing upgrade
  const lower = raw.toLowerCase();
  if (
    (lower.includes("exceeded your current quota") || lower.includes("plan and billing") || lower.includes("aistudio.google.com")) &&
    found.length === 0
  ) {
    return ["gemini/gemini-2.5-flash", "gemini/gemma-4-26b-a4b-it", "gemini/gemma-4-31b-it"];
  }

  return found;
}

export function extractSuggestedModel(error: unknown): string | null {
  const models = extractSuggestedModels(error);
  return models.length > 0 ? models[0] : null;
}

/**
 * Filters suggested models to only return models that the user has NOT already added to their model list.
 */
export function getUnaddedSuggestedModels(error: unknown, existingModelIds: string[]): string[] {
  const allSuggested = extractSuggestedModels(error);
  const normalizedExisting = new Set(existingModelIds.map(id => id.toLowerCase().trim()));
  return allSuggested.filter(modelId => !normalizedExisting.has(modelId.toLowerCase().trim()));
}
