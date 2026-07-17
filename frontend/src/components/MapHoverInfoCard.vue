<template>
  <transition name="hover-card-fade">
    <section
      v-if="info"
      class="map-hover-card"
      :class="{ 'map-hover-card--interactive': closable }"
      :style="positionStyle"
    >
      <header class="map-hover-card__header">
        <div class="map-hover-card__title-group">
          <span v-if="info.eyebrow" class="map-hover-card__eyebrow">{{ info.eyebrow }}</span>
          <strong class="map-hover-card__title">{{ info.title || '图层信息' }}</strong>
        </div>
        <div class="map-hover-card__actions">
          <span v-if="info.badge" class="map-hover-card__badge">{{ info.badge }}</span>
          <button
            v-if="closable"
            type="button"
            class="map-hover-card__close"
            @click.stop="emit('close')"
          >
            关闭
          </button>
        </div>
      </header>

      <div v-if="info.metrics?.length" class="map-hover-card__metrics">
        <article
          v-for="item in info.metrics.slice(0, 4)"
          :key="item.label"
          class="map-hover-card__metric"
        >
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
        </article>
      </div>

      <dl v-if="info.details?.length" class="map-hover-card__details">
        <div
          v-for="item in info.details.slice(0, 6)"
          :key="item.label"
          class="map-hover-card__detail-row"
        >
          <dt>{{ item.label }}</dt>
          <dd>{{ item.value }}</dd>
        </div>
      </dl>
    </section>
  </transition>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  info: {
    type: Object,
    default: null
  },
  closable: {
    type: Boolean,
    default: false
  },
  position: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['close'])

const positionStyle = computed(() => {
  const x = Number(props.position?.x || 0)
  const y = Number(props.position?.y || 0)
  return {
    left: `${x}px`,
    top: `${y}px`
  }
})
</script>

<style scoped>
.map-hover-card {
  position: absolute;
  z-index: 48;
  width: min(360px, calc(100% - 24px));
  padding: 16px;
  border-radius: 20px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 249, 255, 0.95));
  box-shadow: 0 18px 42px rgba(91, 137, 206, 0.18);
  backdrop-filter: blur(14px);
  pointer-events: none;
}

.map-hover-card--interactive {
  pointer-events: auto;
}

.map-hover-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.map-hover-card__title-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.map-hover-card__eyebrow {
  color: var(--gis-text-muted);
  font-size: 12px;
}

.map-hover-card__title {
  color: var(--gis-text-primary);
  font-size: 18px;
  line-height: 1.35;
  word-break: break-word;
}

.map-hover-card__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.map-hover-card__badge {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(239, 91, 104, 0.12);
  color: var(--gis-risk-high);
  font-size: 12px;
  border: 1px solid rgba(239, 91, 104, 0.2);
}

.map-hover-card__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  color: var(--gis-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.map-hover-card__close:hover {
  background: rgba(236, 245, 255, 0.98);
  border-color: var(--gis-border-strong);
  color: var(--gis-accent-strong);
}

.map-hover-card__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.map-hover-card__metric {
  padding: 12px;
  border-radius: 16px;
  border: 1px solid rgba(197, 218, 246, 0.84);
  background: rgba(255, 255, 255, 0.84);
}

.map-hover-card__metric span {
  display: block;
  color: var(--gis-text-muted);
  font-size: 12px;
}

.map-hover-card__metric strong {
  display: block;
  margin-top: 6px;
  color: var(--gis-text-primary);
  font-family: var(--font-number);
  font-size: 18px;
}

.map-hover-card__details {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.map-hover-card__detail-row {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 10px;
  align-items: start;
}

.map-hover-card__detail-row dt {
  color: var(--gis-text-muted);
  font-size: 12px;
}

.map-hover-card__detail-row dd {
  margin: 0;
  color: var(--gis-text-primary);
  font-size: 13px;
  word-break: break-word;
}

.hover-card-fade-enter-active,
.hover-card-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.hover-card-fade-enter-from,
.hover-card-fade-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
</style>
