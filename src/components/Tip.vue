<script setup>
import { onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import { createRoot } from 'react-dom/client'
import { createElement as el } from 'react'
import { Tooltip } from 'animal-island-ui'
import { lang } from '../utils/config'

const props = defineProps({
  text: String,
  placement: { type: String, default: 'top' },
  block: Boolean,
})
const reactHost = ref()
const slotHost = ref()
let root
let triggerEl = null

function attachSlot(node) {
  triggerEl = node
  if (node && slotHost.value && slotHost.value.parentNode !== node) {
    node.appendChild(slotHost.value)
  }
}

function paint() {
  if (!root) return
  if (!props.text) {
    root.render(el('span', { ref: attachSlot, className: 'tip-trigger' }))
    return
  }
  root.render(
    el(
      Tooltip,
      {
        title: props.text,
        placement: props.placement,
        variant: 'island',
        bordered: true,
        className: props.block ? 'tip-block' : undefined,
      },
      el('span', { ref: attachSlot, className: 'tip-trigger' }),
    ),
  )
}

onMounted(() => {
  root = createRoot(reactHost.value)
  paint()
})
onUpdated(paint)
watch(lang, () => paint())
onBeforeUnmount(() => {
  if (slotHost.value && reactHost.value?.parentNode && slotHost.value.parentNode === triggerEl) {
    reactHost.value.parentNode.appendChild(slotHost.value)
  }
  root?.unmount()
})
</script>
<template>
  <span class="tip-wrap" :class="{ block }">
    <span ref="reactHost" class="tip-react"></span>
    <span ref="slotHost" class="tip-slot"><slot /></span>
  </span>
</template>
