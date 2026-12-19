import "server-only";
import { GoogleGenAI, type Content, type GenerateContentResponse, type Part } from "@google/genai";
import { maskPII } from "./pii";

/* ---------- Provider-neutral types (the bot engine only depends on these) ---------- */

export interface LLMFunctionCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export type LLMPart =
  | { text: string; thought?: boolean; thoughtSignature?: string }
  | { functionCall: LLMFunctionCall; thoughtSignature?: string }
  | { functionResponse: { id?: string; name: string; response: Record<string, unknown> } }
  | { inlineData: { mimeType: string; data: string } };

export interface LLMMessage {
  role: "user" | "model";
  parts: LLMPart[];
}

export interface LLMToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LLMRequest {
  system: string;
  messages: LLMMessage[];
  tools?: LLMToolDeclaration[];
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface LLMUsage {
  input: number;
  output: number;
  total: number;
}

export interface LLMTurn {
  text: string;
  calls: LLMFunctionCall[];
  /** Model parts exactly as returned (keeps thought signatures for the next request). */
  parts: LLMPart[];
  usage: LLMUsage;
}

export interface LLM {
  readonly name: string;
  generate(req: LLMRequest, onText?: (delta: string) => void): Promise<LLMTurn>;
  transcribe?(
    audio: { mimeType: string; data: string },
    hint?: string,
  ): Promise<{ text: string; language?: string; usage: LLMUsage }>;
}

export class LLMUnavailableError extends Error {
  constructor(
    message: string,
    public reason: "no_key" | "timeout" | "error" | "budget",
  ) {
    super(message);
    this.name = "LLMUnavailableError";
  }
}

/* ---------- Gemini implementation ---------- */

const DEFAULT_TIMEOUT_MS = 20_000;

function toGeminiPart(p: LLMPart): Part {
  if ("functionCall" in p)
    return {
      functionCall: { id: p.functionCall.id, name: p.functionCall.name, args: p.functionCall.args },
      thoughtSignature: p.thoughtSignature,
    };
  if ("functionResponse" in p)
    return {
      functionResponse: {
        id: p.functionResponse.id,
        name: p.functionResponse.name,
        response: p.functionResponse.response,
      },
    };
  if ("inlineData" in p) return { inlineData: p.inlineData };
  return { text: p.text, thought: p.thought, thoughtSignature: p.thoughtSignature };
}

function fromGeminiPart(p: Part): LLMPart | null {
  if (p.functionCall?.name)
    return {
      functionCall: {
        id: p.functionCall.id,
        name: p.functionCall.name,
        args: (p.functionCall.args ?? {}) as Record<string, unknown>,
      },
      thoughtSignature: p.thoughtSignature,
    };
  if (typeof p.text === "string")
    return { text: p.text, thought: p.thought, thoughtSignature: p.thoughtSignature };
  return null;
}

const usageOf = (r?: GenerateContentResponse): LLMUsage => {
  const u = r?.usageMetadata;
  const input = u?.promptTokenCount ?? 0;
  const output = (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0);
  return { input, output, total: u?.totalTokenCount ?? input + output };
};

/** Merges streamed parts: consecutive text chunks are joined, everything else kept in order. */
function pushPart(parts: LLMPart[], p: LLMPart) {
  const last = parts[parts.length - 1];
  if (
    last &&
    "text" in last &&
    "text" in p &&
    !!last.thought === !!p.thought &&
    !p.thoughtSignature
  ) {
    last.text += p.text;
    return;
  }
  parts.push({ ...p });
}

export class GeminiLLM implements LLM {
  readonly name: string;
  private client: GoogleGenAI;

  constructor(
    apiKey: string,
    private model = process.env.GEMINI_MODEL || "gemini-flash-latest",
    private timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS),
  ) {
    this.client = new GoogleGenAI({ apiKey });
    this.name = model;
  }

