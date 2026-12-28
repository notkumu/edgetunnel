export const labels = {
  Get_SUB: "获取订阅",
  Get_Best_SUB: "获取优选订阅",
  Admin_Login: "后台登录",
  Save_Config: "保存配置",
  Save_Custom_IPs: "更新地址库",
  Init_Config: "重置配置",
  Other: "其他事件",
};
export type Kind = keyof typeof labels;
export type Entry = { time: number; kind: Kind; region: string };
type Usage = { total: number; max: number; workers: number; pages: number };
export type Config = {
  protocol: string;
  transport: string;
  hosts: number;
  interval: number | null;
  verify: boolean | null;
  usage?: Usage;
};
export type Snapshot = { config?: Config; logs?: Entry[] };
export const number = (n: number) => n.toLocaleString("en-US");
export const limit = 8 * 1024 * 1024;

function object(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function count(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}
function usage(cf: unknown): Usage | undefined {
  const u = object(cf) ? cf.Usage : null;
  if (!object(u) || u.success !== true) return;
  const { total, max, workers, pages } = u;
  if (count(total) && count(max) && max > 0 && count(workers) && count(pages))
    return { total, max, workers, pages };
}
function option(value: unknown, allowed: string[]) {
  return typeof value === "string" && allowed.includes(value.toLowerCase())
    ? value.toUpperCase()
    : "未知";
}
// Never retain raw URLs, hostnames, user agents, credentials or IPs in the view model.
export function parse(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw Error("无法解析 JSON，请检查文件格式");
  }
  if (Array.isArray(raw)) {
    if (raw.length > 50000) throw Error("日志超过 50,000 条，请分批处理");
    const logs = raw.map((v, i): Entry => {
      if (
        !object(v) ||
        !count(v.TIME) ||
        v.TIME > 8640000000000000 ||
        typeof v.TYPE !== "string"
      )
        throw Error("第 " + (i + 1) + " 条日志缺少有效的 TIME 或 TYPE");
      return {
        time: v.TIME,
        kind: Object.hasOwn(labels, v.TYPE) ? (v.TYPE as Kind) : "Other",
        region:
          typeof v.CC === "string" && /^[A-Z]{2}(?: |$)/.test(v.CC)
            ? v.CC.slice(0, 2)
            : "—",
      };
    });
    return { logs: logs.sort((a, b) => b.time - a.time) };
  }
  if (
    !object(raw) ||
    !(
      typeof raw.协议类型 === "string" ||
      object(raw.CF) ||
      object(raw.优选订阅生成)
    )
  )
    throw Error("请选择原版 config.json 或 log.json");
  const hours = object(raw.优选订阅生成)
    ? raw.优选订阅生成.SUBUpdateTime
    : null;
  return {
    config: {
      protocol: option(raw.协议类型, ["vless", "trojan", "ss"]),
      transport: option(raw.传输协议, ["ws", "grpc", "xhttp", "httpupgrade"]),
      hosts: Array.isArray(raw.HOSTS)
        ? raw.HOSTS.filter((h) => typeof h === "string" && h.trim()).length
        : raw.HOST
          ? 1
          : 0,
      interval: count(hours) && hours > 0 ? hours : null,
      verify: typeof raw.跳过证书验证 === "boolean" ? !raw.跳过证书验证 : null,
      usage: usage(raw.CF),
    },
  };
}
export async function readFiles(files: File[]): Promise<Snapshot> {
  if (!files.length || files.length > 2 || files.some((f) => f.size > limit))
    throw Error("一次可选配置和日志各一份，每份不超过 8 MiB");
  const result: Snapshot = {};
  for (const file of files) {
    const data = parse(await file.text());
    if ((result.config && data.config) || (result.logs && data.logs))
      throw Error("同类文件只能选择一份");
    Object.assign(result, data);
  }
  return result;
}

export const hour = 3600000;
export const ranges = ["24 小时", "7 天", "30 天"];
const pad = (n: number) => String(n).padStart(2, "0");
export function stamp(time: number) {
  const d = new Date(time);
  return (
    d.getFullYear() +
    "/" +
    pad(d.getMonth() + 1) +
    "/" +
    pad(d.getDate()) +
    " " +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}
// UTC-sized buckets relative to the latest record. Labels use the browser time zone.
export function histogram(entries: Entry[], index: number) {
  const n = [24, 7, 30][index],
    step = index === 0 ? hour : 24 * hour;
  const end = entries[0]?.time ?? Date.now();
  const bins = Array<number>(n).fill(0);
  let total = 0,
    subs = 0;
  for (const { time, kind } of entries) {
    const offset = Math.floor((end - time) / step);
    if (offset >= n) break;
    bins[n - 1 - offset]++;
    total++;
    if (kind === "Get_SUB" || kind === "Get_Best_SUB") subs++;
  }
  const ticks = bins.map((_, i) =>
    stamp(end - (n - 1 - i) * step).slice(
      index === 0 ? 11 : 5,
      index === 0 ? 16 : 10,
    ),
  );
  return { bins, ticks, total, subs };
}
export function report(data: Snapshot, demo: boolean) {
  const counts: Partial<Record<Kind, number>> = {};
  for (const { kind } of data.logs ?? [])
    counts[kind] = (counts[kind] ?? 0) + 1;
  return {
    source: demo ? "demo" : "local",
    config: data.config,
    events: data.logs ? counts : undefined,
  };
}
