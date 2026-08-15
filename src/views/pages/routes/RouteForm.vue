<script setup lang="ts">
import { ref, onMounted, computed, nextTick, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import { createRoute, getRoute, updateRoute } from '@/service/routes'
import { getVehicleTypeOptions, listVehicles, createVehicle } from '@/service/vehicles'
import { listStops } from '@/service/stops'
import { usePermissions } from '@/composables/usePermissions'
import { useLayout } from '@/layout/composables/layout'
import * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'

const L = (Leaflet as any).default || Leaflet
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { fetchProfile, hasPermission } = usePermissions()
const { layoutState } = useLayout()

const id = computed(() => route.params.id as string | undefined)
const isCreate = computed(() => !id.value)
const loading = ref(false)
const saving = ref(false)
const snapToRoad = ref(true)
const isLoop = ref(false)
const isPathArchitectExpanded = ref(true)

const vehicleTypes = ref<any[]>([])
const vehiclesList = ref<any[]>([])
const availableStops = ref<any[]>([])
const suggestedStops = ref<any[]>([])

const showAllStops = ref(true)
let allStopsMarkers: any[] = []

const vehicleDialog = ref(false)
const vehicleSaving = ref(false)
const vehicleForm = ref({
    name: '',
    code: '',
    vehicle_type_id: null as number | null,
    status: 'active',
    description: ''
})
const vehicleErrors = ref<Record<string, string>>({})
const vehicleStatuses = [
    { label: 'Online', value: 'active', color: '#137333', bg: '#E6F4EA' },
    { label: 'Maintenance', value: 'maintenance', color: '#B06000', bg: '#FEF7E0' },
    { label: 'Offline', value: 'inactive', color: '#C5221F', bg: '#FCE8E6' }
]

const form = ref({
    name: '',
    code: '',
    vehicle_type_ids: [] as number[],
    vehicle_ids: [] as number[],
    color: '#006a69',
    status: 'active',
    continuous_pickup: 1,
    continuous_drop_off: 1,
    polyline: [] as { lat: number, lng: number }[],
    stops: [] as any[]
})

const userClicks = ref<{ lat: number, lng: number }[]>([])
const selectedAnchorIndex = ref<number | null>(null)
const errors = ref<Record<string, string>>({})

const getIcon = (name: string) => {
    const n = name?.toLowerCase() || ''
    if (n.includes('jeepney')) return 'minor_crash'
    if (n.includes('bus')) return 'directions_bus'
    if (n.includes('van')) return 'airport_shuttle'
    return 'directions_car'
}

async function fetchVehiclesForType() {
    if (!form.value.vehicle_type_ids || form.value.vehicle_type_ids.length === 0) {
        vehiclesList.value = []
        form.value.vehicle_ids = []
        return
    }

    try {
        vehiclesList.value = await listVehicles({
            vehicle_type_ids: form.value.vehicle_type_ids,
            status: 'active',
            per_page: 100
        })
    } catch (e) {
        console.error('Failed to fetch vehicles', e)
        vehiclesList.value = []
    }
}

watch(() => form.value.vehicle_type_ids, async (newTypeIds, oldTypeIds) => {
    if (oldTypeIds !== undefined && oldTypeIds !== null) {
        // Keep only vehicles whose vehicle_type_id is in the newTypeIds list
        form.value.vehicle_ids = form.value.vehicle_ids.filter(id => {
            const v = vehiclesList.value.find(item => item.id === id)
            return v && newTypeIds.includes(v.vehicle_type_id)
        })
    }
    await fetchVehiclesForType()
}, { deep: true })

function openNewVehicle() {
    vehicleForm.value = {
        name: '',
        code: '',
        vehicle_type_id: form.value.vehicle_type_ids.length > 0 ? (form.value.vehicle_type_ids[0] ?? null) : null,
        status: 'active',
        description: ''
    }
    vehicleErrors.value = {}
    vehicleDialog.value = true
}

function validateVehicle() {
    vehicleErrors.value = {}
    if (!vehicleForm.value.name?.trim()) {
        vehicleErrors.value.name = 'Name is required'
    }
    if (!vehicleForm.value.vehicle_type_id) {
        vehicleErrors.value.vehicle_type_id = 'Type is required'
    }
    return Object.keys(vehicleErrors.value).length === 0
}

async function handleSaveVehicle() {
    if (!validateVehicle()) return
    
    vehicleSaving.value = true
    try {
        const newVehicle = await createVehicle(vehicleForm.value)
        toast.add({ severity: 'success', summary: 'Success', detail: 'Vehicle created successfully', life: 3000 })
        
        // Refresh vehicles list
        await fetchVehiclesForType()
        
        // Auto-select the newly created vehicle
        form.value.vehicle_ids.push(newVehicle.id)
        
        // Close modal
        vehicleDialog.value = false
    } catch (e) {
        // Errors handled by interceptor
    } finally {
        vehicleSaving.value = false
    }
}

// Map related
const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let polylineLayer: any = null
let pointMarkers: any[] = []
let stopMarkers: any[] = []

async function loadData() {
    loading.value = true
    try {
        const [types, stops] = await Promise.all([
            getVehicleTypeOptions(),
            listStops()
        ])
        vehicleTypes.value = types
        availableStops.value = stops

        if (id.value) {
            const data = await getRoute(id.value)
            form.value = {
                name: data.name,
                code: data.code,
                vehicle_type_ids: data.vehicle_type_ids || [],
                vehicle_ids: data.vehicle_ids || [],
                color: data.color || '#006a69',
                status: data.status,
                continuous_pickup: data.continuous_pickup !== undefined ? data.continuous_pickup : 1,
                continuous_drop_off: data.continuous_drop_off !== undefined ? data.continuous_drop_off : 1,
                polyline: data.polyline || [],
                stops: data.stops || []
            }
            userClicks.value = [...(data.polyline || [])]
            
            // Auto-detect closed loop routes on load
            if (userClicks.value.length > 1) {
                const first = userClicks.value[0]
                const last = userClicks.value[userClicks.value.length - 1]
                if (first && last) {
                    const isClosed = Math.abs(first.lat - last.lat) < 0.0001 && Math.abs(first.lng - last.lng) < 0.0001
                    if (isClosed) {
                        isLoop.value = true
                        userClicks.value.pop()
                    }
                }
            }
            selectedAnchorIndex.value = userClicks.value.length > 0 ? userClicks.value.length - 1 : null
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to load data' })
    } finally {
        loading.value = false
        nextTick(() => initMap())
    }
}

onMounted(async () => {
    // Auto-collapse sidebar to maximize map space
    layoutState.staticMenuInactive = true
    await fetchProfile()
    loadData()
})

onBeforeUnmount(() => {
    if (mapInstance) mapInstance.remove()
    // Restore sidebar layout state
    layoutState.staticMenuInactive = false
})

function initMap() {
    if (!mapContainer.value || mapInstance) return

    const defaultCenter: any = [14.5995, 120.9842]
    const initialCenter: any = form.value.polyline.length > 0 
        ? [form.value.polyline[0]?.lat ?? 14.5995, form.value.polyline[0]?.lng ?? 120.9842]
        : defaultCenter

    mapInstance = L.map(mapContainer.value, { zoomControl: false }).setView(initialCenter, 13)
    
    // Clearer standard OpenStreetMap map layer showing complete street and turn info
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
    }).addTo(mapInstance)

    polylineLayer = L.polyline([], { color: form.value.color, weight: 5, opacity: 0.8 }).addTo(mapInstance)

    // Handle clicking directly on the polyline to insert intermediate draggable control anchors
    polylineLayer.on('click', async (e: any) => {
        L.DomEvent.stopPropagation(e)
        const clickedLatLng = e.latlng
        if (userClicks.value.length >= 2) {
            const insertIdx = findClosestSegmentIndex(clickedLatLng, userClicks.value)
            userClicks.value.splice(insertIdx, 0, { lat: clickedLatLng.lat, lng: clickedLatLng.lng })
            selectedAnchorIndex.value = insertIdx
            await recalculatePath()
        }
    })

    mapInstance.on('click', async (e: any) => {
        const newPoint = { lat: e.latlng.lat, lng: e.latlng.lng }
        if (selectedAnchorIndex.value !== null && selectedAnchorIndex.value >= 0 && selectedAnchorIndex.value < userClicks.value.length) {
            const insertIdx = selectedAnchorIndex.value + 1
            userClicks.value.splice(insertIdx, 0, newPoint)
            selectedAnchorIndex.value = insertIdx
        } else {
            userClicks.value.push(newPoint)
            selectedAnchorIndex.value = userClicks.value.length - 1
        }
        await recalculatePath()
    })

    updateMapElements()

    if (isCreate.value && form.value.polyline.length === 0 && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords
                mapInstance?.setView([latitude, longitude], 15)
            },
            (error) => {
                console.error('Failed to get current location on load:', error)
            }
        )
    }
}

