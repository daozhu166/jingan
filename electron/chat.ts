import { chatCompletionsUrl, redactSecrets } from "../shared/providers";

type Message = { role: "system" | "user" | "assistant"; content: string };

export async function completeChat(options: {
  endpoint: string;
  apiKey: string;
  model: string;
  temperature: number;
  messages: Message[];
  signal: AbortSignal;
  onDelta?: (text: string) => void;
}): Promise<string> {
  const first = await requestChat(options, true, true);
  if (first.ok) return first.text;
  if (first.status === 400) {
    const second = await requestChat(options, false, false);
    if (second.ok) return second.text;
    throw new Error(second.message);
  }
  throw new Error(first.message);
}

async function requestChat(
  options: {
    endpoint: string;
    apiKey: string;
    model: string;
    temperature: number;
    messages: Message[];
    signal: AbortSignal;
    onDelta?: (text: string) => void;
  },
  stream: boolean,
  sendMaxTokens: boolean,
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  let response: Response;
  try {
    response = await fetch(chatCompletionsUrl(options.endpoint), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        temperature: options.temperature,
        stream,
        ...(sendMaxTokens ? { max_tokens: 6000 } : {}),
        messages: options.messages,
      }),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal.aborted) throw new Error(abortMessage(options.signal));
    throw new Error(`没有连上模型接口。${error instanceof Error ? error.message : ""}`.trim());
  }
  if (!response.ok) {
    const detail = redactSecrets(await response.text(), [options.apiKey]).slice(0, 280);
    return { ok: false, status: response.status, message: httpMessage(response.status, detail) };
  }
  const contentType = response.headers.get("content-type") || "";
  const text = contentType.includes("application/json")
    ? await readJson(response, options.apiKey)
    : await readStream(response, options.onDelta, options.apiKey);
  if (!text.trim()) throw new Error("模型没有返回文字。");
  return { ok: true, text };
}

function httpMessage(status: number, detail: string): string {
  if (status === 401 || status === 403) return "密钥被拒绝，或这个接口没有权限。密钥不会显示在这里。";
  if (status === 404) return "接口地址可能不对。OpenAI 兼容接口一般以 /v1 结尾。";
  if (status === 429) return "服务商限流了，等一会儿再试。";
  return `模型接口返回 ${status}。${detail}`.trim();
}

async function readJson(response: Response, apiKey: string): Promise<string> {
  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    error?: { message?: string };
  };
  if (json.error?.message) throw new Error(redactSecrets(json.error.message, [apiKey]));
  return json.choices?.[0]?.message?.content ?? "";
}

async function readStream(response: Response, onDelta: ((text: string) => void) | undefined, apiKey: string): Promise<string> {
  if (!response.body) return readJson(response, apiKey);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const json = JSON.parse(data) as {
          choices?: { delta?: { content?: string }; message?: { content?: string } }[];
        };
        const delta = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content ?? "";
        if (delta) {
          full += delta;
          onDelta?.(full);
        }
      } catch {
        /* keep reading */
      }
    }
  }
  return full;
}

function abortMessage(signal: AbortSignal): string {
  const reason = signal.reason;
  if (reason === "timeout") return "模型太久没有返回。";
  return "已停止。";
}

export function generationSignal(parent: AbortSignal): { signal: AbortSignal; cancelTimer: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), 180_000);
  const onParent = () => controller.abort(parent.reason);
  if (parent.aborted) controller.abort(parent.reason);
  else parent.addEventListener("abort", onParent, { once: true });
  return {
    signal: controller.signal,
    cancelTimer: () => {
      clearTimeout(timer);
      parent.removeEventListener("abort", onParent);
    },
  };
}
