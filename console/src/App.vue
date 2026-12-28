<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import {
  MiuixButton,
  MiuixCard,
  MiuixNavigationBar,
  MiuixSwitchPreference,
  useTheme,
} from "miuix-vue";
import {
  Layers,
  LayoutGrid,
  History,
  SlidersHorizontal,
  Settings,
  Sun,
  Moon,
  Upload,
  Download,
  ChevronRight,
  ShieldCheck,
  BookOpen,
  Clock3,
  Globe,
  Radio,
  RotateCcw,
  Trash2,
  Monitor,
  Network,
} from "@lucide/vue";
import { type Snapshot, readFiles, report, stamp } from "./data.ts";
import { example } from "./demo.ts";
import Trend from "./Trend.vue";
import Quota from "./Quota.vue";
import Activity from "./Activity.vue";

const tabs = [
  { label: "概览", icon: LayoutGrid },
  { label: "活动日志", icon: History },
  { label: "配置详情", icon: SlidersHorizontal },
  { label: "设置", icon: Settings },
];
const tab = ref(0);
const data = shallowRef<Snapshot>(example()),
  demo = ref(true),
  busy = ref(false);
const config = computed(() => data.value.config);
const logs = computed(() => data.value.logs ?? []);
const file = ref<HTMLInputElement>(),
  error = ref("");