function dist2(v: { lat: number, lng: number }, w: { lat: number, lng: number }): number {
    return Math.pow(v.lat - w.lat, 2) + Math.pow(v.lng - w.lng, 2)
}

function distToSegment(p: { lat: number, lng: number }, v: { lat: number, lng: number }, w: { lat: number, lng: number }): number {
    const l2 = dist2(v, w)
    if (l2 === 0) return dist2(p, v)
    let t = ((p.lat - v.lat) * (w.lat - v.lat) + (p.lng - v.lng) * (w.lng - v.lng)) / l2
    t = Math.max(0, Math.min(1, t))
    return Math.sqrt(dist2(p, { lat: v.lat + t * (w.lat - v.lat), lng: v.lng + t * (w.lng - v.lng) }))
}

function findClosestSegmentIndex(latlng: { lat: number, lng: number }, points: { lat: number, lng: number }[]): number {
    if (points.length < 2) return points.length
    let minD = Infinity
    let insertIdx = points.length

    for (let i = 0; i < points.length - 1; i++) {
        const p1 = points[i]
        const p2 = points[i + 1]
        if (p1 && p2) {
            const d = distToSegment(latlng, p1, p2)
            if (d < minD) {
                minD = d
                insertIdx = i + 1
            }
        }
    }
    return insertIdx
}

