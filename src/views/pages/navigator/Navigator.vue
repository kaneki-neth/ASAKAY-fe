<script setup lang="ts">
import { ref, onMounted, computed, onBeforeUnmount, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import api from '@/service/api'
import { getVehicleTypeOptions } from '@/service/vehicles'
import { listRoutes, getRoute } from '@/service/routes'
import { listStops } from '@/service/stops'
import * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useLayout } from '@/layout/composables/layout'
import AutoComplete from 'primevue/autocomplete'

const L = (Leaflet as any).default || Leaflet

const toast = useToast()
const { layoutState } = useLayout()

const loading = ref(false)
const itineraries = ref<any[]>([])
const selectedItinerary = ref<any>(null)

const origin = ref<{ lat: number, lng: number, name?: string } | null>(null)
const destination = ref<{ lat: number, lng: number, name?: string } | null>(null)
const shouldFocusDestination = ref(false)
const activeInput = ref<'origin' | 'destination' | null>(null)

const originSearchQuery = ref<any>(null)
const destinationSearchQuery = ref<any>(null)
const originSuggestions = ref<any[]>([])
const destinationSuggestions = ref<any[]>([])

watch(origin, (newVal) => {
    if (newVal) {
        originSearchQuery.value = newVal.name || `${newVal.lat.toFixed(4)}, ${newVal.lng.toFixed(4)}`
    } else {
        originSearchQuery.value = null
    }
}, { immediate: true })

watch(destination, (newVal) => {
    if (newVal) {
        destinationSearchQuery.value = newVal.name || `${newVal.lat.toFixed(4)}, ${newVal.lng.toFixed(4)}`
    } else {
        destinationSearchQuery.value = null
    }
}, { immediate: true })

watch(originSearchQuery, (newVal) => {
    if (!newVal) {
        origin.value = null
        activeInput.value = null
        if (originMarker) {
            originMarker.remove()
            originMarker = null
        }
        itineraries.value = []
        selectedItinerary.value = null
        routeLayers?.clearLayers()
    }
})

watch(destinationSearchQuery, (newVal) => {
    if (!newVal) {
        destination.value = null
        activeInput.value = null
        if (destMarker) {
            destMarker.remove()
            destMarker = null
        }
        itineraries.value = []
        selectedItinerary.value = null
        routeLayers?.clearLayers()
    }
})

async function searchOrigin(event: any) {
    const query = event.query
    originSuggestions.value = await searchLocationsApi(query)
}

async function searchDestination(event: any) {
    const query = event.query
    destinationSuggestions.value = await searchLocationsApi(query)
}

