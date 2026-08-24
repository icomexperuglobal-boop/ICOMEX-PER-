// ============================================================================
// Cliente de IA (compatible con la API de DeepSeek / OpenAI Chat Completions)
//
// Diseño deliberado:
// - Nunca se hardcodea la clave: se lee de la variable de entorno
//   DEEPSEEK_API_KEY (archivo .env, nunca versionado en git).
// - Todas las funciones que usan esto son de asistencia, no de decisión: el
//   texto que devuelve la IA se muestra al revisor como sugerencia, y solo se
//   guarda en las tablas reales (screening1_decisions, quality_responses,
//   extraction_values, etc.) cuando el revisor lo confirma explícitamente.
// - Cada sugerencia se registra también en la tabla ai_suggestions para que
//   quede trazable qué propuso la IA y cuándo, aunque el revisor decida no
//   usarla.
// ============================================================================

export interface AiMessage {
  role: "system" | "user";
  content: string;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "No hay una clave de IA configurada. Añade DEEPSEEK_API_KEY en el archivo .env de la raíz del proyecto y reinicia `npm run dev`."
    );
    this.name = "AiNotConfiguredError";
  }
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.DEEPSEEK_API_KEY);
}

/**
 * Llama a la API de chat de DeepSeek (compatible con el formato de OpenAI).
 * Lanza un error con un mensaje entendible por un usuario no técnico si algo
 * falla, en vez de dejar pasar un error crudo de red/HTTP.
 */
export async function callAi(
  messages: AiMessage[],
  opts?: { json?: boolean; maxTokens?: number; temperature?: number }
): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new AiNotConfiguredError();

  const baseUrl = process.env.DEEPSEEK_API_URL || "https://api.deepseek.com/chat/completions";
  const model = process.env.DEEPSEEK_MODEL || "deepseek-chat";

  let res: Response;
  try {
    res = await fetch(baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts?.temperature ?? 0.2,
        max_tokens: opts?.maxTokens ?? 700,
        ...(opts?.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
  } catch (err: any) {
    throw new Error(
      `No se pudo conectar con la API de IA (${baseUrl}). Revisa tu conexión a internet. Detalle técnico: ${err?.message ?? err}`
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new Error("La clave de IA (DEEPSEEK_API_KEY) fue rechazada por el proveedor (401/403). Verifica que esté copiada completa y sea válida.");
    }
    if (res.status === 429) {
      throw new Error("El proveedor de IA respondió 'demasiadas solicitudes' (429). Espera un momento y vuelve a intentar.");
    }
    throw new Error(`La API de IA respondió con error ${res.status}: ${errText.slice(0, 300)}`);
  }

  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new Error("La API de IA devolvió una respuesta que no se pudo interpretar como JSON.");
  }

  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("La API de IA devolvió una respuesta vacía.");
  }
  return content;
}

/** Parsea JSON tolerando que el modelo lo envuelva en ```json ... ``` */
export function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    const cleaned = text
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "");
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export function currentAiModel(): string {
  return process.env.DEEPSEEK_MODEL || "deepseek-chat";
}