async function recalculatePath() {
    const pathPoints = [...userClicks.value]
    if (isLoop.value && pathPoints.length > 1 && pathPoints[0]) {
        pathPoints.push(pathPoints[0])
    }

    if (pathPoints.length < 2) {
        form.value.polyline = [...pathPoints]
    } else if (!snapToRoad.value) {
        form.value.polyline = [...pathPoints]
    } else {
        try {
            const coords = pathPoints.map(p => `${p.lng},${p.lat}`).join(';')
            const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`)
            const data = await res.json()
            if (data.routes?.length > 0) {
                form.value.polyline = data.routes[0].geometry.coordinates.map((c: any) => ({ lat: c[1], lng: c[0] }))
            } else {
                form.value.polyline = [...pathPoints]
            }
        } catch (e) {
            form.value.polyline = [...pathPoints]
        }
    }
    updateMapElements()
    detectSuggestedStops()
}

function updateMapElements() {
    if (!mapInstance || !polylineLayer) return

    const color = form.value.color || '#006a69'
    const path = form.value.polyline.map(p => [p.lat, p.lng])
    polylineLayer.setLatLngs(path).setStyle({ color })

    // Check bounds of selected anchor index
    if (selectedAnchorIndex.value !== null && (selectedAnchorIndex.value >= userClicks.value.length || selectedAnchorIndex.value < 0)) {
        selectedAnchorIndex.value = userClicks.value.length > 0 ? userClicks.value.length - 1 : null
    }

    pointMarkers.forEach(m => m.remove())
    pointMarkers = []
    userClicks.value.forEach((p, index) => {
        const isSelected = selectedAnchorIndex.value === index
        const markerHtml = isSelected
            ? `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2.5px solid white; box-shadow: 0 0 8px ${color}; transition: all 0.15s ease-in-out;"></div>`
            : `<div style="background-color: white; width: 12px; height: 12px; border-radius: 50%; border: 2px solid ${color}; box-shadow: 0 0 5px rgba(0,0,0,0.2); transition: all 0.15s ease-in-out;"></div>`

        const m = L.marker([p.lat, p.lng], { 
            draggable: true,
            icon: L.divIcon({
                className: 'custom-anchor',
                html: markerHtml,
                iconSize: isSelected ? [14, 14] : [12, 12],
                iconAnchor: isSelected ? [7, 7] : [6, 6]
            })
        }).addTo(mapInstance)
        
        m.on('click', (ev: any) => {
            L.DomEvent.stopPropagation(ev)
            if (selectedAnchorIndex.value === index) {
                selectedAnchorIndex.value = null // Toggle off, will fall back to appending to end
            } else {
                selectedAnchorIndex.value = index
            }
            updateMapElements()
        })

        m.on('dragend', async (ev: any) => {
            userClicks.value[index] = { lat: ev.target.getLatLng().lat, lng: ev.target.getLatLng().lng }
            await recalculatePath()
        })

        // Double-click to remove anchor point immediately
        m.on('dblclick', async (ev: any) => {
            L.DomEvent.stopPropagation(ev)
            userClicks.value.splice(index, 1)
            selectedAnchorIndex.value = index > 0 ? index - 1 : (userClicks.value.length > 0 ? 0 : null)
            await recalculatePath()
        })

        // Popup with a click-to-delete button
        m.bindPopup(() => {
            const container = document.createElement('div')
            container.className = 'p-1 flex flex-col gap-1'
            
            const title = document.createElement('div')
            title.innerText = `Anchor #${index + 1}`
            title.className = 'text-[10px] font-bold text-slate-500 uppercase'
            container.appendChild(title)

            const btn = document.createElement('button')
            btn.innerText = 'Delete Anchor'
            btn.className = 'mt-1 px-2 py-1 text-[10px] bg-red-500 hover:bg-red-600 text-white rounded cursor-pointer font-bold border-none transition-colors'
            btn.onclick = async () => {
                userClicks.value.splice(index, 1)
                selectedAnchorIndex.value = index > 0 ? index - 1 : (userClicks.value.length > 0 ? 0 : null)
                await recalculatePath()
            }
            container.appendChild(btn)
            return container
        })

        pointMarkers.push(m)
    })

    stopMarkers.forEach(m => m.remove())
    stopMarkers = []
    form.value.stops.forEach((stop, idx) => {
        const isStart = idx === 0
        const isEnd = idx === form.value.stops.length - 1
        const pinColor = isStart ? '#10B981' : isEnd ? '#EF4444' : color
        const sm = L.marker([stop.latitude, stop.longitude], {
            icon: L.divIcon({
                className: 'custom-stop',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48px" height="48px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${pinColor}"/><circle cx="12" cy="9" r="6" fill="white"/><text x="12" y="9.5" fill="${pinColor}" font-size="8px" font-weight="bold" text-anchor="middle" dominant-baseline="central">${idx + 1}</text></svg>`,
                iconSize: [48, 48],
                iconAnchor: [24, 48]
            })
        }).addTo(mapInstance)
        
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
        stopMarkers.push(sm)
    })
    updateAllStopsMarkers()
}

