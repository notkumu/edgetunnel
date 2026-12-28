<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import {
  Chart,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
} from "chart.js";
import { MiuixTabRow, useTheme } from "miuix-vue";
import { histogram, number, ranges, type Entry } from "./data.ts";
Chart.register(
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
);
const props = defineProps<{ logs: Entry[] }>();
const range = ref(0),
  chart = ref<HTMLCanvasElement>();
const stats = computed(() => histogram(props.logs, range.value));
const { theme } = useTheme();
let instance: Chart<"line"> | undefined;
function draw() {
  instance?.destroy();
  if (!chart.value || !props.logs.length) return;
  const dark = theme.value === "dark";
  const ink = dark ? "#aaaeb9" : "#828998";
  const { ticks, bins } = stats.value;
  instance = new Chart(chart.value, {
    type: "line",
    data: {
      labels: ticks,
      datasets: [
        {
          data: bins,
          label: "事件",
          borderColor: "#3482ff",
          borderWidth: 3,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBorderColor: "#fff",
          pointBackgroundColor: "#3482ff",
          cubicInterpolationMode: "monotone",
          fill: true,
          backgroundColor: ({ chart }) => {
            const g = chart.ctx.createLinearGradient(0, 0, 0, chart.height);
            g.addColorStop(0, "rgba(52,130,255,.32)");
            g.addColorStop(1, "rgba(52,130,255,0)");
            return g;
          },
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: {
          border: { display: false },
          grid: { display: false },
          ticks: {
            maxTicksLimit: 6,
            maxRotation: 0,
            color: ink,
            font: { size: 11 },
          },
        },
        y: {
          beginAtZero: true,
          border: { display: false, dash: [4, 4] },
          grid: { color: dark ? "#34343a" : "#e8ebf0", drawTicks: false },
          ticks: {
            precision: 0,
            maxTicksLimit: 5,
            padding: 8,
            color: ink,
            font: { size: 11 },
          },
        },
      },
    },
  });
}
onMounted(draw);
watch([stats, theme], draw, { flush: "post" });
onBeforeUnmount(() => instance?.destroy());
</script>
<template>
  <section class="panel trend">
    <div class="row trend-title">
      <h2>活动趋势</h2>
      <MiuixTabRow v-model="range" :tabs="ranges" contour class="period" />
    </div>
    <template v-if="logs.length">
      <div class="metrics">
        <strong>{{ number(stats.total) }}</strong
        ><span>条事件</span
        ><span class="legend"
          ><i /> 订阅 {{ number(stats.subs) }}　管理
          {{ number(stats.total - stats.subs) }}</span
        >
      </div>
      <div class="plot">
        <canvas
          ref="chart"
          role="img"
          :aria-label="
            ranges[range] + '活动趋势，峰值 ' + Math.max(...stats.bins) + ' 条'
          "
        />
      </div>
    </template>
    <p v-else class="empty">暂无活动记录，可导入 log.json</p>
  </section>
</template>
