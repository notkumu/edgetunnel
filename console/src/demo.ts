import { hour, type Entry, type Snapshot } from "./data.ts";
export function example(): Snapshot {
  const anchor = new Date();
  anchor.setMinutes(0, 0, 0);
  const logs: Entry[] = [];
  const profile = [
    18, 23, 13, 10, 16, 24, 22, 39, 32, 30, 54, 71, 56, 43, 47, 34, 44, 69, 84,
    63, 54, 59, 36, 46,
  ];
  for (let i = 0; i < 720; i++) {
    const size = Math.round(
      profile[23 - (i % 24)] * (i < 24 ? 1 : 0.7 + 0.4 * Math.cos(i / 47)),
    );
    for (let j = 0; j < size; j++) {
      const k = (i * 7 + j) % 11;
      logs.push({
        time: anchor.getTime() - hour * (i + j / size),
        kind:
          k === 1
            ? "Admin_Login"
            : k === 3
              ? "Save_Config"
              : k === 7
                ? "Save_Custom_IPs"
                : "Get_SUB",
        region: ["SG", "JP", "HK", "US", "DE"][k % 5],
      });
    }
  }
  return {
    logs,
    config: {
      protocol: "VLESS",
      transport: "WS",
      hosts: 3,
      interval: 3,
      verify: true,
      usage: { total: 38640, max: 100000, workers: 32480, pages: 6160 },
    },
  };
}