function updateAllStopsMarkers() {
    allStopsMarkers.forEach(m => m.remove())
    allStopsMarkers = []

    if (!showAllStops.value || !mapInstance) return

    availableStops.value.forEach(stop => {
        const isSequenceStop = form.value.stops.some(s => s.id === stop.id)
        if (isSequenceStop) return

        const sm = L.marker([stop.latitude, stop.longitude], {
            icon: L.divIcon({
                className: 'custom-all-stop',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36px" height="36px" style="filter: drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.25));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#64748b"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="#64748b" transform="translate(7, 4) scale(0.42)"/></svg>`,
                iconSize: [36, 36],
                iconAnchor: [18, 36]
            })
        }).addTo(mapInstance)

        const stopTypes = stop.vehicle_types || []
        let popupHtml = `
            <div style="font-family: 'Geist', sans-serif; padding: 2px; min-width: 150px;">
                <div style="font-size: 11px; font-weight: bold; color: #1e293b; margin-bottom: 2px;">${stop.name}</div>
        `
        if (stop.description) {
            popupHtml += `<div style="font-size: 10px; color: #475569; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 4px; white-space: pre-wrap;">${stop.description}</div>`
        }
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
        allStopsMarkers.push(sm)
    })
}

watch(showAllStops, () => {
    updateAllStopsMarkers()
})

function detectSuggestedStops() {
    if (form.value.polyline.length === 0) {
        suggestedStops.value = []
        return
    }
    const currentIds = form.value.stops.map(s => s.id)
    suggestedStops.value = availableStops.value.filter(s => {
        if (currentIds.includes(s.id)) return false
        return form.value.polyline.some(p => {
            const d = L.latLng(p.lat, p.lng).distanceTo(L.latLng(s.latitude, s.longitude))
            return d < 150
        })
    })
}

function focusStop(stop: any) {
    if (mapInstance && stop.latitude && stop.longitude) {
        mapInstance.setView([stop.latitude, stop.longitude], 16)
    }
}

