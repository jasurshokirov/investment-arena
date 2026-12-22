export type AiResult = {
  model: string;
  content: string;
};

export function aiConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim() || process.env.OLLAMA_BASE_URL?.trim());
}

export async function completeJson(system: string, user: string): Promise<AiResult | null> {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey) {
    return callChat({
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: openRouterKey,
      model: process.env.OPENROUTER_MODEL?.trim() || "openrouter/free",
      system,
      user,
      extraHeaders: {
        "HTTP-Referer": "https://cursor.com",
        "X-OpenRouter-Title": "AI Investment Arena",
      },
    });
  }

  const ollama = process.env.OLLAMA_BASE_URL?.trim();
  if (ollama) {
    return callChat({
      url: `${ollama.replace(/\/$/, "")}/v1/chat/completions`,
      apiKey: process.env.OLLAMA_API_KEY?.trim() || "ollama",
      model: process.env.OLLAMA_MODEL?.trim() || "llama3.1",
      system,
      user,
    });
  }

  return null;
}

async function callChat(input: {
  url: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  extraHeaders?: Record<string, string>;
}): Promise<AiResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(input.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
        ...input.extraHeaders,
      },
      body: JSON.stringify({
        model: input.model,
        temperature: 0.4,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error(`AI provider request failed with status ${response.status}`);
      return null;
    }
    const payload = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;
    return { model: payload.model || input.model, content };
  } catch (error) {
    const message = error instanceof Error ? error.name : "unknown";
    console.error(`AI provider request failed: ${message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : trimmed;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in model output");
  return JSON.parse(raw.slice(start, end + 1));
}
