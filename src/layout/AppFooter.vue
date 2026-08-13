<script setup>
const currentYear = new Date().getFullYear();
</script>

<template>
    <div class="layout-footer">
        Developed by <span class="text-primary font-bold">Ironborne Studio</span>
        <i class="pi pi-circle-on text-[10px] mx-2 align-middle"></i>
        Est. by <span class="text-primary font-bold">Sons of Fe</span>
        <i class="pi pi-circle-on text-[10px] mx-2 align-middle"></i>
        &copy; {{ currentYear }} <span class="text-primary font-bold">Ironborne Studio.</span>All rights reserved.
    </div>
</template>
