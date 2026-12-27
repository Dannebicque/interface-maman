<script setup>
defineProps({
  items: { type: Array, required: true },
  isKept: { type: Function, required: true },
  keepLabel: { type: String, required: true },
  pending: { type: String, default: '' },
});
defineEmits(['play', 'keep']);
</script>

<template>
  <ul class="rows">
    <li v-for="item in items" :key="item.uri">
      <img v-if="item.image" :src="item.image" alt="">
      <div>
        <strong>{{ item.name }}</strong>
        <span>{{ item.detail }}</span>
      </div>
      <button type="button" class="btn dark" :aria-label="'Écouter ' + item.name" @click="$emit('play', item)">{{ pending === item.uri ? 'Un instant…' : 'Écouter' }}</button>
      <button type="button" class="btn" :aria-pressed="isKept(item.uri)" @click="$emit('keep', item)">
        {{ isKept(item.uri) ? keepLabel : 'Garder' }}
      </button>
    </li>
  </ul>
</template>
