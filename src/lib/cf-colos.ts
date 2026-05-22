/**
 * CF Workers 边缘节点 (colo) 三字母代码 → 坐标 + 城市
 * 覆盖亚太 / 北美 / 欧洲 / 其他主要 50+ colo
 * 数据来源：https://www.cloudflare.com/network/ + IATA airport codes
 * 不在表里的 colo 返回 null，前端 fallback 默认坐标
 */

export interface ColoLocation {
  lat: number;
  lon: number;
  city: string;
}

export const CF_COLOS: Record<string, ColoLocation> = {
  // ─── 亚太 ───
  SIN: { lat: 1.35,   lon: 103.82,  city: "Singapore" },
  HKG: { lat: 22.31,  lon: 113.91,  city: "Hong Kong" },
  NRT: { lat: 35.77,  lon: 140.39,  city: "Tokyo" },
  HND: { lat: 35.55,  lon: 139.78,  city: "Tokyo (Haneda)" },
  KIX: { lat: 34.43,  lon: 135.24,  city: "Osaka" },
  ICN: { lat: 37.46,  lon: 126.44,  city: "Seoul" },
  TPE: { lat: 25.07,  lon: 121.23,  city: "Taipei" },
  KHH: { lat: 22.58,  lon: 120.35,  city: "Kaohsiung" },
  BKK: { lat: 13.69,  lon: 100.75,  city: "Bangkok" },
  KUL: { lat: 2.74,   lon: 101.69,  city: "Kuala Lumpur" },
  CGK: { lat: -6.12,  lon: 106.65,  city: "Jakarta" },
  MNL: { lat: 14.51,  lon: 121.01,  city: "Manila" },
  SGN: { lat: 10.81,  lon: 106.66,  city: "Ho Chi Minh City" },
  HAN: { lat: 21.22,  lon: 105.81,  city: "Hanoi" },
  BOM: { lat: 19.09,  lon: 72.86,   city: "Mumbai" },
  DEL: { lat: 28.56,  lon: 77.10,   city: "New Delhi" },
  BLR: { lat: 13.20,  lon: 77.71,   city: "Bangalore" },
  MAA: { lat: 12.99,  lon: 80.18,   city: "Chennai" },
  SYD: { lat: -33.93, lon: 151.18,  city: "Sydney" },
  MEL: { lat: -37.67, lon: 144.84,  city: "Melbourne" },
  PER: { lat: -31.94, lon: 115.97,  city: "Perth" },
  AKL: { lat: -37.01, lon: 174.79,  city: "Auckland" },
  // 中国大陆主要 colo（CF 在中国大陆通过本土合作伙伴运营）
  PEK: { lat: 40.08,  lon: 116.58,  city: "Beijing" },
  PVG: { lat: 31.14,  lon: 121.81,  city: "Shanghai" },
  CAN: { lat: 23.39,  lon: 113.30,  city: "Guangzhou" },
  SZX: { lat: 22.64,  lon: 113.81,  city: "Shenzhen" },
  CTU: { lat: 30.58,  lon: 103.95,  city: "Chengdu" },
  XIY: { lat: 34.43,  lon: 108.75,  city: "Xi'an" },

  // ─── 北美 ───
  IAD: { lat: 38.95,  lon: -77.46,  city: "Ashburn, VA" },
  EWR: { lat: 40.69,  lon: -74.17,  city: "Newark, NJ" },
  JFK: { lat: 40.64,  lon: -73.78,  city: "New York" },
  ORD: { lat: 41.98,  lon: -87.90,  city: "Chicago" },
  ATL: { lat: 33.64,  lon: -84.43,  city: "Atlanta" },
  MIA: { lat: 25.79,  lon: -80.29,  city: "Miami" },
  DFW: { lat: 32.90,  lon: -97.04,  city: "Dallas" },
  IAH: { lat: 29.98,  lon: -95.34,  city: "Houston" },
  DEN: { lat: 39.86,  lon: -104.67, city: "Denver" },
  LAX: { lat: 33.94,  lon: -118.41, city: "Los Angeles" },
  SJC: { lat: 37.36,  lon: -121.93, city: "San Jose" },
  SFO: { lat: 37.62,  lon: -122.38, city: "San Francisco" },
  SEA: { lat: 47.45,  lon: -122.31, city: "Seattle" },
  YYZ: { lat: 43.68,  lon: -79.63,  city: "Toronto" },
  YUL: { lat: 45.47,  lon: -73.74,  city: "Montreal" },
  YVR: { lat: 49.19,  lon: -123.18, city: "Vancouver" },
  MEX: { lat: 19.44,  lon: -99.07,  city: "Mexico City" },

  // ─── 欧洲 ───
  LHR: { lat: 51.47,  lon: -0.45,   city: "London" },
  MAN: { lat: 53.36,  lon: -2.27,   city: "Manchester" },
  FRA: { lat: 50.04,  lon: 8.56,    city: "Frankfurt" },
  AMS: { lat: 52.31,  lon: 4.76,    city: "Amsterdam" },
  CDG: { lat: 49.01,  lon: 2.55,    city: "Paris" },
  MAD: { lat: 40.47,  lon: -3.56,   city: "Madrid" },
  MXP: { lat: 45.63,  lon: 8.72,    city: "Milan" },
  WAW: { lat: 52.17,  lon: 20.97,   city: "Warsaw" },
  ARN: { lat: 59.65,  lon: 17.92,   city: "Stockholm" },
  CPH: { lat: 55.62,  lon: 12.66,   city: "Copenhagen" },
  HEL: { lat: 60.32,  lon: 24.96,   city: "Helsinki" },
  ZRH: { lat: 47.46,  lon: 8.55,    city: "Zurich" },
  VIE: { lat: 48.11,  lon: 16.57,   city: "Vienna" },
  IST: { lat: 41.27,  lon: 28.74,   city: "Istanbul" },
  DUB: { lat: 53.42,  lon: -6.27,   city: "Dublin" },
  BUH: { lat: 44.57,  lon: 26.10,   city: "Bucharest" },

  // ─── 南美 / 中东 / 非洲 ───
  GRU: { lat: -23.43, lon: -46.48,  city: "São Paulo" },
  EZE: { lat: -34.82, lon: -58.54,  city: "Buenos Aires" },
  BOG: { lat: 4.70,   lon: -74.14,  city: "Bogotá" },
  LIM: { lat: -12.02, lon: -77.11,  city: "Lima" },
  SCL: { lat: -33.39, lon: -70.79,  city: "Santiago" },
  DXB: { lat: 25.25,  lon: 55.36,   city: "Dubai" },
  DOH: { lat: 25.27,  lon: 51.61,   city: "Doha" },
  TLV: { lat: 32.01,  lon: 34.89,   city: "Tel Aviv" },
  JNB: { lat: -26.13, lon: 28.24,   city: "Johannesburg" },
  CPT: { lat: -33.96, lon: 18.60,   city: "Cape Town" },
  CAI: { lat: 30.11,  lon: 31.40,   city: "Cairo" },
  LOS: { lat: 6.58,   lon: 3.32,    city: "Lagos" },
};

export function lookupColo(code: string | undefined): ColoLocation & { code: string } {
  const c = (code || "").toUpperCase();
  const hit = CF_COLOS[c];
  if (hit) return { ...hit, code: c };
  // fallback: 不知道的 colo 给 0,0 + code（前端处理特殊显示）
  return { code: c || "???", lat: 0, lon: 0, city: c ? `${c} (unknown)` : "Unknown" };
}