async function searchLocationsApi(query: string) {
    if (!query || query.length < 3) return []
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=ph`, {
            headers: { 'Accept-Language': 'en' }
        })
        const data = await res.json()
        return data.map((item: any) => ({
            display_name: item.display_name,
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon)
        }))
    } catch (e) {
        console.error('Geocoding error:', e)
        return []
    }
}

function onSelectOrigin(event: any) {
    const item = event.value
    if (item && item.lat && item.lng) {
        setOrigin(item.lat, item.lng, item.display_name)
        mapInstance?.setView([item.lat, item.lng], 15)
        activeInput.value = null
    }
}

function onSelectDestination(event: any) {
    const item = event.value
    if (item && item.lat && item.lng) {
        setDestination(item.lat, item.lng, item.display_name)
        mapInstance?.setView([item.lat, item.lng], 15)
        activeInput.value = null
    }
}

const vehicleTypes = ref<any[]>([])
const selectedTypeIds = ref<number[]>([])

async function reverseGeocode(lat: number, lng: number) {
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'en' }
        })
        const data = await res.json()
        return data.display_name || `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
    } catch (e) {
        return `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
    }
}

// Map related
const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let originMarker: any = null
let destMarker: any = null
let routeLayers: any = null

// Overlay states
const showRoutesOverlay = ref(false)
const showStopsOverlay = ref(true)
const allRoutes = ref<any[]>([])
const allStops = ref<any[]>([])

let overlayRoutesLayerGroup: any = null
let overlayStopsLayerGroup: any = null
const routeDetailsCache = new Map<number, any>()

const selectedAvailableRoute = ref<any>(null)

const filteredAvailableRoutes = computed(() => {
    return allRoutes.value.filter(route => {
        if (selectedTypeIds.value.length === 0) return true
        const typeIds = route.vehicle_type_ids || (route.vehicle_types ? route.vehicle_types.map((vt: any) => vt.id) : [])
        return typeIds.some((id: number) => selectedTypeIds.value.includes(id))
    })
})

function handleDocumentClick(event: MouseEvent) {
    if (!activeInput.value) return

    const target = event.target as HTMLElement
    const isInsideInput = target.closest('.p-autocomplete') || target.closest('.p-autocomplete-panel')
    const isInsideMap = target.closest('.leaflet-container')

    if (!isInsideInput && !isInsideMap) {
        activeInput.value = null
    }
}

onMounted(async () => {
    document.addEventListener('click', handleDocumentClick)
    // Auto-collapse sidebar to maximize map space
    layoutState.staticMenuInactive = true
    initMap()
    try {
        const [types, routesData, stopsData] = await Promise.all([
            getVehicleTypeOptions(),
            listRoutes(),
            listStops()
        ])
        vehicleTypes.value = types
        allRoutes.value = routesData
        allStops.value = stopsData
        updateOverlayStops()
    } catch (e) {
        console.error('Failed to load initial map data', e)
    }
})

onBeforeUnmount(() => {
    document.removeEventListener('click', handleDocumentClick)
    if (mapInstance) mapInstance.remove()
    // Restore sidebar layout state
    layoutState.staticMenuInactive = false
})

function initMap() {
    if (!mapContainer.value || mapInstance) return

    try {
        const defaultCenter: L.LatLngTuple = [14.5995, 120.9842]
        
        mapInstance = L.map(mapContainer.value, { zoomControl: false }).setView(defaultCenter, 13)
        
        // Clearer standard OpenStreetMap map layer showing complete street and turn info
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap contributors'
        }).addTo(mapInstance)

        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords
                    mapInstance?.setView([latitude, longitude], 15)
                }
            )
        }

        routeLayers = L.layerGroup().addTo(mapInstance)
        overlayRoutesLayerGroup = L.layerGroup().addTo(mapInstance)
        overlayStopsLayerGroup = L.layerGroup().addTo(mapInstance)

        mapInstance.on('click', (e: any) => {
            if (activeInput.value === 'origin') {
                setOrigin(e.latlng.lat, e.latlng.lng)
                activeInput.value = null
            } else if (activeInput.value === 'destination') {
                setDestination(e.latlng.lat, e.latlng.lng)
                activeInput.value = null
            }
        })
    } catch (error) {
        console.error('Failed to initialize map:', error);
    }
}

// Overlay updater functions and watchers
async function fetchRouteDetails(routeId: number) {
    if (routeDetailsCache.has(routeId)) {
        return routeDetailsCache.get(routeId)
    }
    const data = await getRoute(routeId)
    routeDetailsCache.set(routeId, data)
    return data
}

async function updateOverlayRoutes() {
    if (!overlayRoutesLayerGroup) return
    overlayRoutesLayerGroup.clearLayers()

    if (!showRoutesOverlay.value) return

    const filteredRoutes = allRoutes.value.filter(route => {
        if (selectedTypeIds.value.length === 0) return true
        const typeIds = route.vehicle_type_ids || (route.vehicle_types ? route.vehicle_types.map((vt: any) => vt.id) : [])
        return typeIds.some((id: number) => selectedTypeIds.value.includes(id))
    })

    for (const route of filteredRoutes) {
        try {
            let routeData = route
            if (!routeData.polyline || routeData.polyline.length === 0) {
                routeData = await fetchRouteDetails(route.id)
            }

            if (routeData.polyline && routeData.polyline.length > 0) {
                const latlngs = routeData.polyline.map((p: any) => [p.lat, p.lng])
                const polyline = L.polyline(latlngs, {
                    color: routeData.color || '#006a69',
                    weight: 4,
                    opacity: 0.6
                }).addTo(overlayRoutesLayerGroup)

                const vehicleList = routeData.vehicles?.map((v: any) => v.code || v.name).join(', ')
                const vehicleInfo = vehicleList ? ` • Vehicles: ${vehicleList}` : ''

                polyline.bindTooltip(`
                    <div class="font-geist p-1">
                        <div class="font-bold text-xs text-primary flex items-center gap-1 mb-0.5">
                            ${routeData.vehicle_types?.map((vt: any) => `<span class="material-symbols-outlined text-[12px]">${getIcon(vt.name)}</span>`).join(' ') || ''}
                            ${routeData.vehicle_types?.map((vt: any) => vt.name).join('/') || 'Route'}
                        </div>
                        <div class="font-bold text-sm text-on-surface">${routeData.name}</div>
                        <div class="text-[10px] text-on-surface-variant mt-0.5">${routeData.stops?.length || 0} stops • Code: ${routeData.code || '-'}${vehicleInfo}</div>
                    </div>
                `, {
                    sticky: true,
                    className: 'route-overlay-tooltip-custom'
                })
            }
        } catch (error) {
            console.error(`Failed to draw route ${route.id}:`, error)
        }
    }
}

function updateOverlayStops() {
    if (!overlayStopsLayerGroup) return
    overlayStopsLayerGroup.clearLayers()

    if (!showStopsOverlay.value) return

    allStops.value.forEach(stop => {
        const lat = parseFloat(stop.latitude)
        const lng = parseFloat(stop.longitude)
        if (isNaN(lat) || isNaN(lng)) return

        const sm = L.marker([lat, lng], {
            icon: L.divIcon({
                className: 'custom-all-stop',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36px" height="36px" style="filter: drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.25));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#7c3aed"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="#7c3aed" transform="translate(7, 4) scale(0.42)"/></svg>`,
                iconSize: [36, 36],
                iconAnchor: [18, 36]
            })
        }).addTo(overlayStopsLayerGroup)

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
    })
}

