/**
 * 地理工具：Haversine 距离 + 网络 RTT 估算
 * 用于 Edge tab 三段延迟拆解
 */

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius km
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * 估算 round-trip-time（粗略）：
 *   光在光纤里大约 ~200,000 km/s = 200 km/ms
 *   单程 = km / 200 ms；往返 = km / 100 ms
 *   再加 30ms base overhead（TCP/TLS 握手 + 路由器跳数）
 *
 * Demo 用的是 single-trip 估算 + base overhead（足够说明 CF vs OR 差距）
 */
export function estimateRttMs(km: number): number {
  return Math.round(km / 200 + 30);
}

/**
 * IP 末段打码：1.2.3.4 → 1.2.3.x · IPv6 简单截断
 */
export function maskIp(ip: string): string {
  if (!ip || ip === "unknown") return "unknown";
  if (ip.includes(":")) {
    // IPv6: 截前 4 段
    return ip.split(":").slice(0, 4).join(":") + ":xxxx";
  }
  const parts = ip.split(".");
  if (parts.length !== 4) return "x.x.x.x";
  return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
}
