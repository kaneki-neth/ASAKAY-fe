<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { FilterMatchMode } from '@primevue/core/api'
import { useToast } from 'primevue/usetoast'
import { listStops, createStop, updateStop, deleteStop } from '@/service/vehicles/stops'
import { usePermissions } from '@/composables/usePermissions'
import { useAppConfirm } from '@/composables/useAppConfirm'
import * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'

const L = (Leaflet as any).default || Leaflet

const viewDialog = ref(false)
const selectedRecord = ref<any>({})
const viewMapContainer = ref<HTMLElement | null>(null)
let viewMapInstance: any = null
const toast = useToast()
const { hasPermission, fetchProfile } = usePermissions()
const { confirmDelete } = useAppConfirm()

const stops = ref<any[]>([])
const loading = ref(false)
const dialog = ref(false)
const dialogLoading = ref(false)

const showAllStops = ref(false)
let allStopsMarkers: any[] = []

const filters = ref({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS }
})

const initialForm = {
    id: null,
    name: '',
    latitude: null as number | null,
    longitude: null as number | null,
    place_name: '',
    description: ''
}

const form = ref({ ...initialForm })
const errors = ref<Record<string, string>>({})
const isCreate = ref(true)

import AutoComplete from 'primevue/autocomplete'
import { watch } from 'vue'

const stopSearchQuery = ref<any>(null)
const stopSuggestions = ref<any[]>([])

watch(() => form.value.place_name, (newVal) => {
    stopSearchQuery.value = newVal || null
}, { immediate: true })

watch(stopSearchQuery, (newVal) => {
    if (!newVal) {
        removeMarker()
    }
})

async function searchStopLocation(event: any) {
    const query = event.query
    if (!query || query.length < 3) {
        stopSuggestions.value = []
        return
    }
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=ph`, {
            headers: { 'Accept-Language': 'en' }
        })
        const data = await res.json()
        stopSuggestions.value = data.map((item: any) => ({
            display_name: item.display_name,
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon)
        }))
    } catch (e) {
        console.error('Stop geocoding search error:', e)
        stopSuggestions.value = []
    }
}

function onSelectStopLocation(event: any) {
    const item = event.value
    if (item && item.lat && item.lng) {
        placeMarker(item.lat, item.lng)
        form.value.place_name = item.display_name
        
        if (!form.value.name) {
            form.value.name = item.display_name.split(',')[0]
        }
        
        mapInstance?.setView([item.lat, item.lng], 15)
    }
}

async function updatePlaceInfo(lat: number | null, lng: number | null) {
    if (lat === null || lng === null) {
        form.value.place_name = ''
        return
    }
    // Immediate feedback with coordinate pin fallback
    form.value.place_name = `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
    
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'en' }
        })
        const data = await res.json()
        const address = data.display_name || `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
        
        form.value.place_name = address
        
        if (!form.value.name) {
            form.value.name = address.split(',')[0]
        }
    } catch (e) {
        form.value.place_name = `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
    }
}

// Map related
const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let markerInstance: any = null

async function loadData() {
    loading.value = true
    try {
        stops.value = await listStops()
    } catch (e) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to load stops' })
    } finally {
        loading.value = false
    }
}

onMounted(async () => {
    await fetchProfile()
    loadData()
})

function placeMarker(lat: number, lng: number) {
    form.value.latitude = lat
    form.value.longitude = lng

    if (!markerInstance) {
        markerInstance = L.marker([lat, lng], { 
            draggable: !isCreate.value,
            icon: L.divIcon({
                className: 'custom-stop-marker',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#1e3a8a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
                iconSize: [30, 30],
                iconAnchor: [15, 30]
            })
        }).addTo(mapInstance)

        if (!isCreate.value) {
            markerInstance.on('dragend', async (event: any) => {
                const position = event.target.getLatLng()
                form.value.latitude = position.lat
                form.value.longitude = position.lng
                await updatePlaceInfo(position.lat, position.lng)
            })
        }
    } else {
        markerInstance.setLatLng([lat, lng])
    }
}

