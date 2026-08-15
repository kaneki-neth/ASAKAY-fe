<script setup lang="ts">
import { ref, onMounted, nextTick, watch, computed } from 'vue'
import { useRouter } from 'vue-router'
import { FilterMatchMode } from '@primevue/core/api'
import { useToast } from 'primevue/usetoast'
import { listStops, createStop, updateStop, deleteStop } from '@/service/stops'
import { listRoutes } from '@/service/routes'
import { getVehicleTypeOptions } from '@/service/vehicles'
import { usePermissions } from '@/composables/usePermissions'
import { useAppConfirm } from '@/composables/useAppConfirm'
import * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'
import AutoComplete from 'primevue/autocomplete'
import MultiSelect from 'primevue/multiselect'

const L = (Leaflet as any).default || Leaflet

const viewDialog = ref(false)
const selectedRecord = ref<any>({})
const viewMapContainer = ref<HTMLElement | null>(null)
let viewMapInstance: any = null
const toast = useToast()
const { hasPermission, fetchProfile } = usePermissions()
const { confirmDelete } = useAppConfirm()
const router = useRouter()

const stops = ref<any[]>([])

function openMapExplorer() {
    router.push('/transport/routes/map')
}
const loading = ref(false)
const dialog = ref(false)
const dialogLoading = ref(false)

const showAllStops = ref(true)
let allStopsMarkers: any[] = []

const filters = ref({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS }
})

const initialForm = {
    id: null,
    name: '',
    type: 'point',
    latitude: null as number | null,
    longitude: null as number | null,
    place_name: '',
    description: '',
    polygon: [] as { lat: number, lng: number }[],
    vehicle_type_ids: [] as number[]
}

const form = ref({ ...initialForm })
const errors = ref<Record<string, string>>({})
const isCreate = ref(true)

let polygonInstance: any = null
let vertexGroupInstance: any = null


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

const routes = ref<any[]>([])
const vehicleTypes = ref<any[]>([])

const getIcon = (name: string) => {
    const n = name?.toLowerCase() || '';
    if (n.includes('bus')) return 'directions_bus';
    if (n.includes('jeep')) return 'commute';
    if (n.includes('ferry') || n.includes('boat')) return 'directions_boat';
    return 'commute';
};

function getVehicleTypesForStop(stop: any) {
    if (!stop) return []
    const types = new Map<string, any>()
    
    // Explicit vehicle types
    if (stop.vehicle_types && Array.isArray(stop.vehicle_types)) {
        stop.vehicle_types.forEach((type: any) => {
            types.set(type.name, type)
        })
    }
    
    // Implicit from routes
    if (routes.value && routes.value.length > 0) {
        routes.value.forEach(route => {
            const hasStop = route.stops?.some((s: any) => s.id === stop.id)
            if (hasStop && route.vehicle_type) {
                types.set(route.vehicle_type.name, route.vehicle_type)
            }
        })
    }
    
    return Array.from(types.values())
}

const selectedVehicleTypeIds = ref<number[]>([])

const filteredStops = computed(() => {
    if (selectedVehicleTypeIds.value.length === 0) {
        return stops.value
    }
    return stops.value.filter(stop => {
        const stopTypeIds = getVehicleTypesForStop(stop).map((vt: any) => vt.id)
        return selectedVehicleTypeIds.value.some(id => stopTypeIds.includes(id))
    })
})

function clearAllFilters() {
    filters.value.global.value = null
    selectedVehicleTypeIds.value = []
}