  private async once(req: LLMRequest, onText?: (d: string) => void): Promise<LLMTurn> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    const onAbort = () => ctrl.abort();
    req.signal?.addEventListener("abort", onAbort);
    try {
      const pii = maskPII();
      const maskPart = (p: LLMPart): LLMPart =>
        "functionCall" in p
          ? { ...p, functionCall: { ...p.functionCall, args: pii.maskDeep(p.functionCall.args) } }
          : "functionResponse" in p
            ? {
                functionResponse: {
                  ...p.functionResponse,
                  response: pii.maskDeep(p.functionResponse.response),
                },
              }
            : "text" in p && !p.thought && !p.thoughtSignature
              ? { ...p, text: pii.mask(p.text) }
              : p;
      const contents: Content[] = req.messages.map((m) => ({
        role: m.role,
        parts: m.parts.map((p) => toGeminiPart(maskPart(p))),
      }));
      const stream = await this.client.models.generateContentStream({
        model: this.model,
        contents,
        config: {
          abortSignal: ctrl.signal,
          systemInstruction: req.system,
          temperature: req.temperature ?? 0.4,
          maxOutputTokens: req.maxOutputTokens ?? 1024,
          tools: req.tools?.length
            ? [
                {
                  functionDeclarations: req.tools.map((t) => ({
                    name: t.name,
                    description: t.description,
                    parametersJsonSchema: t.parameters,
                  })),
                },
              ]
            : undefined,
        },
      });
      const parts: LLMPart[] = [];
      let last: GenerateContentResponse | undefined;
      for await (const chunk of stream) {
        if (ctrl.signal.aborted) throw new LLMUnavailableError("Gemini timed out", "timeout");
        last = chunk;
        for (const raw of chunk.candidates?.[0]?.content?.parts ?? []) {
          const p = fromGeminiPart(raw);
          if (!p) continue;
          // ponytail: a token split across two stream chunks stays masked; buffer deltas if the model starts echoing contact details
          if ("text" in p && !p.thoughtSignature) p.text = pii.unmask(p.text);
          if ("functionCall" in p) p.functionCall.args = pii.unmaskDeep(p.functionCall.args);
          if ("text" in p && !p.thought && p.text) onText?.(p.text);
          pushPart(parts, p);
        }
      }
      const text = parts
        .filter((p): p is { text: string } => "text" in p && !(p as { thought?: boolean }).thought)
        .map((p) => p.text)
        .join("");
      const calls = parts
        .filter((p): p is { functionCall: LLMFunctionCall } => "functionCall" in p)
        .map((p) => p.functionCall);
      return { text, calls, parts, usage: usageOf(last) };
    } catch (e) {
      if (e instanceof LLMUnavailableError) throw e;
      if (ctrl.signal.aborted) throw new LLMUnavailableError("Gemini timed out", "timeout");
      throw new LLMUnavailableError(
        `Gemini request failed: ${e instanceof Error ? e.message.slice(0, 160) : "unknown"}`,
        "error",
      );
    } finally {
      clearTimeout(timer);
      req.signal?.removeEventListener("abort", onAbort);
    }
  }

  /** Retries once, but only if nothing was streamed to the user yet. */
  async generate(req: LLMRequest, onText?: (d: string) => void): Promise<LLMTurn> {
    let streamed = false;
    const relay = (d: string) => {
      streamed = true;
      onText?.(d);
    };
    try {
      return await this.once(req, relay);
    } catch (e) {
      if (streamed || req.signal?.aborted) throw e;
      return this.once(req, relay);
    }
  }

  async transcribe(audio: { mimeType: string; data: string }, hint?: string) {
    const turn = await this.generate({
      system:
        "You transcribe short voice notes sent to a cinema booking assistant in India. Speakers use Gujarati, Hindi, English or a mix. " +
        "Write exactly what was said in the script the speaker would type: Gujarati script for Gujarati, Devanagari for Hindi, Latin for English. " +
        'For mixed Hinglish or Gujlish speech, use Latin script. Reply ONLY with JSON: {"text": string, "language": "en"|"hi"|"gu"|"hinglish"|"gujlish"}.',
      messages: [
        {
          role: "user",
          parts: [{ inlineData: audio }, { text: hint ? `Context: ${hint}` : "Transcribe." }],
        },
      ],
      temperature: 0,
      maxOutputTokens: 512,
    });
    const m = turn.text.match(/\{[\s\S]*\}/);
    try {
      const j = JSON.parse(m?.[0] ?? "{}") as { text?: string; language?: string };
      return { text: (j.text ?? "").trim(), language: j.language, usage: turn.usage };
    } catch {
      return { text: turn.text.trim(), usage: turn.usage };
    }
  }
}

/* ---------- Registry (tests inject a fake) ---------- */

const g = globalThis as unknown as {
  __intervalLLM?: LLM | null;
  __intervalLLMOverride?: LLM | null;
};

export function getLLM(): LLM | null {
  if (g.__intervalLLMOverride !== undefined) return g.__intervalLLMOverride;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  return (g.__intervalLLM ??= new GeminiLLM(key));
}

/** Test hook: pass an LLM to force it, `null` to simulate "no key", or `undefined` to reset. */
export function setLLMForTesting(llm: LLM | null | undefined) {
  g.__intervalLLMOverride = llm;
}
