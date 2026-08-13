<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { FilterMatchMode } from '@primevue/core/api'
import { useToast } from 'primevue/usetoast'
import { listRoutes, deleteRoute, getRoute } from '@/service/vehicles/routes'
import { getVehicleTypeOptions } from '@/service/vehicles/vehicles'
import { usePermissions } from '@/composables/usePermissions'
import { useAppConfirm } from '@/composables/useAppConfirm'
import { useRouter } from 'vue-router'
import * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'

const L = (Leaflet as any).default || Leaflet

const viewDialog = ref(false)
const selectedRecord = ref<any>({})
const viewMapContainer = ref<HTMLElement | null>(null)
let viewMapInstance: any = null
let viewPolylineLayer: any = null
let viewMarkers: any[] = []

const toast = useToast()
const router = useRouter()
const { hasPermission, fetchProfile } = usePermissions()
const { confirmDelete } = useAppConfirm()

const routes = ref<any[]>([])
const loading = ref(false)
const vehicleTypes = ref<any[]>([])

const filters = ref({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS }
})

async function loadData() {
    loading.value = true
    try {
        const [routesData, typesData] = await Promise.all([
            listRoutes(),
            getVehicleTypeOptions()
        ])
        routes.value = routesData
        vehicleTypes.value = typesData
    } catch (e) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to load routes' })
    } finally {
        loading.value = false
    }
}

onMounted(async () => {
    await fetchProfile()
    loadData()
})

function openNew() {
    router.push('/transport/routes/new')
}

function openMapExplorer() {
    router.push('/transport/routes/map')
}

function editRecord(data: any) {
    router.push(`/transport/routes/${data.id}/edit`)
}

function confirmDeleteRow(data: any) {
    confirmDelete({
        message: `Are you sure you want to delete route "${data.name}"?`,
        onAccept: async () => {
            await deleteRoute(data.id)
            loadData()
        },
        successMessage: 'Route deleted'
    })
}

async function viewRecord(data: any) {
    selectedRecord.value = { ...data }
    viewDialog.value = true
    
    // Load full route details (including polyline and stops)
    try {
        const fullData = await getRoute(data.id)
        selectedRecord.value = fullData
        nextTick(() => {
            initViewMap()
        })
    } catch (e) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to load route details' })
        viewDialog.value = false
    }
}

