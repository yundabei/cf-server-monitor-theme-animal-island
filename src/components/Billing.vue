<script setup>
import { computed, ref } from 'vue'
import { t } from '../utils/config'
import { price, traffic } from '../utils/metrics'

const props = defineProps({ server: Object, flags: Object })
const cost = computed(() => props.flags.show_price && price(props.server))
const usage = computed(() => props.flags.show_tf && traffic(props.server))
const expiry = computed(() => {
  const date = props.flags.show_expire && props.server.expire_date
  return date && new Date(date).getTime()
})
const finished = ref(null)
const expired = computed(() => finished.value === expiry.value || expiry.value <= Date.now())
</script>
<template>
  <div class="billing" v-if="cost || usage || expiry">
    <Tip v-if="usage" :text="usage.exact" block>
      <div class="quota">
        <span>{{ usage.label }}{{ usage.used && usage.limit ? t(' / 总额', ' / limit') : '' }}</span>
        <strong>{{ usage.used }}<span v-if="usage.used && usage.limit"> / </span>{{ usage.limit }}</strong>
      </div>
    </Tip>
    <div v-if="cost" class="cost">
      <span>{{ t('费用', 'Cost') }}{{ cost.cycle ? ' / ' + cost.cycle : '' }}</span>
      <strong v-if="cost.free" class="free">{{ t('免费', 'Free') }}</strong>
      <strong v-else class="amount"><Ui kind="countup" :value="cost.amount" :prefix="cost.currency || undefined" /></strong>
    </div>
    <div v-if="expiry" class="expiry">
      <time :datetime="server.expire_date"
        >{{ String(server.expire_date).slice(0, 10) }} {{ t('到期', 'expiry') }}</time
      >
      <strong v-if="expired" class="expired">{{ t('已到期', 'Expired') }}</strong>
      <Ui v-else kind="countdown" :value="expiry" @finish="finished = $event" />
    </div>
  </div>
</template>
<style scoped>
.billing {
  container-type: inline-size;
  margin-top: auto;
  border-top: 2px dashed var(--animal-rule);
  padding-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--animal-text-color-secondary);
}
.quota {
  width: 100%;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
}
.quota strong {
  color: var(--animal-text-color);
}
.cost,
.expiry {
  display: grid;
  justify-items: start;
  gap: 5px;
}
.cost + .expiry {
  margin-left: auto;
  justify-items: end;
}
.billing .ui {
  zoom: 0.74;
}
.amount {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 16px;
  color: var(--animal-text-color);
}
.free,
.expired {
  align-self: center;
  color: var(--animal-up);
  font-size: 16px;
}
.expired {
  color: var(--animal-down);
}
@container (max-width: 295px) {
  .billing .ui {
    zoom: 0.65;
  }
}
</style>