function addStop(stop: any) {
    if (!form.value.stops.find(s => s.id === stop.id)) {
        form.value.stops.push(stop)
        updateMapElements()
        detectSuggestedStops()
        focusStop(stop)
    }
}

async function save() {
    errors.value = {}
    if (!form.value.name?.trim()) errors.value.name = 'Name is required'
    if (!form.value.vehicle_type_ids || form.value.vehicle_type_ids.length === 0) errors.value.vehicle_type_ids = 'Types are required'
    if (Object.keys(errors.value).length > 0) return

    saving.value = true
    try {
        const payload = { ...form.value, stops: form.value.stops.map(s => s.id) }
        if (id.value) await updateRoute(id.value, payload)
        else await createRoute(payload)
        toast.add({ severity: 'success', summary: 'Success', detail: 'Route saved' })
        router.push('/transport/routes')
    } catch (e) {
        // Errors handled by interceptor
    } finally {
        saving.value = false
    }
}



let currentLocationMarker: any = null

function locateUser() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords
                mapInstance?.setView([latitude, longitude], 15)
                
                if (currentLocationMarker) {
                    currentLocationMarker.setLatLng([latitude, longitude])
                } else {
                    currentLocationMarker = L.marker([latitude, longitude], {
                        icon: L.divIcon({
                            className: 'current-location-marker',
                            html: '<div style="background-color: #3b82f6; width: 14px; height: 14px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(59, 130, 246, 0.5);"></div>',
                            iconSize: [14, 14],
                            iconAnchor: [7, 7]
                        })
                    }).addTo(mapInstance)
                    currentLocationMarker.bindTooltip('Your Current Location')
                }
                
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
</script>