const { theme, setTheme, mode, setThemeMode } = useTheme();
const toggleTheme = () => setTheme(theme.value === "dark" ? "light" : "dark");
function go(i: number) {
  tab.value = i;
  window.scrollTo(0, 0);
}
function reset(sample: boolean) {
  data.value = sample ? example() : {};
  demo.value = sample;
  error.value = "";
  go(0);
}
async function load() {
  const input = file.value!;
  const files = Array.from(input.files ?? []);
  if (!files.length || busy.value) return;
  input.value = "";
  busy.value = true;
  error.value = "";
  try {
    data.value = await readFiles(files);
    demo.value = false;
    go(0);
  } catch (e) {
    error.value =
      e instanceof DOMException
        ? "读取失败，请检查文件权限"
        : (e as Error).message;
  } finally {
    busy.value = false;
  }
}
function download() {
  const blob = new Blob(
    [JSON.stringify(report(data.value, demo.value), null, 2)],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "edgetunnel-summary.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fields = computed(() => {
  const c = config.value;
  if (!c) return [];
  return [
    { icon: Network, label: "节点协议", value: c.protocol },
    { icon: Radio, label: "传输协议", value: c.transport },
    { icon: Globe, label: "域名数量", value: c.hosts },
    {
      icon: Clock3,
      label: "订阅更新",
      value: c.interval ? c.interval + " 小时" : "未知",
    },
    {
      icon: ShieldCheck,
      label: "证书验证",
      value: c.verify == null ? "未知" : c.verify ? "已开启" : "已关闭",
    },
  ];
});
</script>
<template>
  <header>
    <div class="wrap bar">
      <button class="brand" @click="go(0)">
        <span><Layers :size="25" :stroke-width="2.4" /></span>EdgeTunnel
      </button>
      <nav aria-label="主导航">
        <button
          v-for="(t, i) in tabs"
          :key="t.label"
          :aria-current="tab === i ? 'page' : undefined"
          @click="go(i)"
        >
          <component :is="t.icon" :size="18" />{{ t.label }}
        </button>
      </nav>
      <div class="tools">
        <button aria-label="切换主题" class="circle" @click="toggleTheme">
          <component :is="theme === 'dark' ? Sun : Moon" :size="21" />
        </button>
      </div>
    </div>
  </header>
  <main class="wrap">
    <div class="row heading">
      <div>
        <div class="title">
          <h1>{{ tab === 0 ? "数据概览" : tabs[tab].label }}</h1>
          <span class="badge">{{
            demo ? "演示数据" : data.logs || config ? "本地快照" : "无数据"
          }}</span>
        </div>
        <div class="subtitle">
          {{
            logs.length ? "最新事件　" + stamp(logs[0].time) : "未加载日志"
          }}
          · 仅在本机分析
        </div>
      </div>
      <div class="actions">
        <input
          ref="file"
          type="file"
          accept=".json,application/json"
          hidden
          multiple
          @change="load"
        />
        <MiuixButton
          class="export"
          :disabled="!data.logs && !config"
          aria-label="导出摘要"
          title="导出摘要"
          @click="download"
          ><Download :size="18" /><span>导出摘要</span></MiuixButton
        >
        <MiuixButton
          type="primary"
          :disabled="busy"
          title="同时选择 config.json 和 log.json，或单独选择一个"
          @click="file?.click()"
          ><Upload :size="18" />{{ busy ? "读取中" : "导入数据" }}</MiuixButton
        >
      </div>
    </div>
    <p class="error" v-if="error" role="alert">{{ error }}</p>
    <div :class="{ grid: tab === 0 }">
      <template v-if="tab === 0">
        <Trend :logs="logs" />
        <Quota :usage="config?.usage" />
      </template>
      <Activity
        v-if="tab <= 1"
        :key="tab"
        :logs="logs"
        :compact="tab === 0"
        @more="go(1)"
      />
      <section v-if="tab === 0 || tab === 2" class="panel details">
        <div class="row">
          <h2>配置摘要</h2>
          <button v-if="tab === 0" class="more" @click="go(2)">
            详情<ChevronRight :size="16" />
          </button>
        </div>
        <p class="empty" v-if="!config">导入 config.json 查看配置</p>
        <div v-for="field in fields" :key="field.label" class="row field">
          <component :is="field.icon" :size="19" />{{ field.label
          }}<b>{{ field.value }}</b>
        </div>
      </section>
      <section v-if="tab === 2" class="panel notes">
        <h2>检查结果</h2>
        <p v-if="!config">没有可分析的配置。</p>
        <template v-else>
          <p>
            {{
              config.verify === true
                ? "已启用证书验证。"
                : config.verify === false
                  ? "原配置跳过了证书验证。建议开启验证以保护连接。"
                  : "未提供证书验证状态。"
            }}
          </p>
          <p>
            {{
              !config.usage
                ? "未提供有效的请求用量。"
                : config.usage.total >= config.usage.max
                  ? "快照中的请求用量已达上限。"
                  : "快照中的请求用量未达上限。"
            }}
          </p>
          <p
            v-if="
              config.usage &&
              config.usage.workers + config.usage.pages !== config.usage.total
            "
          >
            分项合计与总量不一致，请核对数据源。
          </p>
          <p>只读快照不反映线上实时状态。域名、密钥和连接地址已排除。</p>
        </template>
      </section>
      <template v-if="tab === 3">
        <MiuixCard class="settings">
          <MiuixSwitchPreference
            title="跟随系统外观"
            :model-value="mode === 'system'"
            @change="(v) => setThemeMode(v ? 'system' : theme)"
            ><template #start><Monitor /></template
          ></MiuixSwitchPreference>
          <MiuixSwitchPreference
            title="深色模式"
            :model-value="theme === 'dark'"
            @change="toggleTheme"
            ><template #start><Moon /></template
          ></MiuixSwitchPreference>
        </MiuixCard>
        <section class="panel notes">
          <h2><BookOpen :size="20" /> 数据与隐私</h2>
          <p>
            从原版后台保存 config.json 和
            log.json。在文件选择器中同时选中两份文件，或仅选择需要分析的一份。每次成功导入都会替换整个快照，每份上限
            8 MiB。
          </p>
          <p>
            活动趋势以最新事件为终点，按小时或每 24
            小时分组。时间使用本机时区。用量来自配置快照，与日志数量分开统计。
          </p>
          <p>
            原文件可能含敏感信息，请勿提交到仓库。控制台不上传文件，不写入线上配置。导出仅含配置摘要和分类计数。刷新页面会恢复演示数据。
          </p>
          <div class="actions">
            <MiuixButton :disabled="busy" @click="reset(true)"
              ><RotateCcw :size="17" />恢复演示</MiuixButton
            >
            <MiuixButton :disabled="busy" @click="reset(false)"
              ><Trash2 :size="17" />清空快照</MiuixButton
            >
          </div>
        </section>
      </template>
    </div>
    <footer>
      EdgeTunnel · 离线控制台 <span>支持同时导入 config.json 和 log.json</span>
    </footer>
  </main>
  <div class="mobile">
    <MiuixNavigationBar
      :model-value="tab"
      :items="tabs"
      @update:model-value="go"
      ><template #icon="{ index }"
        ><component :is="tabs[index].icon" :size="22" /></template
    ></MiuixNavigationBar>
  </div>
</template>
