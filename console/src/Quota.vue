<script setup lang="ts">
import { Cloud } from "@lucide/vue";
import { number, type Config } from "./data.ts";
defineProps<{ usage?: Config["usage"] }>();
</script>
<template>
  <section class="quota">
    <svg
      class="waves"
      viewBox="0 0 420 340"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wave" x2="0.6" y2="1">
          <stop stop-color="#ddfaff" stop-opacity=".58" />
          <stop offset="1" stop-color="#66bfff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M-5 290 C120 35 269 400 426 34 V350 H-5Z"
        fill="url(#wave)"
        opacity=".5"
      />
      <path
        d="M-5 200 C165 400 303 57 426 122 V350 H-5Z"
        fill="url(#wave)"
        opacity=".58"
      />
      <path
        d="M-5 267 Q70 156 239 250 T430 165 V350 H-5Z"
        fill="url(#wave)"
        opacity=".36"
      />
    </svg>
    <div class="row">
      <h2>请求用量</h2>
      <Cloud :size="26" />
    </div>
    <template v-if="usage">
      <div class="amount">
        {{ number(usage.total) }} <small>/ {{ number(usage.max) }}</small>
      </div>
      <div class="track">
        <div
          :style="{
            width: Math.min(100, (100 * usage.total) / usage.max) + '%',
          }"
        />
      </div>
      <div class="row ratio">
        <span>已使用 {{ ((100 * usage.total) / usage.max).toFixed(1) }}%</span
        ><span
          >{{ usage.total > usage.max ? "超出" : "剩余" }}
          {{ number(Math.abs(usage.max - usage.total)) }}</span
        >
      </div>
      <div class="services">
        <div>
          Workers<strong>{{ number(usage.workers) }}</strong>
        </div>
        <div>
          Pages<strong>{{ number(usage.pages) }}</strong>
        </div>
      </div>
    </template>
    <p v-else class="empty">配置中暂无可用的用量快照</p>
  </section>
</template>