async function loadData() {
    loading.value = true
    try {
        const [stopsData, routesData, typesData] = await Promise.all([
            listStops(),
            listRoutes(),
            getVehicleTypeOptions()
        ])
        stops.value = stopsData
        routes.value = routesData
        vehicleTypes.value = typesData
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
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48px" height="48px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#1e3a8a"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="#1e3a8a" transform="translate(7, 4) scale(0.42)"/></svg>`,
                iconSize: [48, 48],
                iconAnchor: [24, 48]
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

function drawPolygonElements() {
    if (!mapInstance) return

    if (polygonInstance) {
        mapInstance.removeLayer(polygonInstance)
        polygonInstance = null
    }
    if (vertexGroupInstance) {
        mapInstance.removeLayer(vertexGroupInstance)
        vertexGroupInstance = null
    }

    if (form.value.type !== 'zone') return

    if (form.value.polygon && form.value.polygon.length > 0) {
        const path = form.value.polygon.map((p: any) => [p.lat, p.lng])
        polygonInstance = L.polygon(path, {
            color: '#10B981',
            fillColor: '#10B981',
            fillOpacity: 0.3,
            weight: 3
        }).addTo(mapInstance)

        vertexGroupInstance = L.layerGroup().addTo(mapInstance)
        form.value.polygon.forEach((pt: any, idx: number) => {
            const vertex = L.circleMarker([pt.lat, pt.lng], {
                radius: 6,
                color: '#3B82F6',
                fillColor: '#FFFFFF',
                fillOpacity: 1,
                weight: 2
            }).addTo(vertexGroupInstance)

            vertex.bindTooltip(`Vertex ${idx + 1}<br/>Click to remove`, { direction: 'top', offset: [0, -5] })
            
            vertex.on('click', (e: any) => {
                L.DomEvent.stopPropagation(e)
                form.value.polygon.splice(idx, 1)
                
                const firstPoint = form.value.polygon[0]
                if (firstPoint) {
                    form.value.latitude = firstPoint.lat
                    form.value.longitude = firstPoint.lng
                } else {
                    form.value.latitude = null
                    form.value.longitude = null
                }
                
                drawPolygonElements()
            })
        })
    }
}

watch(() => form.value.type, () => {
    updateMarker()
})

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
        if (form.value.type === 'zone') {
            drawPolygonElements()
        } else {
            placeMarker(form.value.latitude, form.value.longitude)
        }
    }

    if (isCreate.value && form.value.latitude === null && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords
                if (form.value.type === 'zone') {
                    if (!form.value.polygon) form.value.polygon = []
                    form.value.polygon.push({ lat: latitude, lng: longitude })
                    form.value.latitude = latitude
                    form.value.longitude = longitude
                    drawPolygonElements()
                } else {
                    placeMarker(latitude, longitude)
                    updatePlaceInfo(latitude, longitude)
                }
                mapInstance?.setView([latitude, longitude], 15)
            }
        )
    }

    mapInstance.on('click', async (event: any) => {
        const position = event.latlng
        if (form.value.type === 'zone') {
            if (!form.value.polygon) form.value.polygon = []
            form.value.polygon.push({ lat: position.lat, lng: position.lng })
            if (form.value.polygon.length === 1) {
                form.value.latitude = position.lat
                form.value.longitude = position.lng
            }
            drawPolygonElements()
        } else {
            placeMarker(position.lat, position.lng)
            await updatePlaceInfo(position.lat, position.lng)
        }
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
    if (form.value.type === 'zone') {
        if (markerInstance) {
            mapInstance.removeLayer(markerInstance)
            markerInstance = null
        }
        drawPolygonElements()
        if (form.value.latitude !== null && form.value.longitude !== null) {
            mapInstance?.setView([form.value.latitude, form.value.longitude], 15)
        }
    } else {
        if (polygonInstance) {
            mapInstance.removeLayer(polygonInstance)
            polygonInstance = null
        }
        if (vertexGroupInstance) {
            mapInstance.removeLayer(vertexGroupInstance)
            vertexGroupInstance = null
        }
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
}

function openNew() {
    isCreate.value = true
    form.value = {
        ...initialForm,
        vehicle_type_ids: []
    }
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
        type: data.type || 'point',
        latitude: parseFloat(data.latitude),
        longitude: parseFloat(data.longitude),
        place_name: data.address || `Pin at ${parseFloat(data.latitude).toFixed(4)}, ${parseFloat(data.longitude).toFixed(4)}`,
        description: data.description || '',
        polygon: data.polygon || [],
        vehicle_type_ids: data.vehicle_type_ids || []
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
        polygonInstance = null
        vertexGroupInstance = null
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
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36px" height="36px" style="filter: drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.25));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#64748b"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="#64748b" transform="translate(7, 4) scale(0.42)"/></svg>`,
                iconSize: [36, 36],
                iconAnchor: [18, 36]
            })
        }).addTo(mapInstance)

        const stopTypes = getVehicleTypesForStop(stop)
        let popupHtml = `
            <div style="font-family: 'Geist', sans-serif; padding: 2px; min-width: 150px;">
                <div style="font-size: 11px; font-weight: bold; color: #1e293b; margin-bottom: 2px;">${stop.name}</div>
        `
        if (stop.description) {
            popupHtml += `<div style="font-size: 10px; color: #475569; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 4px; white-space: pre-wrap;">${stop.description}</div>`
        }
        if (stopTypes.length > 0) {
            popupHtml += `<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; border-top: ${stop.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${stop.description ? '0' : '4px'};">`
            stopTypes.forEach(type => {
                popupHtml += `
                    <span style="display: inline-flex; align-items: center; gap: 2px; padding: 2px 6px; background-color: rgba(124, 58, 237, 0.1); color: #7c3aed; font-size: 8px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">
                        <span class="material-symbols-outlined" style="font-size: 10px;">${getIcon(type.name)}</span>
                        ${type.name}
                    </span>
                `
            })
            popupHtml += `</div>`
        } else {
            popupHtml += `<div style="font-size: 9px; color: #64748b; font-style: italic; margin-top: 6px; border-top: ${stop.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${stop.description ? '0' : '4px'};">No stopping vehicles</div>`
        }
        popupHtml += `</div>`

        sm.bindPopup(popupHtml)
        allStopsMarkers.push(sm)
    })
}

