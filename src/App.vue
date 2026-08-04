<script setup lang="ts">
import { inject, provide } from 'vue';
// @ts-ignore
import { PrimeVueToastSymbol } from 'primevue/usetoast';

const originalToast = inject<any>(PrimeVueToastSymbol);

if (originalToast) {
    provide(PrimeVueToastSymbol, {
        add(message: any) {
            // Apply a very short auto-close time globally:
            // 1.5s for success/info/warn/default.
            // 2.5s for errors so the user has slightly more time to read the details.
            const maxLife = message.severity === 'error' ? 2500 : 1500;
            const life = message.life ? Math.min(message.life, maxLife) : maxLife;
            
            originalToast.add({ ...message, life });
        },
        removeGroup(group: any) {
            originalToast.removeGroup(group);
        },
        removeAllGroups() {
            originalToast.removeAllGroups();
        }
    });
}
</script>

<template>
    <router-view />
</template>

<style scoped></style>