<template>
    <div class="h-[calc(100vh-9rem)] flex overflow-hidden font-geist rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
        <!-- Technical Sidebar -->
        <aside class="w-96 border-r border-outline-variant flex flex-col bg-surface overflow-hidden">
            <div class="p-5 border-b border-outline-variant space-y-5">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2 text-primary">
                        <span class="material-symbols-outlined text-2xl">architecture</span>
                        <h2 class="font-bold text-lg text-on-surface">{{ isCreate ? 'New Route' : 'Edit Route' }}</h2>
                    </div>
                    <Tag :value="form.status" :severity="form.status === 'active' ? 'success' : 'secondary'" class="uppercase text-[10px]" />
                </div>

                <div class="space-y-4">
                    <div class="grid grid-cols-12 gap-3">
                        <div class="col-span-4 space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Code</label>
                            <InputText v-model="form.code" class="w-full !py-1.5 font-mono text-xs" placeholder="R01" :class="{'p-invalid': errors.code}" />
                        </div>
                        <div class="col-span-8 space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Types</label>
                            <MultiSelect v-model="form.vehicle_type_ids" :options="vehicleTypes" optionLabel="name" optionValue="id" placeholder="Select Types" class="w-full !py-0 text-xs" display="chip" :class="{'p-invalid': errors.vehicle_type_ids}" />
                            <small v-if="errors.vehicle_type_ids" class="p-error block text-[10px]">{{ errors.vehicle_type_ids }}</small>
                        </div>
                    </div>

                    <div class="space-y-1">
                        <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Vehicles</label>
                        <div class="flex items-center gap-2">
                            <MultiSelect v-model="form.vehicle_ids" :options="vehiclesList" optionLabel="name" optionValue="id" placeholder="Select Vehicles" class="flex-1 !py-0 text-xs" :disabled="form.vehicle_type_ids.length === 0" display="chip" :filter="true" />
                            <Button 
                                v-if="hasPermission('can_create_vehicles')"
                                type="button" 
                                icon="pi pi-plus" 
                                label="New" 
                                outlined 
                                :disabled="form.vehicle_type_ids.length === 0" 
                                @click="openNewVehicle" 
                                class="!py-1 text-xs shrink-0 h-[32px]" 
                                title="Create New Vehicle" 
                            />
                        </div>
                    </div>

                    <div class="space-y-1">
                        <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Route Name</label>
                        <InputText v-model="form.name" class="w-full !py-1.5 text-sm font-bold" placeholder="e.g. Downtown Express" :class="{'p-invalid': errors.name}" />
                    </div>

                    <div class="flex items-center gap-4">
                        <div class="flex-1 space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Route Color</label>
                            <div class="flex items-center gap-2">
                                <ColorPicker v-model="form.color" @change="updateMapElements" />
                                <span class="font-mono text-xs text-on-surface-variant">#{{ form.color.replace('#','') }}</span>
                            </div>
                        </div>
                        <div class="space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Status</label>
                            <Select v-model="form.status" :options="[{label:'Active', value:'active'},{label:'Inactive', value:'inactive'}]" optionLabel="label" optionValue="value" class="!py-0 text-xs" />
                        </div>
                    </div>

                    <div class="grid grid-cols-2 gap-4">
                        <div class="space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Continuous Pickup</label>
                            <Select 
                                v-model="form.continuous_pickup" 
                                :options="[
                                    {label: 'Not Allowed', value: 1},
                                    {label: 'Allowed Anywhere', value: 0},
                                    {label: 'Phone Agency', value: 2},
                                    {label: 'Coordinate with Driver', value: 3}
                                ]" 
                                optionLabel="label" 
                                optionValue="value" 
                                class="w-full text-xs" 
                            />
                        </div>
                        <div class="space-y-1">
                            <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Continuous Drop-off</label>
                            <Select 
                                v-model="form.continuous_drop_off" 
                                :options="[
                                    {label: 'Not Allowed', value: 1},
                                    {label: 'Allowed Anywhere', value: 0},
                                    {label: 'Phone Agency', value: 2},
                                    {label: 'Coordinate with Driver', value: 3}
                                ]" 
                                optionLabel="label" 
                                optionValue="value" 
                                class="w-full text-xs" 
                            />
                        </div>
                    </div>
                </div>
            </div>

            <!-- Sequence List -->
            <div class="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-6">
                <div class="space-y-3">
                    <div class="flex justify-between items-center">
                        <h3 class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Stop Sequence</h3>
                        <span class="text-[10px] font-mono text-outline">{{ form.stops.length }} Units</span>
                    </div>

                    <div v-if="form.stops.length === 0" class="border border-dashed border-outline-variant rounded-xl p-8 text-center bg-surface-container-low">
                        <span class="material-symbols-outlined text-outline text-3xl mb-2">add_location_alt</span>
                        <p class="text-xs text-on-surface-variant">No stops in sequence.<br/>Use suggestions or picker.</p>
                    </div>

                    <div class="space-y-2">
                        <div v-for="(stop, idx) in form.stops" :key="stop.id" @click="focusStop(stop)" class="flex items-center gap-3 p-3 bg-surface-container-lowest border border-outline-variant rounded-lg group hover:border-primary/40 transition-all cursor-pointer">
                            <div 
                                class="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border shrink-0"
                                :class="idx === 0 ? 'bg-success/10 text-success border-success/30' : 
                                        idx === form.stops.length - 1 ? 'bg-error/10 text-error border-error/30' : 
                                        'bg-primary/5 text-primary border-primary/20'"
                            >
                                {{ idx + 1 }}
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2">
                                    <p class="text-xs font-bold text-on-surface truncate">{{ stop.name }}</p>
                                    <Tag 
                                        v-if="idx === 0 || idx === form.stops.length - 1"
                                        :value="idx === 0 ? 'Start' : 'End'"
                                        :severity="idx === 0 ? 'success' : 'danger'"
                                        class="text-[8px] px-1 py-0 leading-none h-fit shrink-0 uppercase"
                                    />
                                </div>
                                <p class="text-[9px] text-on-surface-variant truncate opacity-60 mt-0.5">{{ stop.address }}</p>
                            </div>
                            <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button @click.stop="form.stops.splice(idx, 1); updateMapElements(); detectSuggestedStops()" class="p-1 hover:text-error transition-colors">
                                    <span class="material-symbols-outlined text-[16px]">close</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Suggestions -->
                <div v-if="suggestedStops.length > 0" class="space-y-3 pt-4 border-t border-outline-variant/30">
                    <div class="flex items-center gap-1.5 text-secondary">
                        <span class="material-symbols-outlined text-[16px]">auto_awesome</span>
                        <h3 class="text-[10px] font-bold uppercase tracking-wider">Proximity Suggestions</h3>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button 
                            v-for="s in suggestedStops" :key="s.id"
                            @click="addStop(s)"
                            class="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface hover:border-secondary hover:text-secondary transition-all text-[10px] font-bold flex items-center gap-1.5"
                        >
                            <span class="material-symbols-outlined text-[14px]">add</span>
                            {{ s.name }}
                        </button>
                    </div>
                </div>

                <div class="pt-2">
                    <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block mb-2">Add Existing Stop</label>
                    <Select :options="availableStops" filter optionLabel="name" placeholder="Search physical stops..." class="w-full !py-0 text-xs" @change="(e:any) => addStop(e.value)" />
                </div>
            </div>

            <div class="p-5 border-t border-outline-variant bg-surface-container-low flex gap-3">
                <button @click="router.push('/transport/routes')" class="flex-1 px-4 py-2 border border-outline-variant rounded-lg text-xs font-bold text-on-surface hover:bg-surface transition-colors">Discard</button>
                <button @click="save" :disabled="saving" class="flex-[2] bg-primary text-white py-2 rounded-lg font-bold text-xs hover:bg-primary-container transition-all shadow-sm flex items-center justify-center gap-2">
                    <i v-if="saving" class="pi pi-spin pi-spinner text-[12px]"></i>
                    {{ isCreate ? 'Commit Route' : 'Update Route' }}
                </button>
            </div>
        </aside>

        <!-- Precision Path Map Area -->
        <main class="flex-1 relative bg-surface-dim">
            <div ref="mapContainer" class="w-full h-full z-0"></div>
            
            <!-- Technical HUD Overlay -->
            <div class="absolute top-6 left-6 z-10 space-y-4">
                <div class="technical-hud border border-outline-variant p-4 rounded-xl shadow-lg w-80 pointer-events-auto transition-all duration-300">
                    <div class="flex items-center justify-between cursor-pointer select-none gap-4 whitespace-nowrap" @click="isPathArchitectExpanded = !isPathArchitectExpanded">
                        <div class="flex items-center gap-2 text-primary whitespace-nowrap">
                            <span class="material-symbols-outlined text-[18px]">polyline</span>
                            <h4 class="text-xs font-bold uppercase tracking-wide whitespace-nowrap">Path Architect</h4>
                        </div>
                        <button type="button" class="text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center p-0.5 rounded-full hover:bg-surface-container">
                            <span class="material-symbols-outlined text-[18px] transition-transform duration-300" :class="{ 'rotate-180': !isPathArchitectExpanded }">expand_less</span>
                        </button>
                    </div>
                    
                    <div v-show="isPathArchitectExpanded" class="mt-3 space-y-3 animate-fadein">
                        <p class="text-[10px] text-on-surface-variant leading-relaxed">
                            Click the map to add anchors. The path auto-aligns to roads. 
                            <strong>Tip:</strong> Click directly on the route line to insert a new draggable anchor.
                        </p>
                        
                        <div class="mt-4 pt-3 border-t border-outline-variant/30 space-y-3">
                            <div class="flex items-center justify-between">
                                <div class="flex items-center gap-2">
                                    <ToggleSwitch v-model="snapToRoad" @change="recalculatePath" />
                                    <span class="text-[10px] font-bold text-on-surface uppercase">Road-Snap</span>
                                </div>
                                <div class="flex gap-2">
                                    <button @click="userClicks.pop(); recalculatePath()" :disabled="userClicks.length === 0" class="w-8 h-8 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-container text-on-surface disabled:opacity-30" title="Undo Last Anchor">
                                        <span class="material-symbols-outlined text-[18px]">undo</span>
                                    </button>
                                    <button @click="userClicks = []; recalculatePath()" :disabled="userClicks.length === 0" class="w-8 h-8 rounded border border-outline-variant flex items-center justify-center hover:bg-surface-container text-error disabled:opacity-30" title="Clear Path">
                                        <span class="material-symbols-outlined text-[18px]">delete_sweep</span>
                                    </button>
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <ToggleSwitch v-model="isLoop" @change="recalculatePath" />
                                <span class="text-[10px] font-bold text-on-surface uppercase">Loop Route (Connect Ends)</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <ToggleSwitch v-model="showAllStops" />
                                <span class="text-[10px] font-bold text-on-surface uppercase">Show All Stops</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div v-if="userClicks.length > 0" class="bg-primary/95 text-white px-4 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-2 shadow-lg backdrop-blur-sm animate-fadein">
                    <span class="material-symbols-outlined text-[14px]">insights</span>
                    {{ form.polyline.length }} GEO-POINTS GENERATED
                </div>
            </div>

            <!-- Map Controls -->
            <div class="absolute top-6 right-6 flex flex-col gap-2 z-10">
                <button @click="showAllStops = !showAllStops" type="button" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm transition-colors" :class="showAllStops ? 'text-primary' : 'text-on-surface-variant'" title="Toggle All Stops Display">
                    <span class="material-symbols-outlined text-[20px]">{{ showAllStops ? 'location_on' : 'location_off' }}</span>
                </button>
                <button @click="mapInstance?.zoomIn()" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-on-surface transition-colors">
                    <span class="material-symbols-outlined">add</span>
                </button>
                <button @click="mapInstance?.zoomOut()" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-on-surface transition-colors">
                    <span class="material-symbols-outlined">remove</span>
                </button>
                <button @click="locateUser" type="button" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-primary transition-colors" title="Locate Current Location">
                    <span class="material-symbols-outlined text-[20px]">my_location</span>
                </button>
            </div>
        </main>
    </div>

    <!-- Create Vehicle Dialog (Modal) -->
    <Dialog v-model:visible="vehicleDialog" header="Create Vehicle" :modal="true" :dismissableMask="true" class="p-fluid sm:w-[500px]">
        <div class="flex flex-col gap-4 mt-4">
            <!-- Name -->
            <div class="flex flex-col gap-2">
                <label class="text-sm font-medium">Vehicle Name</label>
                <InputText v-model="vehicleForm.name" :class="{'p-invalid': vehicleErrors.name}" placeholder="e.g. Bus 102" />
                <small v-if="vehicleErrors.name" class="p-error">{{ vehicleErrors.name }}</small>
            </div>

            <!-- Code -->
            <div class="flex flex-col gap-2">
                <label class="text-sm font-medium">Vehicle Code (ID)</label>
                <InputText v-model="vehicleForm.code" placeholder="e.g. TRN-102" />
            </div>

            <!-- Type -->
            <div class="flex flex-col gap-2">
                <label class="text-sm font-medium">Vehicle Type</label>
                <Select v-model="vehicleForm.vehicle_type_id" :options="vehicleTypes" optionLabel="name" optionValue="id" placeholder="Select a type..." :class="{'p-invalid': vehicleErrors.vehicle_type_id}" />
                <small v-if="vehicleErrors.vehicle_type_id" class="p-error">{{ vehicleErrors.vehicle_type_id }}</small>
            </div>

            <!-- Status -->
            <div class="flex flex-col gap-2">
                <label class="text-sm font-medium">Status</label>
                <div class="grid grid-cols-3 gap-3">
                    <div 
                        v-for="status in vehicleStatuses" 
                        :key="status.value"
                        @click="vehicleForm.status = status.value"
                        class="border rounded-md p-3 flex flex-col items-center gap-2 cursor-pointer transition-colors relative"
                        :class="vehicleForm.status === status.value ? 'border-primary bg-primary/5' : 'border-outline-variant hover:bg-surface-container-low'"
                    >
                        <span class="w-3 h-3 rounded-full" :style="{ backgroundColor: status.color }"></span>
                        <span class="text-xs">{{ status.label }}</span>
                        <div v-if="vehicleForm.status === status.value" class="absolute top-1 right-1">
                            <i class="pi pi-check-circle text-primary text-xs"></i>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Description -->
            <div class="flex flex-col gap-2">
                <label class="text-sm font-medium">Description</label>
                <Textarea v-model="vehicleForm.description" rows="4" autoResize placeholder="Enter optional details..." />
            </div>
        </div>
        
        <template #footer>
            <div class="flex justify-end gap-2 pt-2">
                <Button label="Cancel" icon="pi pi-times" text @click="vehicleDialog = false" />
                <Button label="Save Vehicle" icon="pi pi-check" :loading="vehicleSaving" @click="handleSaveVehicle" />
            </div>
        </template>
    </Dialog>
</template>

<style scoped>
.font-geist {
    font-family: 'Geist', sans-serif;
}
:deep(.leaflet-pane) {
    z-index: 1 !important;
}
:deep(.leaflet-top), :deep(.leaflet-bottom) {
    z-index: 2 !important;
}
:deep(.custom-anchor) {
    background: transparent;
    border: none;
}
:deep(.custom-stop) {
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
.technical-hud {
    background-color: rgba(255, 255, 255, 0.35) !important;
    backdrop-filter: blur(8px) !important;
    -webkit-backdrop-filter: blur(8px) !important;
}
:global(.app-dark) .technical-hud {
    background-color: rgba(30, 30, 30, 0.45) !important;
}
</style>
