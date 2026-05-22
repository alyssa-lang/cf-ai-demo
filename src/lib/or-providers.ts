/**
 * OpenRouter 上游 provider → 已知数据中心位置
 * 数据来源：各 provider 官网公布的 region / 推断 · 用于 Edge tab 距离估算
 * 不精确（OR Provider Routing 每次可能命中不同 region），仅作 demo 可视化
 */

export interface ProviderLocation {
  lat: number;
  lon: number;
  datacenter: string;
}

export const OR_PROVIDERS: Record<string, ProviderLocation> = {
  Novita:      { lat: 38.0,  lon: -78.5,    datacenter: "US-Virginia" },
  Crucible:    { lat: 40.0,  lon: -74.0,    datacenter: "US-East" },
  Together:    { lat: 40.7,  lon: -74.2,    datacenter: "US-East-NJ" },
  Fireworks:   { lat: 37.4,  lon: -122.0,   datacenter: "US-West-CA" },
  Groq:        { lat: 40.0,  lon: -74.0,    datacenter: "US-East" },
  DeepSeek:    { lat: 30.27, lon: 120.15,   datacenter: "China-Hangzhou" },
  Anthropic:   { lat: 40.0,  lon: -100.0,   datacenter: "US-Multi" },
  OpenAI:      { lat: 40.0,  lon: -74.0,    datacenter: "US-East" },
  Mistral:     { lat: 48.85, lon: 2.35,     datacenter: "France-Paris" },
  Hyperbolic:  { lat: 40.0,  lon: -100.0,   datacenter: "US" },
  Lepton:      { lat: 40.0,  lon: -100.0,   datacenter: "US" },
  AkashML:     { lat: 39.0,  lon: -95.0,    datacenter: "US (decentralized)" },
  DeepInfra:   { lat: 41.0,  lon: -74.0,    datacenter: "US-East" },
  Parasail:    { lat: 40.0,  lon: -74.0,    datacenter: "US-East" },
  Inceptron:   { lat: 39.0,  lon: -95.0,    datacenter: "US" },
  Xiaomi:      { lat: 39.91, lon: 116.41,   datacenter: "China-Beijing" },
};

const FALLBACK: ProviderLocation = { lat: 40.0, lon: -100.0, datacenter: "Unknown-US" };

export function lookupProvider(name: string | undefined): ProviderLocation & { name: string } {
  if (!name) return { ...FALLBACK, name: "Unknown" };
  // 大小写不敏感匹配
  const hit = Object.entries(OR_PROVIDERS).find(([k]) => k.toLowerCase() === name.toLowerCase());
  if (hit) return { ...hit[1], name: hit[0] };
  return { ...FALLBACK, name };
}