function initViewMap() {
    if (!viewMapContainer.value || viewMapInstance) return
    
    const polylinePoints = selectedRecord.value.polyline || []
    const stops = selectedRecord.value.stops || []
    const color = selectedRecord.value.color || '#006a69'
    
    const defaultCenter: [number, number] = [14.5995, 120.9842]
    const center = polylinePoints.length > 0 ? [polylinePoints[0].lat, polylinePoints[0].lng] : defaultCenter
    
    viewMapInstance = L.map(viewMapContainer.value, { zoomControl: false }).setView(center, 13)
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
    }).addTo(viewMapInstance)
    
    if (polylinePoints.length > 0) {
        const latlngs = polylinePoints.map((p: any) => [p.lat, p.lng])
        viewPolylineLayer = L.polyline(latlngs, { color: color, weight: 6, opacity: 0.8 }).addTo(viewMapInstance)
        viewMapInstance.fitBounds(viewPolylineLayer.getBounds(), { padding: [30, 30] })
    }
    
    stops.forEach((stop: any, idx: number) => {
        const isStart = idx === 0
        const isEnd = idx === stops.length - 1
        const pinColor = isStart ? '#10B981' : isEnd ? '#EF4444' : color
        const sm = L.marker([stop.latitude, stop.longitude], {
            icon: L.divIcon({
                className: 'custom-stop-marker',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="38px" height="38px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${pinColor}"/><circle cx="12" cy="9" r="6" fill="white"/><text x="12" y="9.5" fill="${pinColor}" font-size="8px" font-weight="bold" text-anchor="middle" dominant-baseline="central">${idx + 1}</text></svg>`,
                iconSize: [38, 38],
                iconAnchor: [19, 38]
            })
        }).addTo(viewMapInstance)
        let popupHtml = `
            <div style="font-family: 'Geist', sans-serif; padding: 2px; min-width: 150px;">
                <div style="font-size: 11px; font-weight: bold; color: #1e293b; margin-bottom: 2px;">${stop.name}</div>
        `
        if (stop.description) {
            popupHtml += `<div style="font-size: 10px; color: #475569; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 4px; white-space: pre-wrap;">${stop.description}</div>`
        }
        
        const stopTypes = stop.vehicle_types || []
        if (stopTypes.length > 0) {
            popupHtml += `<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; border-top: ${stop.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${stop.description ? '0' : '4px'};">`
            stopTypes.forEach((type: any) => {
                popupHtml += `
                    <span style="display: inline-flex; align-items: center; gap: 2px; padding: 2px 6px; background-color: rgba(124, 58, 237, 0.1); color: #7c3aed; font-size: 8px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">
                        <span class="material-symbols-outlined" style="font-size: 10px;">${getIcon(type.name || '')}</span>
                        ${type.name}
                    </span>
                `
            })
            popupHtml += `</div>`
        }
        popupHtml += `</div>`

        sm.bindPopup(popupHtml)
        sm.bindTooltip(stop.name)
        viewMarkers.push(sm)
    })
}

function cleanupViewMap() {
    if (viewMapInstance) {
        viewMapInstance.remove()
        viewMapInstance = null
        viewPolylineLayer = null
        viewMarkers = []
    }
}

const getIcon = (name: string) => {
    const n = name?.toLowerCase() || '';
    if (n.includes('bus')) return 'directions_bus';
    if (n.includes('jeep')) return 'commute';
    if (n.includes('ferry')) return 'directions_boat';
    return 'route';
};
</script>

<template>
    <div class="space-y-6 font-geist">
        <!-- Page Header -->
        <div class="flex justify-between items-center mb-6">
            <div>
                <h2 class="text-3xl font-bold text-on-surface">Transport Routes</h2>
                <p class="text-on-surface-variant mt-1">Manage the logical paths and stop sequences of the network.</p>
            </div>
            <button v-if="hasPermission('route.create')" @click="openNew" class="bg-primary hover:bg-primary-container text-white px-6 py-2 rounded-full text-sm font-medium flex items-center gap-2 transition-colors shadow-sm">
                <span class="material-symbols-outlined text-sm">add</span>
                Create Route
            </button>
        </div>

        <!-- Table Container -->
        <div class="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden shadow-sm">
            <AppDataTable 
                :value="routes" 
                :loading="loading" 
                v-model:filters="filters" 
                :globalFilterFields="['name', 'code']"
                @clear="filters.global.value = null"
                @refresh="loadData"
            >
                <template #actions>
                    <Button type="button" icon="pi pi-map" label="Map Explorer" outlined @click="openMapExplorer" />
                </template>
                <template #empty> No routes found. </template>
                
                <Column field="code" header="Route ID" sortable>
                    <template #body="{ data }">
                        <span class="font-mono text-xs bg-surface-container px-2 py-1 rounded border border-outline-variant/50">{{ data.code || '-' }}</span>
                    </template>
                </Column>

                <Column field="name" header="Route Name" sortable>
                    <template #body="{ data }">
                        <div class="flex items-center gap-3">
                            <div class="w-2 h-8 rounded-full" :style="{ backgroundColor: data.color || '#ddd' }"></div>
                            <span class="font-bold text-on-surface">{{ data.name }}</span>
                        </div>
                    </template>
                </Column>

                <Column header="Types">
                    <template #body="{ data }">
                        <div class="flex flex-wrap gap-1">
                            <span v-if="!data.vehicle_types || data.vehicle_types.length === 0" class="text-xs text-on-surface-variant italic">-</span>
                            <span 
                                v-else 
                                v-for="type in data.vehicle_types" 
                                :key="type.id"
                                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[8px] font-bold uppercase tracking-wide border border-primary/10 shrink-0"
                            >
                                <span class="material-symbols-outlined text-[10px]">{{ getIcon(type.name) }}</span>
                                {{ type.name }}
                            </span>
                        </div>
                    </template>
                </Column>

                <Column header="Start & End Stops">
                    <template #body="{ data }">
                        <div class="text-xs space-y-1">
                            <div v-if="data.stops && data.stops.length > 0" class="flex items-center gap-1.5 text-on-surface">
                                <span class="w-1.5 h-1.5 rounded-full bg-success shrink-0"></span>
                                <span class="font-medium truncate max-w-[160px]">{{ data.stops[0].name }}</span>
                            </div>
                            <div v-if="data.stops && data.stops.length > 1" class="flex items-center gap-1.5 text-on-surface-variant">
                                <span class="w-1.5 h-1.5 rounded-full bg-error shrink-0"></span>
                                <span class="truncate max-w-[160px]">{{ data.stops[data.stops.length - 1].name }}</span>
                            </div>
                            <div v-else-if="!data.stops || data.stops.length === 0" class="text-on-surface-variant italic">-</div>
                        </div>
                    </template>
                </Column>

                <Column field="status" header="Status" sortable>
                    <template #body="{ data }">
                        <span 
                            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium text-[10px] uppercase tracking-wider border"
                            :class="data.status === 'active' ? 'bg-success/5 border-success/20 text-success' : 'bg-outline-variant/10 border-outline-variant text-on-surface-variant'"
                        >
                            {{ data.status }}
                        </span>
                    </template>
                </Column>

                <Column header="Actions" class="w-40 text-right">
                    <template #body="{ data }">
                        <div class="flex gap-2 justify-start">
                            <Button icon="pi pi-eye" outlined @click="viewRecord(data)" title="View Route" />
                            <Button icon="pi pi-pencil" outlined severity="success" @click="editRecord(data)" title="Edit Route" />
                            <Button v-if="hasPermission('route.delete')" icon="pi pi-trash" outlined severity="danger" @click="confirmDeleteRow(data)" title="Delete Route" />
                        </div>
                    </template>
                </Column>
            </AppDataTable>
        </div>

        <Dialog v-model:visible="viewDialog" header="Route Details" :modal="true" :dismissableMask="true" @hide="cleanupViewMap" class="p-fluid sm:w-[950px]">
            <div class="grid grid-cols-12 gap-6 mt-4">
                <div class="col-span-12 lg:col-span-4 flex flex-col gap-4">
                    <div class="grid grid-cols-3 gap-3">
                        <div class="space-y-1">
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Route ID</label>
                            <span class="font-mono text-xs bg-surface-container px-2 py-1 rounded border border-outline-variant/50 inline-block">{{ selectedRecord.code || '-' }}</span>
                        </div>
                        <div class="space-y-1">
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Types</label>
                            <div class="flex flex-wrap gap-1 mt-1">
                                <span v-if="!selectedRecord.vehicle_types || selectedRecord.vehicle_types.length === 0" class="text-xs text-on-surface-variant italic">-</span>
                                <span 
                                    v-else 
                                    v-for="type in selectedRecord.vehicle_types" 
                                    :key="type.id"
                                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-bold uppercase tracking-wide border border-primary/20 shrink-0"
                                >
                                    <span class="material-symbols-outlined text-[10px]">{{ getIcon(type.name) }}</span>
                                    {{ type.name }}
                                </span>
                            </div>
                        </div>
                        <div class="space-y-1">
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Vehicles</label>
                            <div class="flex flex-wrap gap-1 mt-1">
                                <span v-if="!selectedRecord.vehicles || selectedRecord.vehicles.length === 0" class="text-xs text-on-surface-variant italic">-</span>
                                <span 
                                    v-else 
                                    v-for="v in selectedRecord.vehicles" 
                                    :key="v.id"
                                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface text-[9px] font-bold border border-outline-variant shrink-0"
                                    :title="v.name"
                                >
                                    {{ v.code || v.name }}
                                </span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Route Name</label>
                        <div class="flex items-center gap-2">
                            <div class="w-2.5 h-6 rounded-full" :style="{ backgroundColor: selectedRecord.color || '#ddd' }"></div>
                            <span class="text-lg font-bold text-on-surface leading-tight">{{ selectedRecord.name || '-' }}</span>
                        </div>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Status</label>
                        <span 
                            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium text-[10px] uppercase tracking-wider border w-fit"
                            :class="selectedRecord.status === 'active' ? 'bg-success/5 border-success/20 text-success' : 'bg-outline-variant/10 border-outline-variant text-on-surface-variant'"
                        >
                            {{ selectedRecord.status || '-' }}
                        </span>
                    </div>

                    <!-- Start & End Stops Indicators -->
                    <div class="grid grid-cols-2 gap-4 border border-outline-variant rounded-xl p-3 bg-surface-container-low">
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-success uppercase tracking-wider">Start Stop</span>
                            <p class="text-xs font-bold text-on-surface truncate" :title="selectedRecord.stops?.[0]?.name">{{ selectedRecord.stops?.[0]?.name || '-' }}</p>
                        </div>
                        <div class="space-y-0.5">
                            <span class="text-[10px] font-bold text-error uppercase tracking-wider">End Stop</span>
                            <p class="text-xs font-bold text-on-surface truncate" :title="selectedRecord.stops?.[selectedRecord.stops?.length - 1]?.name">{{ selectedRecord.stops?.[selectedRecord.stops?.length - 1]?.name || '-' }}</p>
                        </div>
                    </div>

                    <div class="space-y-2 flex-1 flex flex-col">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Stop Sequence ({{ selectedRecord.stops?.length || 0 }} Stops)</label>
                        <div class="flex-1 overflow-y-auto max-h-[220px] pr-1 custom-scrollbar space-y-2 border border-outline-variant rounded-xl p-3 bg-surface-container-low">
                            <div v-if="!selectedRecord.stops?.length" class="text-center py-6 text-xs text-on-surface-variant">No stops assigned to this route.</div>
                            <div v-else v-for="(stop, idx) in selectedRecord.stops" :key="stop.id" class="flex items-center gap-2 p-2 bg-surface-container-lowest border border-outline-variant rounded-lg">
                                <div class="w-5 h-5 rounded-full bg-primary/5 flex items-center justify-center text-[10px] font-bold text-primary border border-primary/20 shrink-0">{{ Number(idx) + 1 }}</div>
                                <div class="min-w-0 flex-1">
                                    <p class="text-[11px] font-bold text-on-surface truncate leading-none">{{ stop.name }}</p>
                                    <p class="text-[8px] text-on-surface-variant truncate opacity-60 mt-0.5">{{ stop.address }}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="col-span-12 lg:col-span-8 relative border border-outline-variant rounded-xl overflow-hidden min-h-[400px]">
                    <div ref="viewMapContainer" class="absolute inset-0 z-0"></div>
                </div>
            </div>
            <template #footer>
                <div class="flex justify-end gap-2">
                    <Button label="Close" icon="pi pi-times" text @click="viewDialog = false" />
                </div>
            </template>
        </Dialog>
    </div>
</template>

<style scoped>
.font-geist {
    font-family: 'Geist', sans-serif;
}
:deep(.p-datatable-tbody > tr) {
    cursor: pointer;
}
:deep(.custom-stop-marker) {
    background: transparent;
    border: none;
}
.custom-scrollbar::-webkit-scrollbar {
    width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
    background: var(--p-outline-variant);
    border-radius: 10px;
}
</style>
