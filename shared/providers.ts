export type ProviderPreset = {
  id: string;
  label: string;
  endpoint: string;
  model: string;
  local: boolean;
};

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: "openai", label: "OpenAI", endpoint: "https://api.openai.com/v1", model: "gpt-4o", local: false },
  { id: "deepseek", label: "DeepSeek", endpoint: "https://api.deepseek.com/v1", model: "deepseek-chat", local: false },
  {
    id: "dashscope",
    label: "通义千问",
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
    local: false,
  },
  { id: "moonshot", label: "Kimi", endpoint: "https://api.moonshot.cn/v1", model: "moonshot-v1-128k", local: false },
  { id: "zhipu", label: "智谱", endpoint: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash", local: false },
  {
    id: "siliconflow",
    label: "硅基流动",
    endpoint: "https://api.siliconflow.cn/v1",
    model: "deepseek-ai/DeepSeek-V3",
    local: false,
  },
  { id: "ollama", label: "Ollama 本机", endpoint: "http://127.0.0.1:11434/v1", model: "qwen2.5", local: true },
  { id: "custom", label: "自定义", endpoint: "", model: "", local: false },
];

export function presetById(id: string): ProviderPreset {
  return PROVIDER_PRESETS.find((item) => item.id === id) ?? PROVIDER_PRESETS[PROVIDER_PRESETS.length - 1];
}

export function providerLabel(id: string): string {
  return presetById(id).label;
}

export function isLocalEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint.trim());
    return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]" || url.hostname === "::1";
  } catch {
    return false;
  }
}

export function validateEndpoint(endpoint: string): string | null {
  let url: URL;
  try {
    url = new URL(endpoint.trim());
  } catch {
    return "接口地址需要是完整的 URL，例如 https://api.deepseek.com/v1";
  }
  if (url.protocol === "https:") return null;
  if (url.protocol === "http:" && isLocalEndpoint(url.toString())) return null;
  return "线上接口请用 https。只有本机模型可以用 http://127.0.0.1";
}

export function chatCompletionsUrl(endpoint: string): string {
  const base = endpoint.trim().replace(/\/+$/, "");
  if (base.endsWith("/chat/completions")) return base;
  return `${base}/chat/completions`;
}

export function maskSecret(secret: string): string {
  const value = secret.trim();
  if (!value) return "";
  if (value.length < 8) return "••••••••";
  return `••••••••${value.slice(-4)}`;
}

export function redactSecrets(text: string, secrets: string[]): string {
  let output = text;
  for (const secret of secrets) {
    const value = secret.trim();
    if (value.length < 6) continue;
    output = output.split(value).join("••••");
  }
  return output;
}

export function profileReady(input: { endpoint: string; model: string; apiKey: string }): string | null {
  if (!input.model.trim()) return "请填写模型名。";
  const endpointError = validateEndpoint(input.endpoint);
  if (endpointError) return endpointError;
  if (!isLocalEndpoint(input.endpoint) && !input.apiKey.trim()) {
    return "生成需要这个服务商的 API 密钥。密钥只保存在这台电脑上，不会放进安装包。";
  }
  return null;
}

export function clampTemperature(value: number): number {
  if (!Number.isFinite(value)) return 0.7;
  return Math.min(1.5, Math.max(0, value));
}
