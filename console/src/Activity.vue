<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { MiuixButton, MiuixInput } from "miuix-vue";
import {
  ChevronRight,
  ArrowDownToLine,
  LogIn,
  SlidersHorizontal,
  Globe,
  Search,
  History,
} from "@lucide/vue";
import { labels, number, stamp, type Entry, type Kind } from "./data.ts";
const props = defineProps<{ logs: Entry[]; compact: boolean }>();
defineEmits<{ more: [] }>();
const query = ref(""),
  kind = ref(""),
  page = ref(0);
const filtered = computed(() => {
  if (props.compact) return props.logs;
  const q = query.value.toLowerCase().trim();
  return props.logs.filter(
    (e) =>
      (!kind.value || kind.value === e.kind) &&
      (!q ||
        [e.region, e.kind, labels[e.kind], stamp(e.time)]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
});
watch(filtered, () => (page.value = 0), { flush: "sync" });
const rows = computed(() =>
  props.compact
    ? props.logs.slice(0, 5)
    : filtered.value.slice(page.value * 25, page.value * 25 + 25),
);
function icon(kind: Kind) {
  switch (kind) {
    case "Get_SUB":
    case "Get_Best_SUB":
      return ArrowDownToLine;
    case "Admin_Login":
      return LogIn;
    case "Save_Config":
      return SlidersHorizontal;
    case "Save_Custom_IPs":
      return Globe;
    default:
      return History;
  }
}
</script>
<template>
  <section class="panel activity">
    <div v-if="compact" class="row">
      <h2>最近活动</h2>
      <button class="more" @click="$emit('more')">
        查看全部<ChevronRight :size="16" />
      </button>
    </div>
    <div v-else class="filters">
      <MiuixInput
        v-model="query"
        single-line
        placeholder="搜索地区、日期或事件"
        aria-label="搜索日志"
        ><template #leading><Search :size="18" /></template
      ></MiuixInput>
      <select v-model="kind" aria-label="事件类型">
        <option value="">全部事件</option>
        <option v-for="(name, id) in labels" :key="id" :value="id">
          {{ name }}
        </option>
      </select>
    </div>
    <p v-if="!rows.length" class="empty">
      {{ logs.length ? "没有匹配的记录" : "暂无日志" }}
    </p>
    <div v-for="(e, i) in rows" :key="i" class="entry">
      <span class="tile" :class="e.kind"
        ><component :is="icon(e.kind)" :size="18" /></span
      ><b>{{ labels[e.kind] }}</b>
      <span class="region">{{ e.region }}</span><time
        :datetime="new Date(e.time).toISOString()"
        >{{ compact ? stamp(e.time).slice(5) : stamp(e.time) }}</time
      >
    </div>
    <div v-if="!compact" class="row pagination">
      <span>共 {{ number(filtered.length) }} 条</span
      ><MiuixButton :disabled="page === 0" @click="page--">上一页</MiuixButton
      >{{ page + 1 }} / {{ Math.max(1, Math.ceil(filtered.length / 25))
      }}<MiuixButton
        :disabled="(page + 1) * 25 >= filtered.length"
        @click="page++"
        >下一页</MiuixButton
      >
    </div>
  </section>
</template>