watch(showAllStops, () => {
    updateAllStopsMarkers()
})

function validate() {
    errors.value = {}
    if (!form.value.name?.trim()) errors.value.name = 'Name is required'
    
    if (form.value.type === 'zone') {
        if (!form.value.polygon || form.value.polygon.length < 3) {
            errors.value.location = 'Please draw a valid zone polygon on the map with at least 3 vertices'
        }
    } else {
        if (form.value.latitude === null || form.value.longitude === null) {
            errors.value.location = 'Please select a location on the map'
        }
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

    if (selectedRecord.value.type === 'zone' && selectedRecord.value.polygon && selectedRecord.value.polygon.length > 0) {
        const path = selectedRecord.value.polygon.map((p: any) => [p.lat, p.lng])
        L.polygon(path, {
            color: '#ba1a1a',
            fillColor: '#ba1a1a',
            fillOpacity: 0.25,
            weight: 3
        }).addTo(viewMapInstance)
    }

    const marker = L.marker(center, {
        icon: L.divIcon({
            className: 'custom-stop-marker',
            html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48px" height="48px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#ba1a1a"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="#ba1a1a" transform="translate(7, 4) scale(0.42)"/></svg>`,
            iconSize: [48, 48],
            iconAnchor: [24, 48]
        })
    }).addTo(viewMapInstance)

    const stopTypes = getVehicleTypesForStop(selectedRecord.value)
    let popupHtml = `
        <div style="font-family: 'Geist', sans-serif; padding: 2px; min-width: 150px;">
            <div style="font-size: 11px; font-weight: bold; color: #1e293b; margin-bottom: 2px;">${selectedRecord.value.name}</div>
    `
    if (selectedRecord.value.description) {
        popupHtml += `<div style="font-size: 10px; color: #475569; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 4px; white-space: pre-wrap;">${selectedRecord.value.description}</div>`
    }
    if (stopTypes.length > 0) {
        popupHtml += `<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; border-top: ${selectedRecord.value.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${selectedRecord.value.description ? '0' : '4px'};">`
        stopTypes.forEach(type => {
            popupHtml += `
                <span style="display: inline-flex; align-items: center; gap: 2px; padding: 2px 6px; background-color: rgba(124, 58, 237, 0.1); color: #7c3aed; font-size: 8px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">
                    <span class="material-symbols-outlined" style="font-size: 10px;">${getIcon(type.name)}</span>
                    ${type.name}
                </span>
            `
        })
        popupHtml += `</div>`
    } else {
        popupHtml += `<div style="font-size: 9px; color: #64748b; font-style: italic; margin-top: 6px; border-top: ${selectedRecord.value.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${selectedRecord.value.description ? '0' : '4px'};">No stopping vehicles</div>`
    }
    popupHtml += `</div>`

    marker.bindPopup(popupHtml).openPopup()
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
                :value="filteredStops" 
                :loading="loading" 
                v-model:filters="filters" 
                :globalFilterFields="['name', 'address', 'description']"
                @clear="clearAllFilters"
                @refresh="loadData"
            >
                <template #actions>
                    <div class="flex gap-2 items-center">
                        <Button type="button" icon="pi pi-map" label="Map Explorer" outlined @click="openMapExplorer" />
                        <MultiSelect 
                            v-model="selectedVehicleTypeIds" 
                            :options="vehicleTypes" 
                            optionLabel="name" 
                            optionValue="id" 
                            placeholder="Filter by Vehicle Types" 
                            :maxSelectedLabels="2"
                            class="w-56"
                        />
                    </div>
                </template>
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

                <Column field="description" header="Notes & Landmarks" sortable>
                    <template #body="{ data }">
                        <span class="text-xs text-on-surface-variant line-clamp-2 max-w-xs whitespace-pre-wrap">{{ data.description || '-' }}</span>
                    </template>
                </Column>

                <Column field="coords" header="Coordinates">
                    <template #body="{ data }">
                        <span class="font-mono text-[10px] text-outline">{{ parseFloat(data.latitude).toFixed(4) }}, {{ parseFloat(data.longitude).toFixed(4) }}</span>
                    </template>
                </Column>

                <Column header="Vehicle Types" class="w-36 max-w-[150px] !whitespace-normal">
                    <template #body="{ data }">
                        <div class="flex flex-wrap gap-1">
                            <span v-if="getVehicleTypesForStop(data).length === 0" class="text-xs text-on-surface-variant italic">-</span>
                            <span 
                                v-else 
                                v-for="type in getVehicleTypesForStop(data)" 
                                :key="type.id"
                                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[8px] font-bold uppercase tracking-wide border border-primary/10 shrink-0"
                            >
                                <span class="material-symbols-outlined text-[10px]">{{ getIcon(type.name) }}</span>
                                {{ type.name }}
                            </span>
                        </div>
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
                        <label class="text-sm font-medium">Stop Type</label>
                        <Select v-model="form.type" :options="[{label:'Standard Point Stop', value:'point'},{label:'Flexible Zone Area', value:'zone'}]" optionLabel="label" optionValue="value" class="w-full text-xs" />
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

                    <div class="space-y-1">
                        <label class="text-sm font-medium">Stopping Vehicle Types</label>
                        <MultiSelect 
                            v-model="form.vehicle_type_ids" 
                            :options="vehicleTypes" 
                            optionLabel="name" 
                            optionValue="id" 
                            placeholder="Select Vehicle Types" 
                            :maxSelectedLabels="3" 
                            class="w-full text-xs"
                            inputClass="text-xs"
                        />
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
                            <span v-if="!isCreate && form.type === 'point'" class="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded">Draggable Marker</span>
                            <span v-if="form.type === 'zone'" class="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded">Click map to add boundary points</span>
                            
                            <button 
                                v-if="form.type === 'point' && form.latitude !== null && form.longitude !== null"
                                type="button" 
                                @click="removeMarker" 
                                class="text-[10px] text-red-500 hover:bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded transition-colors flex items-center gap-1 font-medium cursor-pointer"
                            >
                                <span class="material-symbols-outlined text-[12px]">delete_sweep</span>
                                Remove Marker
                            </button>
                            
                            <button 
                                v-if="form.type === 'zone' && form.polygon && form.polygon.length > 0"
                                type="button" 
                                @click="form.polygon = []; form.latitude = null; form.longitude = null; drawPolygonElements();" 
                                class="text-[10px] text-red-500 hover:bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded transition-colors flex items-center gap-1 font-medium cursor-pointer"
                            >
                                <span class="material-symbols-outlined text-[12px]">delete_sweep</span>
                                Reset Zone Boundary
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

                    <div class="space-y-1">
                        <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">Stopping Vehicle Types</label>
                        <div class="flex flex-wrap gap-1.5 p-3 bg-surface-container-low border border-outline-variant rounded-lg">
                            <span v-if="getVehicleTypesForStop(selectedRecord).length === 0" class="text-xs text-on-surface-variant italic">No vehicle types stop here</span>
                            <span 
                                v-else 
                                v-for="type in getVehicleTypesForStop(selectedRecord)" 
                                :key="type.id"
                                class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-wider bg-primary/10 text-primary border border-primary/20"
                            >
                                <span class="material-symbols-outlined text-[12px]">{{ getIcon(type.name) }}</span>
                                {{ type.name }}
                            </span>
                        </div>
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

<style>
.p-multiselect-header .p-checkbox {
    overflow: visible !important;
    margin-right: 32px !important;
    position: relative !important;
    cursor: pointer !important;
}
.p-multiselect-header .p-checkbox::after {
    content: "All" !important;
    position: absolute !important;
    left: 24px !important;
    top: 50% !important;
    transform: translateY(-50%) !important;
    font-size: 0.875rem !important;
    font-weight: 600 !important;
    color: var(--text-color, #1e293b) !important;
    white-space: nowrap !important;
}
</style>