function removeMarker() {
    if (markerInstance) {
        mapInstance.removeLayer(markerInstance)
        markerInstance = null
    }
    form.value.latitude = null
    form.value.longitude = null
    form.value.place_name = ''
}

function initMap() {
    if (mapInstance) return

    const defaultCenter: [number, number] = [14.5995, 120.9842]
    const center: [number, number] = (form.value.latitude !== null && form.value.longitude !== null)
        ? [form.value.latitude, form.value.longitude]
        : defaultCenter

    mapInstance = L.map(mapContainer.value!, { zoomControl: false }).setView(center, 13)
    
    // Clearer standard OpenStreetMap map layer showing complete street and turn info
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
    }).addTo(mapInstance)

    if (form.value.latitude !== null && form.value.longitude !== null) {
        placeMarker(form.value.latitude, form.value.longitude)
    }

    if (isCreate.value && form.value.latitude === null && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords
                placeMarker(latitude, longitude)
                updatePlaceInfo(latitude, longitude)
                mapInstance?.setView([latitude, longitude], 15)
            }
        )
    }

    mapInstance.on('click', async (event: any) => {
        const position = event.latlng
        placeMarker(position.lat, position.lng)
        await updatePlaceInfo(position.lat, position.lng)
    })

    updateAllStopsMarkers()
}

function locateUser() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords
                placeMarker(latitude, longitude)
                await updatePlaceInfo(latitude, longitude)
                mapInstance?.setView([latitude, longitude], 15)
                toast.add({
                    severity: 'success',
                    summary: 'Location Found',
                    detail: 'Centered map to your current location.',
                    life: 3000
                })
            },
            (error) => {
                let detailMsg = 'Could not retrieve your location.'
                if (error.code === error.PERMISSION_DENIED) {
                    detailMsg = 'Location access permission denied by browser.'
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    detailMsg = 'Location position unavailable.'
                } else if (error.code === error.TIMEOUT) {
                    detailMsg = 'Location request timed out.'
                }
                toast.add({
                    severity: 'error',
                    summary: 'Location Error',
                    detail: detailMsg,
                    life: 3000
                })
            },
            { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
        )
    } else {
        toast.add({
            severity: 'warn',
            summary: 'Not Supported',
            detail: 'Geolocation is not supported by your browser.',
            life: 3000
        })
    }
}

function updateMarker() {
    if (form.value.latitude !== null && form.value.longitude !== null) {
        const latlng = L.latLng(form.value.latitude, form.value.longitude)
        if (!markerInstance) {
            placeMarker(form.value.latitude, form.value.longitude)
        } else {
            markerInstance.setLatLng(latlng)
        }
        mapInstance?.setView(latlng, 15)
    } else {
        if (markerInstance) {
            mapInstance.removeLayer(markerInstance)
            markerInstance = null
        }
    }
}

function openNew() {
    isCreate.value = true
    form.value = { ...initialForm }
    errors.value = {}
    dialog.value = true
    nextTick(async () => {
        initMap()
        updateMarker()
        await updatePlaceInfo(form.value.latitude, form.value.longitude)
    })
}

function editRecord(data: any) {
    isCreate.value = false
    form.value = {
        id: data.id,
        name: data.name,
        latitude: parseFloat(data.latitude),
        longitude: parseFloat(data.longitude),
        place_name: data.address || `Pin at ${parseFloat(data.latitude).toFixed(4)}, ${parseFloat(data.longitude).toFixed(4)}`,
        description: data.description || ''
    }
    errors.value = {}
    dialog.value = true
    nextTick(async () => {
        initMap()
        updateMarker()
        if (!data.address) {
            await updatePlaceInfo(form.value.latitude, form.value.longitude)
        }
    })
}

function cleanupMap() {
    if (mapInstance) {
        mapInstance.remove()
        mapInstance = null
        markerInstance = null
        allStopsMarkers = []
    }
}