async function selectAvailableRoute(route: any) {
    if (selectedAvailableRoute.value?.id === route.id) {
        selectedAvailableRoute.value = null
        if (overlayRoutesLayerGroup) overlayRoutesLayerGroup.clearLayers()
        if (showRoutesOverlay.value) {
            updateOverlayRoutes()
        }
        return
    }

    selectedAvailableRoute.value = route
    if (overlayRoutesLayerGroup) {
        overlayRoutesLayerGroup.clearLayers()
        
        let routeData = route
        if (!routeData.polyline || routeData.polyline.length === 0) {
            routeData = await fetchRouteDetails(route.id)
        }

        if (routeData.polyline && routeData.polyline.length > 0) {
            const latlngs = routeData.polyline.map((p: any) => [p.lat, p.lng])
            const polyline = L.polyline(latlngs, {
                color: routeData.color || '#006a69',
                weight: 6,
                opacity: 0.9
            }).addTo(overlayRoutesLayerGroup)

            const vehicleList = routeData.vehicles?.map((v: any) => v.code || v.name).join(', ')
            const vehicleInfo = vehicleList ? ` • Vehicles: ${vehicleList}` : ''

            polyline.bindTooltip(`
                <div class="font-geist p-1">
                    <div class="font-bold text-xs text-primary flex items-center gap-1 mb-0.5">
                        ${routeData.vehicle_types?.map((vt: any) => `<span class="material-symbols-outlined text-[12px]">${getIcon(vt.name)}</span>`).join(' ') || ''}
                        ${routeData.vehicle_types?.map((vt: any) => vt.name).join('/') || 'Route'}
                    </div>
                    <div class="font-bold text-sm text-on-surface">${routeData.name}</div>
                    <div class="text-[10px] text-on-surface-variant mt-0.5">${routeData.stops?.length || 0} stops • Code: ${routeData.code || '-'}${vehicleInfo}</div>
                </div>
            `, {
                sticky: true,
                className: 'route-overlay-tooltip-custom'
            })

            mapInstance.fitBounds(polyline.getBounds(), { padding: [40, 40] })
            showRoutesOverlay.value = true
        }
    }
}

watch([showRoutesOverlay, selectedTypeIds], async () => {
    await updateOverlayRoutes()
}, { deep: true })

watch(showStopsOverlay, () => {
    updateOverlayStops()
})

async function setOrigin(lat: number, lng: number, preResolvedName?: string) {
    origin.value = { lat, lng, name: preResolvedName || `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}` }
    if (originMarker) originMarker.remove()
    originMarker = L.marker([lat, lng], {
        draggable: true,
        icon: L.divIcon({
            className: 'custom-anchor-icon',
            html: `<div style="display: flex; flex-direction: column; align-items: center; width: 80px; height: 50px;">
                <span style="background-color: #1e3a8a; color: white; font-family: 'Geist', sans-serif; font-size: 8px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0px 2px 4px rgba(0,0,0,0.25); text-transform: uppercase; margin-bottom: 1px; border: 1px solid rgba(255,255,255,0.2); pointer-events: none; white-space: nowrap;">Start</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#1e3a8a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>`,
            iconSize: [80, 50],
            iconAnchor: [40, 50]
        })
    }).addTo(mapInstance)

    originMarker.on('dragend', async () => {
        const latlng = originMarker.getLatLng()
        origin.value = { lat: latlng.lat, lng: latlng.lng, name: `Pin at ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}` }
        const resolved = await reverseGeocode(latlng.lat, latlng.lng)
        if (resolved) {
            origin.value = { ...origin.value, name: resolved }
        }
        checkAndNavigate()
    })
    
    if (!preResolvedName) {
        const resolved = await reverseGeocode(lat, lng)
        if (resolved) {
            origin.value = { ...origin.value, name: resolved }
        }
    }
    checkAndNavigate()
}

async function setDestination(lat: number, lng: number, preResolvedName?: string) {
    destination.value = { lat, lng, name: preResolvedName || `Pin at ${lat.toFixed(4)}, ${lng.toFixed(4)}` }
    if (destMarker) destMarker.remove()
    destMarker = L.marker([lat, lng], {
        draggable: true,
        icon: L.divIcon({
            className: 'custom-anchor-icon',
            html: `<div style="display: flex; flex-direction: column; align-items: center; width: 80px; height: 50px;">
                <span style="background-color: #ba1a1a; color: white; font-family: 'Geist', sans-serif; font-size: 8px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0px 2px 4px rgba(0,0,0,0.25); text-transform: uppercase; margin-bottom: 1px; border: 1px solid rgba(255,255,255,0.2); pointer-events: none; white-space: nowrap;">Destination</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ba1a1a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>`,
            iconSize: [80, 50],
            iconAnchor: [40, 50]
        })
    }).addTo(mapInstance)

    destMarker.on('dragend', async () => {
        const latlng = destMarker.getLatLng()
        destination.value = { lat: latlng.lat, lng: latlng.lng, name: `Pin at ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}` }
        const resolved = await reverseGeocode(latlng.lat, latlng.lng)
        if (resolved) {
            destination.value = { ...destination.value, name: resolved }
        }
        checkAndNavigate()
    })
    
    if (!preResolvedName) {
        const resolved = await reverseGeocode(lat, lng)
        if (resolved) {
            destination.value = { ...destination.value, name: resolved }
        }
    }
    shouldFocusDestination.value = true
    mapInstance?.setView([lat, lng], 15)
    checkAndNavigate()
}

function resetPoints() {
    origin.value = null
    destination.value = null
    shouldFocusDestination.value = false
    activeInput.value = null
    if (originMarker) originMarker.remove()
    if (destMarker) destMarker.remove()
    itineraries.value = []
    selectedItinerary.value = null
    routeLayers?.clearLayers()
}

