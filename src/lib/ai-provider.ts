const DEFAULT_GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Resolves AI chat-completions endpoint, auth headers, and provider metadata from env.
 */
export function getAiProviderConfig(appTitle: string) {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const apiKey = groqKey || openRouterKey || "";
  const isGroq = Boolean(groqKey || apiKey.startsWith("gsk_"));

  const url =
    process.env.AI_API_URL?.trim() ||
    (isGroq ? DEFAULT_GROQ_URL : DEFAULT_OPENROUTER_URL);

  const isOpenRouter = url.includes("openrouter.ai");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  if (isOpenRouter) {
    headers["HTTP-Referer"] = "https://blank-page-v1.vercel.app/";
    headers["X-Title"] = appTitle;
  }

  return {
    apiKey,
    url,
    headers,
    isGroq,
    providerName: isOpenRouter ? "OpenRouter" : "Groq",
  };
}