function updateAllStopsMarkers() {
    allStopsMarkers.forEach(m => m.remove())
    allStopsMarkers = []

    if (!showAllStops.value || !mapInstance) return

    stops.value.forEach(stop => {
        if (form.value.id && stop.id === form.value.id) return

        const sm = L.marker([parseFloat(stop.latitude), parseFloat(stop.longitude)], {
            icon: L.divIcon({
                className: 'custom-all-stop',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#64748b" width="22px" height="22px" style="filter: drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.25));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
                iconSize: [22, 22],
                iconAnchor: [11, 22]
            })
        }).addTo(mapInstance)

        sm.bindPopup(`<div style="font-family: 'Geist', sans-serif; font-size: 11px; font-weight: bold; color: #1e293b; padding: 2px;">${stop.name}</div>`)
        allStopsMarkers.push(sm)
    })
}

watch(showAllStops, () => {
    updateAllStopsMarkers()
})

function validate() {
    errors.value = {}
    if (!form.value.name?.trim()) errors.value.name = 'Name is required'
    if (form.value.latitude === null || form.value.longitude === null) {
        errors.value.location = 'Please select a location on the map'
    }
    return Object.keys(errors.value).length === 0
}

async function saveRecord() {
    if (!validate()) return

    dialogLoading.value = true
    try {
        const payload = {
            ...form.value,
            address: form.value.place_name
        }

        if (isCreate.value) {
            await createStop(payload)
            toast.add({ severity: 'success', summary: 'Created', detail: 'Stop created' })
        } else {
            await updateStop(form.value.id!, payload)
            toast.add({ severity: 'success', summary: 'Updated', detail: 'Stop updated' })
        }
        dialog.value = false
        cleanupMap()
        loadData()
    } catch (e) {
        // Errors handled by interceptor
    } finally {
        dialogLoading.value = false
    }
}

function confirmDeleteRow(data: any) {
    confirmDelete({
        message: `Are you sure you want to delete stop "${data.name}"?`,
        onAccept: async () => {
            await deleteStop(data.id)
            loadData()
        },
        successMessage: 'Stop deleted'
    })
}

function viewRecord(data: any) {
    selectedRecord.value = { ...data }
    viewDialog.value = true
    nextTick(() => {
        initViewMap()
    })
}

function initViewMap() {
    if (!viewMapContainer.value || viewMapInstance) return
    const lat = parseFloat(selectedRecord.value.latitude)
    const lng = parseFloat(selectedRecord.value.longitude)
    const center: [number, number] = [lat, lng]

    viewMapInstance = L.map(viewMapContainer.value, { zoomControl: false }).setView(center, 15)
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
    }).addTo(viewMapInstance)

    L.marker(center, {
        icon: L.divIcon({
            className: 'custom-stop-marker',
            html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ba1a1a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
            iconSize: [30, 30],
            iconAnchor: [15, 30]
        })
    }).addTo(viewMapInstance)
}

function cleanupViewMap() {
    if (viewMapInstance) {
        viewMapInstance.remove()
        viewMapInstance = null
    }
}
</script>

