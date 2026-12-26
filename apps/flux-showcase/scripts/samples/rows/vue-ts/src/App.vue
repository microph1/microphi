<script setup lang="ts">
import { ref } from 'vue'

const TICKS = 1000
const count = ref(0)
const rows = ref(Array.from({ length: 1000 }, (_, id) => ({ id, value: 0 })))

function increment() {
  rows.value[count.value % rows.value.length].value++
  count.value++
}

function ticks() {
  let left = TICKS
  const step = () => {
    count.value++
    if (--left) setTimeout(step)
  }
  setTimeout(step)
}
</script>

<template>
  <button id="increment" type="button" @click="increment">count is {{ count }}</button>
  <button id="ticks" type="button" @click="ticks">{{ TICKS }} timer updates</button>
  <ul>
    <li v-for="row in rows" :key="row.id">row {{ row.id }}: {{ row.value }}</li>
  </ul>
</template>