function swapPoints() {
    const temp = origin.value
    origin.value = destination.value
    destination.value = temp
    
    const tempMarker = originMarker
    originMarker = destMarker
    destMarker = tempMarker
    
    if (originMarker) {
        originMarker.setIcon(L.divIcon({
            className: 'custom-anchor-icon',
            html: `<div style="display: flex; flex-direction: column; align-items: center; width: 80px; height: 50px;">
                <span style="background-color: #1e3a8a; color: white; font-family: 'Geist', sans-serif; font-size: 8px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0px 2px 4px rgba(0,0,0,0.25); text-transform: uppercase; margin-bottom: 1px; border: 1px solid rgba(255,255,255,0.2); pointer-events: none; white-space: nowrap;">Start</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#1e3a8a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>`,
            iconSize: [80, 50],
            iconAnchor: [40, 50]
        }))
        originMarker.off('dragend')
        originMarker.on('dragend', async () => {
            const latlng = originMarker.getLatLng()
            origin.value = { lat: latlng.lat, lng: latlng.lng, name: `Pin at ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}` }
            const resolved = await reverseGeocode(latlng.lat, latlng.lng)
            if (resolved) origin.value = { ...origin.value, name: resolved }
            checkAndNavigate()
        })
    }
    
    if (destMarker) {
        destMarker.setIcon(L.divIcon({
            className: 'custom-anchor-icon',
            html: `<div style="display: flex; flex-direction: column; align-items: center; width: 80px; height: 50px;">
                <span style="background-color: #ba1a1a; color: white; font-family: 'Geist', sans-serif; font-size: 8px; font-weight: bold; padding: 2px 6px; border-radius: 4px; box-shadow: 0px 2px 4px rgba(0,0,0,0.25); text-transform: uppercase; margin-bottom: 1px; border: 1px solid rgba(255,255,255,0.2); pointer-events: none; white-space: nowrap;">Destination</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ba1a1a" width="30px" height="30px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </div>`,
            iconSize: [80, 50],
            iconAnchor: [40, 50]
        }))
        destMarker.off('dragend')
        destMarker.on('dragend', async () => {
            const latlng = destMarker.getLatLng()
            destination.value = { lat: latlng.lat, lng: latlng.lng, name: `Pin at ${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}` }
            const resolved = await reverseGeocode(latlng.lat, latlng.lng)
            if (resolved) destination.value = { ...destination.value, name: resolved }
            checkAndNavigate()
        })
    }
    
    checkAndNavigate()
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3; // metres
    const phi1 = lat1 * Math.PI/180;
    const phi2 = lat2 * Math.PI/180;
    const deltaPhi = (lat2-lat1) * Math.PI/180;
    const deltaLambda = (lon2-lon1) * Math.PI/180;

    const a = Math.sin(deltaPhi/2) * Math.sin(deltaPhi/2) +
              Math.cos(phi1) * Math.cos(phi2) *
              Math.sin(deltaLambda/2) * Math.sin(deltaLambda/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // in meters
}

function findClosestPointOnPolyline(polyline: {lat: number, lng: number}[], target: {lat: number, lng: number}) {
    let minDistance = Infinity
    let closestIndex = -1
    let closestPoint = { lat: 0, lng: 0 }

    polyline.forEach((point, index) => {
        const d = haversineDistance(point.lat, point.lng, target.lat, target.lng)
        if (d < minDistance) {
            minDistance = d
            closestIndex = index
            closestPoint = point
        }
    })

    return { index: closestIndex, distance: minDistance, point: closestPoint }
}

async function computeClientSideItineraries(orig: {lat: number, lng: number}, dest: {lat: number, lng: number}) {
    const list: any[] = []

    const activeRoutes = allRoutes.value.filter(route => {
        if (selectedTypeIds.value.length === 0) return true
        const typeIds = route.vehicle_type_ids || (route.vehicle_types ? route.vehicle_types.map((vt: any) => vt.id) : [])
        return typeIds.some((id: number) => selectedTypeIds.value.includes(id))
    })

    for (const route of activeRoutes) {
        try {
            let routeData = route
            if (!routeData.polyline || routeData.polyline.length === 0) {
                routeData = await fetchRouteDetails(route.id)
            }
            if (!routeData.polyline || routeData.polyline.length < 2) continue

            const closeToOrig = findClosestPointOnPolyline(routeData.polyline, orig)
            const closeToDest = findClosestPointOnPolyline(routeData.polyline, dest)

            // Board within 400m, alight within 400m of the polyline
            if (closeToOrig.distance <= 400 && closeToDest.distance <= 400) {
                // Direction of travel validation
                if (closeToOrig.index < closeToDest.index) {
                    const segmentPolyline = routeData.polyline.slice(closeToOrig.index, closeToDest.index + 1)
                    
                    const walkDist1 = closeToOrig.distance
                    const walkDist2 = closeToDest.distance
                    
                    let rideDist = 0
                    for (let i = 0; i < segmentPolyline.length - 1; i++) {
                        rideDist += haversineDistance(
                            segmentPolyline[i].lat, segmentPolyline[i].lng,
                            segmentPolyline[i+1].lat, segmentPolyline[i+1].lng
                        )
                    }

                    // Walk at 1.4 m/s, vehicle at 8 m/s
                    const walkTimeMin = Math.round(((walkDist1 + walkDist2) / 1.4) / 60)
                    const rideTimeMin = Math.round((rideDist / 8) / 60)
                    const totalTimeMin = Math.max(5, walkTimeMin + rideTimeMin)

                    // Find nearest stop for visual drop-off reference
                    const routeStops = routeData.stops || []
                    const fromStop = routeStops.reduce((closest: any, stop: any) => {
                        const stopLat = parseFloat(stop.latitude)
                        const stopLng = parseFloat(stop.longitude)
                        const d = haversineDistance(stopLat, stopLng, orig.lat, orig.lng)
                        if (!closest || d < closest.distance) {
                            return { name: stop.name, distance: d }
                        }
                        return closest
                    }, null)

                    const segments = [
                        {
                            type: 'walk',
                            start: { lat: orig.lat, lng: orig.lng },
                            end: closeToOrig.point,
                            instruction: `Walk ${Math.round(walkDist1)}m to boarding point on ${routeData.name}`
                        },
                        {
                            type: 'ride',
                            route_name: routeData.name,
                            route_color: routeData.color || '#006a69',
                            vehicle_type_name: routeData.vehicle_types?.map((vt: any) => vt.name).join('/') || 'Vehicle',
                            polyline: segmentPolyline,
                            start: closeToOrig.point,
                            end: closeToDest.point,
                            from_stop: fromStop ? fromStop.name : null,
                            instruction: `Ride ${routeData.vehicle_types?.map((vt: any) => vt.name).join('/') || 'Vehicle'} (${routeData.name}) for ${Math.round(rideDist/100)/10} km`
                        },
                        {
                            type: 'walk',
                            start: closeToDest.point,
                            end: { lat: dest.lat, lng: dest.lng },
                            instruction: `Alight and walk ${Math.round(walkDist2)}m to destination`
                        }
                    ]

                    list.push({
                        description: `Take ${routeData.name} (${routeData.vehicle_types?.map((vt: any) => vt.name).join('/') || 'vehicle'}).`,
                        duration: totalTimeMin,
                        segments
                    })
                }
            }
        } catch (e) {
            console.error('Error computing client-side route segment:', e)
        }
    }

    return list.sort((a, b) => a.duration - b.duration)
}

async function checkAndNavigate() {
    if (origin.value && destination.value) {
        loading.value = true
        try {
            const res = await api.post('/navigate', {
                origin_lat: origin.value.lat,
                origin_lng: origin.value.lng,
                dest_lat: destination.value.lat,
                dest_lng: destination.value.lng,
                vehicle_type_ids: selectedTypeIds.value.length > 0 ? selectedTypeIds.value : null
            }, { skipErrorToast: true } as any)
            itineraries.value = res.data?.data ?? []
            if (itineraries.value.length > 0) {
                selectItinerary(itineraries.value[0])
            } else {
                const clientIti = await computeClientSideItineraries(origin.value, destination.value)
                if (clientIti.length > 0) {
                    itineraries.value = clientIti
                    selectItinerary(clientIti[0])
                    toast.add({
                        severity: 'info',
                        summary: 'Flexible Routing Active',
                        detail: 'Found matching route lines passing near your coordinates.',
                        life: 3000
                    })
                } else {
                    itineraries.value = []
                    selectedItinerary.value = null
                    routeLayers?.clearLayers()
                }
            }
        } catch (e: any) {
            try {
                const clientIti = await computeClientSideItineraries(origin.value, destination.value)
                if (clientIti.length > 0) {
                    itineraries.value = clientIti
                    selectItinerary(clientIti[0])
                    toast.add({
                        severity: 'info',
                        summary: 'Flexible Routing Active',
                        detail: 'Found matching route lines passing near your coordinates.',
                        life: 3000
                    })
                } else {
                    itineraries.value = []
                    selectedItinerary.value = null
                    routeLayers?.clearLayers()
                }
            } catch (fallbackErr) {
                itineraries.value = []
                selectedItinerary.value = null
                routeLayers?.clearLayers()
            }
        } finally {
            loading.value = false
        }
    }
}

function toggleType(id: number) {
    const idx = selectedTypeIds.value.indexOf(id)
    if (idx > -1) selectedTypeIds.value.splice(idx, 1)
    else selectedTypeIds.value.push(id)
    checkAndNavigate()
}

function selectItinerary(iti: any) {
    selectedItinerary.value = iti
    drawItinerary(iti)
}

function drawItinerary(iti: any) {
    if (!mapInstance || !routeLayers) return
    routeLayers.clearLayers()

    const bounds: any[] = []

    iti.segments.forEach((seg: any) => {
        if (seg.type === 'walk') {
            L.polyline([[seg.start.lat, seg.start.lng], [seg.end.lat, seg.end.lng]], {
                color: '#94A3B8',
                dashArray: '5, 10',
                weight: 3
            }).addTo(routeLayers!)
            bounds.push([seg.start.lat, seg.start.lng], [seg.end.lat, seg.end.lng])
        } else if (seg.type === 'ride' && seg.polyline) {
            const path = seg.polyline.map((p: any) => [p.lat, p.lng])
            L.polyline(path, {
                color: seg.route_color,
                weight: 6,
                opacity: 0.8
            }).addTo(routeLayers!)
            path.forEach((p: any) => bounds.push(p))
        }
    })

    if (bounds.length > 0) {
        if (shouldFocusDestination.value && destination.value) {
            mapInstance.setView([destination.value.lat, destination.value.lng], 15)
            shouldFocusDestination.value = false
        } else {
            mapInstance.fitBounds(bounds, { padding: [50, 50] })
        }
    }
}

const getIcon = (name: string) => {
    const n = name.toLowerCase();
    if (n.includes('bus')) return 'directions_bus';
    if (n.includes('jeep')) return 'commute';
    if (n.includes('ferry') || n.includes('boat')) return 'directions_boat';
    return 'commute';
};

function getSegmentVehicleType(seg: any) {
    if (seg.vehicle_type_name) return seg.vehicle_type_name
    const route = allRoutes.value.find(r => r.name === seg.route_name || r.id === seg.route_id)
    return route?.vehicle_types?.map((vt: any) => vt.name).join('/') || null
}

function getItineraryVehicleTypes(iti: any): string[] {
    const types = new Set<string>()
    iti.segments.forEach((seg: any) => {
        if (seg.type === 'ride') {
            const vt = getSegmentVehicleType(seg)
            if (vt) types.add(vt)
        }
    })
    return Array.from(types)
}

let currentLocationMarker: any = null

function locateUser() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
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
        <!-- Explorer Sidebar -->
        <aside class="w-80 border-r border-outline-variant flex flex-col bg-surface overflow-hidden">
            <div class="p-5 border-b border-outline-variant space-y-5">
                <div class="flex items-center gap-2 text-primary">
                    <span class="material-symbols-outlined text-2xl">explore</span>
                    <h2 class="font-bold text-lg text-on-surface">Route Explorer</h2>
                </div>

                <!-- Point Inputs -->
                <div class="space-y-4">
                    <div class="space-y-1">
                        <div class="flex items-center justify-between mb-1">
                            <div class="flex items-center gap-1.5">
                                <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings: 'FILL' 1;">trip_origin</span>
                                <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block leading-none">Origin</label>
                            </div>
                            <span v-if="activeInput === 'origin'" class="text-[9px] text-primary font-bold animate-pulse">Click map to set</span>
                        </div>
                        <AutoComplete 
                            v-model="originSearchQuery" 
                            :suggestions="originSuggestions" 
                            optionLabel="display_name" 
                            placeholder="Search starting point..." 
                            @complete="searchOrigin" 
                            @item-select="onSelectOrigin"
                            @focus="activeInput = 'origin'"
                            @click="activeInput = 'origin'"
                            showClear
                            class="w-full"
                            :inputClass="[
                                'w-full pl-3 pr-4 py-2 text-sm transition-colors border rounded-lg focus:outline-none',
                                activeInput === 'origin' 
                                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20' 
                                    : 'bg-surface-container-low border-outline-variant focus:border-primary'
                            ]"
                        />
                    </div>

                    <div class="flex justify-center -my-3.5 relative z-10">
                        <button @click="swapPoints" class="w-7 h-7 bg-surface border border-outline-variant rounded-full flex items-center justify-center hover:bg-surface-container-low transition-colors shadow-sm">
                            <span class="material-symbols-outlined text-[16px] text-outline">swap_vert</span>
                        </button>
                    </div>

                    <div class="space-y-1">
                        <div class="flex items-center justify-between mb-1">
                            <div class="flex items-center gap-1.5">
                                <span class="material-symbols-outlined text-error text-[14px]" style="font-variation-settings: 'FILL' 1;">location_on</span>
                                <label class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block leading-none">Destination</label>
                            </div>
                            <span v-if="activeInput === 'destination'" class="text-[9px] text-error font-bold animate-pulse">Click map to set</span>
                        </div>
                        <AutoComplete 
                            v-model="destinationSearchQuery" 
                            :suggestions="destinationSuggestions" 
                            optionLabel="display_name" 
                            placeholder="Search destination..." 
                            @complete="searchDestination" 
                            @item-select="onSelectDestination"
                            @focus="activeInput = 'destination'"
                            @click="activeInput = 'destination'"
                            showClear
                            class="w-full"
                            :inputClass="[
                                'w-full pl-3 pr-4 py-2 text-sm transition-colors border rounded-lg focus:outline-none',
                                activeInput === 'destination' 
                                    ? 'border-error bg-error/5 ring-1 ring-error/20' 
                                    : 'bg-surface-container-low border-outline-variant focus:border-primary'
                            ]"
                        />
                    </div>
                </div>

                <!-- Vehicle Type Filters -->
                <div class="space-y-2">
                    <span class="font-bold text-on-surface text-lg block m-0 p-0 leading-none">Vehicle Type</span>
                    <div class="flex flex-wrap gap-2">
                        <button 
                            v-for="type in vehicleTypes" 
                            :key="type.id"
                            @click="toggleType(type.id)"
                            class="flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold transition-all"
                            :class="selectedTypeIds.includes(type.id) ? 'bg-primary/10 border-primary text-primary' : 'bg-surface border-outline-variant text-on-surface-variant hover:bg-surface-container-low'"
                        >
                            <span class="material-symbols-outlined text-[14px]">{{ getIcon(type.name) }}</span>
                            {{ type.name }}
                        </button>
                    </div>
                </div>
            </div>

            <!-- Results List -->
            <div class="flex-1 overflow-y-auto p-5 custom-scrollbar">
                <div v-if="loading" class="flex flex-col items-center justify-center h-full gap-3 py-10">
                    <i class="pi pi-spin pi-spinner text-2xl text-primary"></i>
                    <p class="text-xs text-on-surface-variant font-medium">Calculating best path...</p>
                </div>

                <div v-else class="space-y-6">
                    <!-- Search Results Section -->
                    <div v-if="itineraries.length > 0" class="space-y-4">
                        <p class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Recommended Routes</p>
                        <div 
                            v-for="(iti, idx) in itineraries" 
                            :key="idx"
                            @click="selectItinerary(iti)"
                            class="p-4 rounded-xl border border-outline-variant cursor-pointer transition-all hover:shadow-md"
                            :class="selectedItinerary === iti ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'bg-surface-container-lowest hover:border-outline'"
                        >
                            <div class="flex justify-between items-start mb-3">
                                <div class="flex flex-col gap-1.5">
                                    <span class="px-2 py-0.5 bg-secondary/10 text-secondary text-[10px] font-bold uppercase rounded w-fit">Fastest</span>
                                    <div class="flex flex-wrap gap-1 mt-1">
                                        <span v-for="vt in getItineraryVehicleTypes(iti)" :key="vt" class="px-2 py-0.5 bg-primary/10 text-primary text-[9px] font-bold uppercase rounded flex items-center gap-1">
                                            <span class="material-symbols-outlined text-[12px]">{{ getIcon(vt) }}</span>
                                            {{ vt }}
                                        </span>
                                    </div>
                                </div>
                                <div class="text-right">
                                    <p class="text-lg font-bold text-primary leading-none">{{ iti.duration || 42 }} min</p>
                                    <p class="text-[9px] text-on-surface-variant uppercase font-bold mt-1">Est. Time</p>
                                </div>
                            </div>
                            <h4 class="font-bold text-sm text-on-surface mb-1">{{ iti.type === 'otp' ? 'Multimodal Connection' : 'Direct Connection' }}</h4>
                            <p class="text-xs text-on-surface-variant leading-relaxed">{{ iti.description }}</p>
                            
                            <div v-if="selectedItinerary === iti" class="mt-4 space-y-4 pt-4 border-t border-outline-variant/30">
                                <div v-for="(seg, sidx) in iti.segments" :key="sidx" class="flex gap-3 relative">
                                    <div v-if="Number(sidx) < iti.segments.length - 1" class="absolute left-2.5 top-6 bottom-[-16px] w-0.5 border-l-2 border-dashed border-outline-variant"></div>
                                    <div class="w-5 h-5 rounded-full flex items-center justify-center shrink-0 z-10 shadow-sm"
                                         :style="{ backgroundColor: seg.type === 'walk' ? '#f4f3fa' : seg.route_color, color: seg.type === 'walk' ? '#757682' : 'white' }">
                                        <span class="material-symbols-outlined text-[12px] font-bold">
                                            {{ seg.type === 'walk' ? 'directions_walk' : getIcon(seg.route_name || '') }}
                                        </span>
                                    </div>
                                    <div>
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            <p class="text-xs font-bold text-on-surface">{{ seg.instruction }}</p>
                                            <span v-if="seg.type === 'ride' && getSegmentVehicleType(seg)" class="px-1.5 py-0.5 bg-primary/10 text-primary text-[8px] font-bold uppercase rounded leading-none">
                                                {{ getSegmentVehicleType(seg) }}
                                            </span>
                                        </div>
                                        <p v-if="seg.from_stop" class="text-[10px] text-on-surface-variant mt-0.5">From {{ seg.from_stop }}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div v-else-if="origin && destination" class="flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-outline-variant rounded-xl bg-surface-container-low">
                        <span class="material-symbols-outlined text-3xl text-outline mb-2">map_off</span>
                        <h4 class="font-bold text-on-surface text-xs">No routes found</h4>
                        <p class="text-[11px] text-on-surface-variant mt-1 leading-relaxed">Try adjusting your vehicle type filters or selecting points near major routes.</p>
                    </div>

                    <div v-else class="flex flex-col items-center justify-center text-center py-8 px-4 border border-dashed border-outline-variant rounded-xl bg-surface-container-low">
                        <div class="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-3">
                            <span class="material-symbols-outlined text-2xl text-outline">location_searching</span>
                        </div>
                        <h4 class="font-bold text-on-surface text-xs">Start your journey</h4>
                        <p class="text-[11px] text-on-surface-variant mt-1 leading-relaxed">Click anywhere on the map to set your origin and destination points.</p>
                    </div>

                    <!-- Separator -->
                    <div class="border-t border-outline-variant/60 my-4"></div>

                    <!-- All Available Routes Section -->
                    <div class="space-y-3">
                        <p class="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">All Available Routes</p>
                        <div v-if="filteredAvailableRoutes.length === 0" class="text-xs text-on-surface-variant italic py-2 text-center">
                            No routes available for the selected vehicle type.
                        </div>
                        <div v-else class="space-y-2">
                            <div 
                                v-for="route in filteredAvailableRoutes" 
                                :key="route.id"
                                @click="selectAvailableRoute(route)"
                                class="flex items-center justify-between p-2.5 rounded-lg border border-outline-variant cursor-pointer transition-all hover:bg-surface-container-low"
                                :class="selectedAvailableRoute?.id === route.id ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'bg-surface-container-lowest hover:border-outline'"
                            >
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <div class="w-2 h-6 rounded-full shrink-0" :style="{ backgroundColor: route.color || '#ddd' }"></div>
                                    <div class="min-w-0">
                                        <p class="text-xs font-bold text-on-surface truncate leading-none">{{ route.name }}</p>
                                        <div class="flex flex-wrap items-center gap-1.5 mt-1">
                                            <span v-if="!route.vehicle_types || route.vehicle_types.length === 0" class="text-[9px] text-on-surface-variant italic">-</span>
                                            <span 
                                                v-else 
                                                v-for="type in route.vehicle_types" 
                                                :key="type.id"
                                                class="inline-flex items-center gap-0.5 text-on-surface-variant text-[9px] font-medium uppercase shrink-0"
                                            >
                                                <span class="material-symbols-outlined text-[10px]">{{ getIcon(type.name) }}</span>
                                                {{ type.name }}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <span class="font-mono text-[9px] bg-surface-container px-1.5 py-0.5 rounded border border-outline-variant/50 shrink-0">{{ route.code || '-' }}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="selectedItinerary" class="p-4 border-t border-outline-variant bg-surface-container-low">
                <button class="w-full bg-primary text-white py-2.5 rounded-lg font-bold text-sm hover:bg-primary-container transition-colors flex items-center justify-center gap-2 shadow-sm">
                    <span class="material-symbols-outlined text-[18px]">navigation</span>
                    Start Navigation
                </button>
            </div>
        </aside>

        <!-- Map Area -->
        <main class="flex-1 relative bg-surface-dim">
            <div ref="mapContainer" class="w-full h-full z-0"></div>
            
            <!-- Map Overlays Control HUD -->
            <div class="absolute top-6 left-6 z-10 flex gap-2">
                <div class="bg-surface/90 backdrop-blur-md border border-outline-variant rounded-xl shadow-lg p-2.5 flex items-center gap-4">
                    <div class="flex items-center gap-2">
                        <ToggleSwitch v-model="showRoutesOverlay" id="toggle-routes-overlay" />
                        <label for="toggle-routes-overlay" class="text-xs font-bold text-on-surface cursor-pointer select-none flex items-center gap-1">
                            <span class="material-symbols-outlined text-[16px]">route</span>
                            Routes
                        </label>
                    </div>
                    <div class="h-4 w-px bg-outline-variant"></div>
                    <div class="flex items-center gap-2">
                        <ToggleSwitch v-model="showStopsOverlay" id="toggle-stops-overlay" />
                        <label for="toggle-stops-overlay" class="text-xs font-bold text-on-surface cursor-pointer select-none flex items-center gap-1">
                            <span class="material-symbols-outlined text-[16px]">location_on</span>
                            Stops
                        </label>
                    </div>
                </div>
            </div>

            <!-- Map Overlay UI -->
            <!-- <div v-if="!origin" class="absolute top-6 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
                <div class="bg-primary/95 text-white px-5 py-2.5 rounded-full shadow-lg border border-white/20 text-xs font-bold flex items-center gap-2 backdrop-blur-sm">
                    <span class="material-symbols-outlined text-[18px]">trip_origin</span>
                    SELECT ORIGIN ON MAP
                </div>
            </div>
            <div v-else-if="!destination" class="absolute top-6 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
                <div class="bg-error/95 text-white px-5 py-2.5 rounded-full shadow-lg border border-white/20 text-xs font-bold flex items-center gap-2 backdrop-blur-sm">
                    <span class="material-symbols-outlined text-[18px]">location_on</span>
                    SELECT DESTINATION ON MAP
                </div>
            </div> -->

            <!-- Map Controls -->
            <div class="absolute top-6 right-6 flex flex-col gap-2 z-10">
                <button @click="mapInstance?.zoomIn()" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-on-surface transition-colors">
                    <span class="material-symbols-outlined">add</span>
                </button>
                <button @click="mapInstance?.zoomOut()" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-on-surface transition-colors">
                    <span class="material-symbols-outlined">remove</span>
                </button>
                <button @click="locateUser" type="button" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-primary transition-colors" title="Locate Current Location">
                    <span class="material-symbols-outlined text-[20px]">my_location</span>
                </button>
                <button @click="resetPoints" class="w-10 h-10 bg-white border border-outline-variant flex items-center justify-center rounded-lg hover:bg-surface-container shadow-sm text-error mt-4 transition-colors">
                    <span class="material-symbols-outlined">refresh</span>
                </button>
            </div>
        </main>
    </div>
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
:deep(.custom-anchor-icon) {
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

<style scoped>
:deep(.leaflet-pane) {
    z-index: 1 !important;
}
:deep(.leaflet-top), :deep(.leaflet-bottom) {
    z-index: 2 !important;
}
:deep(.custom-div-icon) {
    background: transparent;
    border: none;
}
:deep(.current-location-marker) {
    background: transparent;
    border: none;
}
:deep(.route-overlay-tooltip-custom) {
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--p-outline-variant);
    border-radius: 8px;
    box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
    padding: 0 !important;
}
:deep(.route-overlay-tooltip-custom::before) {
    border-right-color: rgba(255, 255, 255, 0.95) !important;
}
</style>