<template>
    <div class="space-y-6 font-geist">
        <!-- Page Header -->
        <div class="flex justify-between items-center mb-6">
            <div>
                <h2 class="text-3xl font-bold text-on-surface">Transport Stops</h2>
                <p class="text-on-surface-variant mt-1">Manage physical pickup and drop-off locations.</p>
            </div>
            <button v-if="hasPermission('stop.create')" @click="openNew" class="bg-primary hover:bg-primary-container text-white px-6 py-2 rounded-full text-sm font-medium flex items-center gap-2 transition-colors shadow-sm">
                <span class="material-symbols-outlined text-sm">add</span>
                Add New Stop
            </button>
        </div>

        <!-- Table Container -->
        <div class="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden shadow-sm">
            <AppDataTable 
                :value="stops" 
                :loading="loading" 
                v-model:filters="filters" 
                :globalFilterFields="['name', 'address']"
                @clear="filters.global.value = null"
                @refresh="loadData"
            >
                <template #empty> No stops found. </template>
                
                <Column field="name" header="Stop Name" sortable>
                    <template #body="{ data }">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-lg bg-primary/5 flex items-center justify-center text-primary">
                                <span class="material-symbols-outlined text-[18px]" style="font-variation-settings: 'FILL' 1;">location_on</span>
                            </div>
                            <span class="font-bold text-on-surface">{{ data.name }}</span>
                        </div>
                    </template>
                </Column>

                <Column field="address" header="Address" sortable>
                    <template #body="{ data }">
                        <span class="text-xs text-on-surface-variant line-clamp-1 max-w-xs">{{ data.address || '-' }}</span>
                    </template>
                </Column>

                <Column field="coords" header="Coordinates">
                    <template #body="{ data }">
                        <span class="font-mono text-[10px] text-outline">{{ parseFloat(data.latitude).toFixed(4) }}, {{ parseFloat(data.longitude).toFixed(4) }}</span>
                    </template>
                </Column>

                <Column header="Actions" class="w-40 text-right">
                    <template #body="{ data }">
                        <div class="flex gap-2 justify-start">
                            <Button icon="pi pi-eye" outlined @click="viewRecord(data)" title="View Stop" />
                            <Button icon="pi pi-pencil" outlined severity="success" @click="editRecord(data)" title="Edit Stop" />
                            <Button v-if="hasPermission('stop.delete')" icon="pi pi-trash" outlined severity="danger" @click="confirmDeleteRow(data)" title="Delete Stop" />
                        </div>
                    </template>
                </Column>
            </AppDataTable>
        </div>

        <Dialog v-model:visible="dialog" :header="isCreate ? 'New Transport Stop' : 'Edit Transport Stop'" :modal="true" :dismissableMask="true" @hide="cleanupMap" class="p-fluid sm:w-[900px]">
            <div class="grid grid-cols-12 gap-6 mt-4">
                <div class="col-span-12 lg:col-span-5 flex flex-col gap-4">
                    <div class="space-y-1">
                        <label class="text-sm font-medium">Stop Name</label>
                        <InputText v-model="form.name" :class="{'p-invalid': errors.name}" placeholder="e.g. Market Plaza" />
                        <small v-if="errors.name" class="p-error">{{ errors.name }}</small>
                    </div>
                    
                    <div class="space-y-1">
                        <label class="text-sm font-medium">Address Reference</label>
                        <AutoComplete 
                            v-model="stopSearchQuery" 
                            :suggestions="stopSuggestions" 
                            optionLabel="display_name" 
                            placeholder="Type to search address or click map..." 
                            @complete="searchStopLocation" 
                            @item-select="onSelectStopLocation"
                            showClear
                            class="w-full text-xs"
                            inputClass="w-full text-xs text-on-surface border border-outline-variant rounded-lg p-2.5 focus:outline-none focus:border-primary"
                        />
                        <small v-if="errors.location" class="p-error">{{ errors.location }}</small>
                    </div>

                    <div class="space-y-1 flex-1 flex flex-col">
                        <label class="text-sm font-medium">Notes & Landmarks</label>
                        <Textarea v-model="form.description" rows="4" placeholder="e.g., Near the green bank building, major street corner, or visible landmark..." class="flex-1 min-h-[100px]" />
                    </div>

                    <!-- Commuter Guidance Card -->
                    <div class="p-3 bg-primary/5 border border-primary/10 rounded-xl flex gap-3 text-xs text-primary">
                        <span class="material-symbols-outlined text-[18px] shrink-0">info</span>
                        <div>
                            <p class="font-semibold mb-0.5">Commuter Guidance</p>
                            <p class="leading-relaxed">Stops serve as routing nodes. Notes describing precise locations or landmarks help commuters locate the exact pick-up/drop-off point.</p>
                        </div>
                    </div>
                </div>

                <div class="col-span-12 lg:col-span-7 flex flex-col gap-2">
                    <div class="flex justify-between items-center">
                        <label class="text-sm font-medium">Precise Location</label>
                        <div class="flex items-center gap-2">
                            <span v-if="!isCreate" class="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded">Draggable Marker</span>
                            <button 
                                v-if="form.latitude !== null && form.longitude !== null"
                                type="button" 
                                @click="removeMarker" 
                                class="text-[10px] text-red-500 hover:bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded transition-colors flex items-center gap-1 font-medium cursor-pointer"
                            >
                                <span class="material-symbols-outlined text-[12px]">delete_sweep</span>
                                Remove Marker
                            </button>
                        </div>
                    </div>
                    <div class="relative flex-1 min-h-[400px] border border-outline-variant rounded-xl overflow-hidden shadow-inner bg-inverse-surface">
                        <div ref="mapContainer" class="absolute inset-0 z-0"></div>
                        
                        <!-- Map Zoom Controls -->
                        <div class="absolute bottom-4 right-4 flex flex-col gap-2 z-10">
                            <button @click="showAllStops = !showAllStops" type="button" class="w-8 h-8 bg-white border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container shadow-sm transition-colors" :class="showAllStops ? 'text-primary' : 'text-on-surface-variant'" title="Toggle All Stops Display">
                                <span class="material-symbols-outlined text-[18px]">{{ showAllStops ? 'location_on' : 'location_off' }}</span>
                            </button>
                            <button @click="locateUser" type="button" class="w-8 h-8 bg-white border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container text-primary shadow-sm" title="Locate Current Location">
                                <span class="material-symbols-outlined text-[18px]">my_location</span>
                            </button>
                            <button @click="mapInstance?.zoomIn()" class="w-8 h-8 bg-white border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container text-on-surface shadow-sm">
                                <span class="material-symbols-outlined text-[18px]">add</span>
                            </button>
                            <button @click="mapInstance?.zoomOut()" class="w-8 h-8 bg-white border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container text-on-surface shadow-sm">
                                <span class="material-symbols-outlined text-[18px]">remove</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <template #footer>
                <div class="flex justify-end gap-2 pt-4 border-t border-outline-variant mt-4">
                    <Button label="Cancel" icon="pi pi-times" text @click="dialog = false" />
                    <Button label="Save Stop" icon="pi pi-check" :loading="dialogLoading" @click="saveRecord" class="px-6" />
                </div>
            </template>
        </Dialog>

        <Dialog v-model:visible="viewDialog" header="Transport Stop Details" :modal="true" :dismissableMask="true" @hide="cleanupViewMap" class="p-fluid sm:w-[900px]">
            <div class="grid grid-cols-12 gap-6 mt-4">
                <div class="col-span-12 lg:col-span-5 flex flex-col gap-4">
                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Stop Name</label>
                        <p class="text-lg font-bold text-on-surface">{{ selectedRecord.name || '-' }}</p>
                    </div>
                    
                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Address Reference</label>
                        <div class="p-3 bg-surface-container-low border border-outline-variant rounded-lg">
                            <p class="text-xs text-on-surface-variant leading-relaxed">{{ selectedRecord.address || '-' }}</p>
                        </div>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Notes & Landmarks</label>
                        <div class="p-3 bg-surface-container-low border border-outline-variant rounded-lg min-h-[80px]">
                            <p class="text-xs text-on-surface-variant leading-relaxed whitespace-pre-wrap">{{ selectedRecord.description || '-' }}</p>
                        </div>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Coordinates</label>
                        <span class="font-mono text-xs text-outline">{{ selectedRecord.latitude }}, {{ selectedRecord.longitude }}</span>
                    </div>
                </div>

                <div class="col-span-12 lg:col-span-7 relative border border-outline-variant rounded-xl overflow-hidden min-h-[350px]">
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
:deep(.custom-stop-marker) {
    background: transparent;
    border: none;
}
:deep(.current-location-marker) {
    background: transparent;
    border: none;
}
:deep(.custom-all-stop) {
    background: transparent;
    border: none;
}
:deep(.p-datatable-tbody > tr) {
    cursor: pointer;
}
</style>
