<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useLayout } from '@/layout/composables/layout'
import { getVehicleTypeOptions } from '@/service/vehicles/vehicles'
import { listRoutes } from '@/service/vehicles/routes'
import { listStops } from '@/service/vehicles/stops'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const router = useRouter()
const { layoutState } = useLayout()

const mapContainer = ref<HTMLDivElement | null>(null)
let mapInstance: L.Map | null = null
let stopsLayerGroup: L.LayerGroup | null = null
let routesLayerGroup: L.LayerGroup | null = null
let highlightedRouteLayerGroup: L.LayerGroup | null = null

const loading = ref(true)
const vehicleTypes = ref<any[]>([])
const allRoutes = ref<any[]>([])
const allStops = ref<any[]>([])

const selectedTypeIds = ref<number[]>([])
const showStops = ref(true)
const showRoutes = ref(true)

const selectedStop = ref<any | null>(null)
const selectedRoute = ref<any | null>(null)
const activeClickLatLng = ref<any | null>(null)
const isCollapsed = ref(false)

// Haversine Distance helper
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3 // metres
    const phi1 = lat1 * Math.PI / 180
    const phi2 = lat2 * Math.PI / 180
    const deltaPhi = (lat2 - lat1) * Math.PI / 180
    const deltaLambda = (lon2 - lon1) * Math.PI / 180

    const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
        Math.cos(phi1) * Math.cos(phi2) *
        Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return R * c // in meters
}

// Connected routes (explicitly has selectedStop in its sequence)
const connectedRoutes = computed(() => {
    if (!selectedStop.value) return []
    return allRoutes.value.filter(route => 
        route.stops?.some((s: any) => s.id === selectedStop.value.id)
    )
})

// Nearby routes (within 400m of the selectedStop, excluding connected ones)
const nearbyRoutes = computed(() => {
    if (!selectedStop.value) return []
    const stopLat = parseFloat(selectedStop.value.latitude)
    const stopLng = parseFloat(selectedStop.value.longitude)
    if (isNaN(stopLat) || isNaN(stopLng)) return []

    const connectedIds = connectedRoutes.value.map(r => r.id)

    return allRoutes.value.filter(route => {
        if (connectedIds.includes(route.id)) return false
        if (!route.polyline || route.polyline.length === 0) return false
        
        return route.polyline.some((point: any) => {
            const d = haversineDistance(stopLat, stopLng, point.lat, point.lng)
            return d <= 400
        })
    })
})

const getIcon = (name: string) => {
    const n = name?.toLowerCase() || ''
    if (n.includes('bus')) return 'directions_bus'
    if (n.includes('jeep')) return 'commute'
    if (n.includes('ferry') || n.includes('boat')) return 'directions_boat'
    return 'route'
}

onMounted(async () => {
    // Hide layout sidebar for maximum map canvas size
    layoutState.staticMenuInactive = true
    
    // Initialize map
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
        
        updateMapElements()
    } catch (e) {
        console.error('Failed to fetch Map Explorer data:', e)
    } finally {
        loading.value = false
    }
})

onBeforeUnmount(() => {
    if (mapInstance) {
        mapInstance.remove()
        mapInstance = null
    }
    // Restore sidebar layout
    layoutState.staticMenuInactive = false
})

function initMap() {
    if (!mapContainer.value || mapInstance) return

    const defaultCenter: L.LatLngTuple = [14.5995, 120.9842]
    mapInstance = L.map(mapContainer.value, { zoomControl: false }).setView(defaultCenter, 13)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors'
    }).addTo(mapInstance)

    // Add zoom controls to the bottom right
    L.control.zoom({ position: 'bottomright' }).addTo(mapInstance)

    stopsLayerGroup = L.layerGroup().addTo(mapInstance)
    routesLayerGroup = L.layerGroup().addTo(mapInstance)
    highlightedRouteLayerGroup = L.layerGroup().addTo(mapInstance)

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords
                mapInstance?.setView([latitude, longitude], 13)
            },
            (error) => {
                console.error('Failed to get current location on load:', error)
            }
        )
    }
}

function updateMapElements() {
    if (!mapInstance) return

    updateStopsOnMap()
    updateRoutesOnMap()
}

// Watchers to update rendering when filters or selection states change
watch([showStops, showRoutes, selectedTypeIds, selectedRoute, selectedStop], () => {
    updateMapElements()
})

// Focus stop on click and toggle side panel information
function selectStop(stop: any) {
    selectedStop.value = stop
    if (mapInstance) {
        mapInstance.setView([parseFloat(stop.latitude), parseFloat(stop.longitude)], 16)
    }
}

// Clear selected stop
function clearStopSelection() {
    selectedStop.value = null
}

// Clear selected/highlighted route
function clearRouteSelection() {
    selectedRoute.value = null
}

// Select a route (highlighter)
function selectRoute(route: any, clickLatLng?: any) {
    const isSame = selectedRoute.value?.id === route.id
    activeClickLatLng.value = clickLatLng || null
    selectedRoute.value = route
    
    // Zoom and center map to show the entire highlighted route
    if (route.polyline && route.polyline.length > 0) {
        const latlngs = route.polyline.map((p: any) => [p.lat, p.lng])
        const tempPolyline = L.polyline(latlngs)
        mapInstance?.fitBounds(tempPolyline.getBounds(), { padding: [50, 50] })
    }

    if (isSame) {
        updateMapElements()
    }
}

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
    if (allRoutes.value && allRoutes.value.length > 0) {
        allRoutes.value.forEach(route => {
            const hasStop = route.stops?.some((s: any) => s.id === stop.id)
            if (hasStop) {
                if (route.vehicle_types && Array.isArray(route.vehicle_types)) {
                    route.vehicle_types.forEach((vt: any) => {
                        types.set(vt.name, vt)
                    })
                } else if (route.vehicle_type) {
                    types.set(route.vehicle_type.name, route.vehicle_type)
                }
            }
        })
    }
    
    return Array.from(types.values())
}

function updateStopsOnMap() {
    if (!stopsLayerGroup) return
    stopsLayerGroup.clearLayers()

    if (!showStops.value) return

    // Filter stops based on selected vehicle type
    const filteredStops = allStops.value.filter(stop => {
        if (selectedTypeIds.value.length === 0) return true
        const stopTypes = getVehicleTypesForStop(stop)
        const stopTypeIds = stopTypes.map((vt: any) => vt.id)
        return stopTypeIds.some((id: number) => selectedTypeIds.value.includes(id))
    })

    filteredStops.forEach(stop => {
        const lat = parseFloat(stop.latitude)
        const lng = parseFloat(stop.longitude)
        if (isNaN(lat) || isNaN(lng)) return

        const isCurrentSelection = selectedStop.value?.id === stop.id
        const pinColor = isCurrentSelection ? '#ba1a1a' : '#7c3aed'
        const pinSize = isCurrentSelection ? 38 : 26
        const anchorSize = isCurrentSelection ? 19 : 13

        const sm = L.marker([lat, lng], {
            icon: L.divIcon({
                className: isCurrentSelection ? 'custom-stop-marker' : 'custom-all-stop',
                html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${pinSize}px" height="${pinSize}px" style="filter: drop-shadow(0px 2px 3px rgba(0, 0, 0, 0.25));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${pinColor}"/><circle cx="12" cy="9" r="5.5" fill="white"/><path d="M18 11V6c0-2.21-1.79-4-4-4h-4C7.79 2 6 3.79 6 6v5c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h6v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1c1.1 0 2-.9 2-2v-7c0-1.1-.9-2-2-2zM9 5h6v2H9V5zm7 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-8 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm8-6H8V8h8v2z" fill="${pinColor}" transform="translate(7, 4) scale(0.42)"/></svg>`,
                iconSize: [pinSize, pinSize],
                iconAnchor: [anchorSize, pinSize]
            })
        }).addTo(stopsLayerGroup!)

        // Popup information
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
        sm.on('click', () => {
            selectStop(stop)
        })
    })
}

function createRoutePopupContent(route: any) {
    const typesList = route.vehicle_types?.map((vt: any) => vt.name).join(', ') || 'Route';
    const typesIcons = route.vehicle_types?.map((vt: any) => `<span class="material-symbols-outlined" style="font-size: 14px; vertical-align: middle; margin-right: 2px;">${getIcon(vt.name)}</span>`).join(' ') || '';
    const stopsCount = route.stops?.length || 0;
    const startStop = route.stops?.[0]?.name || '-';
    const endStop = route.stops?.[route.stops?.length - 1]?.name || '-';
    
    const vehiclesList = route.vehicles?.map((v: any) => v.code || v.name).join(', ') || '-';
    
    const statusText = route.status || 'Active';
    const isActive = statusText.toLowerCase() === 'active';
    const statusColor = isActive ? '#10B981' : '#EF4444';
    const statusBg = isActive ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)';

    return `
        <div style="font-family: 'Geist', sans-serif; padding: 4px; min-width: 240px; color: #1e293b;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0;">
                <span style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; background-color: ${statusBg}; color: ${statusColor}; font-size: 9px; font-weight: bold; border-radius: 9999px; text-transform: uppercase; border: 1px solid ${statusColor}30;">
                    ${statusText}
                </span>
                <span style="font-family: monospace; font-size: 10px; background-color: #f1f5f9; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0; color: #475569; font-weight: bold;">
                    Code: ${route.code || '-'}
                </span>
            </div>
            
            <div style="font-size: 13px; font-weight: bold; color: #0f172a; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
                <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: ${route.color || '#006a69'}; flex-shrink: 0;"></span>
                <span>${route.name}</span>
            </div>

            <div style="font-size: 11px; color: #006a69; font-weight: 600; display: flex; align-items: center; gap: 4px; margin-bottom: 8px;">
                ${typesIcons}
                <span>${typesList}</span>
            </div>

            <div style="font-size: 10px; border-top: 1px solid #e2e8f0; padding-top: 8px; display: flex; flex-direction: column; gap: 6px;">
                <div style="display: flex; justify-content: space-between;">
                    <span style="color: #64748b;">Total Stops:</span>
                    <span style="font-weight: bold; color: #0f172a;">${stopsCount} stops</span>
                </div>
                <div style="display: flex; flex-direction: column; gap: 2px;">
                    <span style="color: #64748b;">Terminals:</span>
                    <div style="padding-left: 8px; border-left: 2px solid rgba(0, 106, 105, 0.2); display: flex; flex-direction: column; gap: 2px; margin-top: 2px;">
                        <div style="display: flex; align-items: center; gap: 4px; font-size: 10px;">
                            <span style="width: 5px; height: 5px; border-radius: 50%; background-color: #10B981; flex-shrink: 0;"></span>
                            <span style="color: #334155; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px;" title="${startStop}">${startStop}</span>
                        </div>
                        <div style="display: flex; align-items: center; gap: 4px; font-size: 10px;">
                            <span style="width: 5px; height: 5px; border-radius: 50%; background-color: #EF4444; flex-shrink: 0;"></span>
                            <span style="color: #334155; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 170px;" title="${endStop}">${endStop}</span>
                        </div>
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="color: #64748b;">Assigned Vehicles:</span>
                    <span style="font-weight: 500; color: #334155; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 120px;" title="${vehiclesList}">${vehiclesList}</span>
                </div>
            </div>
        </div>
    `;
}

function updateRoutesOnMap() {
    if (!routesLayerGroup || !highlightedRouteLayerGroup) return
    routesLayerGroup.clearLayers()
    highlightedRouteLayerGroup.clearLayers()

    if (!showRoutes.value) return

    // Filter routes based on selected vehicle type
    const filteredRoutes = allRoutes.value.filter(route => {
        if (selectedTypeIds.value.length === 0) return true
        const routeTypeIds = route.vehicle_types?.map((vt: any) => vt.id) || []
        return routeTypeIds.some((id: number) => selectedTypeIds.value.includes(id))
    })

    filteredRoutes.forEach(route => {
        if (!route.polyline || route.polyline.length === 0) return

        const isHighlighted = selectedRoute.value?.id === route.id
        const latlngs = route.polyline.map((p: any) => [p.lat, p.lng])

        // Determine drawing properties based on active selection highlight
        const color = route.color || '#006a69'
        const opacity = selectedRoute.value 
            ? (isHighlighted ? 0.95 : 0.15) 
            : 0.6
        const weight = selectedRoute.value
            ? (isHighlighted ? 8 : 3)
            : 5

        const polyline = L.polyline(latlngs, {
            color: color,
            weight: weight,
            opacity: opacity
        }).addTo(routesLayerGroup!)

        // Add standard interactive outline click helper
        const interactiveOverlay = L.polyline(latlngs, {
            color: 'transparent',
            weight: 20,
            opacity: 0
        }).addTo(routesLayerGroup!)



        interactiveOverlay.on('click', (e: any) => {
            selectRoute(route, e.latlng)
        })

        // Draw sequence stops only on the highlighted route
        if (isHighlighted && route.stops) {
            polyline.bindPopup(createRoutePopupContent(route))
            const openAt = activeClickLatLng.value || latlngs[Math.floor(latlngs.length / 2)]
            if (openAt) {
                setTimeout(() => {
                    polyline.openPopup(openAt)
                }, 50)
            }

            route.stops.forEach((stop: any, idx: number) => {
                const isStart = idx === 0
                const isEnd = idx === route.stops.length - 1
                const pinColor = isStart ? '#10B981' : isEnd ? '#EF4444' : color

                L.marker([parseFloat(stop.latitude), parseFloat(stop.longitude)], {
                    icon: L.divIcon({
                        className: 'custom-stop-marker',
                        html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="38px" height="38px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${pinColor}"/><circle cx="12" cy="9" r="6" fill="white"/><text x="12" y="9.5" fill="${pinColor}" font-size="8px" font-weight="bold" text-anchor="middle" dominant-baseline="central">${idx + 1}</text></svg>`,
                        iconSize: [38, 38],
                        iconAnchor: [19, 38]
                    })
                }).addTo(highlightedRouteLayerGroup!)
                .bindTooltip(stop.name)
            })
        }
    })
}

// Toggle vehicle type filter id selection
function toggleType(typeId: number) {
    const idx = selectedTypeIds.value.indexOf(typeId)
    if (idx === -1) {
        selectedTypeIds.value = [...selectedTypeIds.value, typeId]
    } else {
        selectedTypeIds.value = selectedTypeIds.value.filter(id => id !== typeId)
    }
}

function clearAllFilters() {
    selectedTypeIds.value = []
    selectedRoute.value = null
    selectedStop.value = null
    activeClickLatLng.value = null
}
</script>

<template>
    <div class="relative w-full h-[calc(100vh-100px)] overflow-hidden font-geist">
        <!-- Map Canvas -->
        <div ref="mapContainer" class="w-full h-full z-0"></div>

        <!-- Floating Filter and Detail Panel (Upper Left) -->
        <div class="absolute top-4 left-4 z-[1000] w-80 max-h-[calc(100vh-150px)] flex flex-col gap-3 pointer-events-none">
            <!-- Main Filter Panel -->
            <div class="bg-surface-container/95 backdrop-blur border border-outline-variant rounded-2xl shadow-xl p-4 flex flex-col gap-3 pointer-events-auto">
                <!-- Header -->
                <div class="flex items-center justify-between" :class="{ 'border-b border-outline-variant/60 pb-3': !isCollapsed }">
                    <div class="flex items-center gap-2">
                        <Button 
                            icon="pi pi-arrow-left" 
                            text 
                            rounded 
                            severity="secondary" 
                            @click="router.push('/transport/routes')" 
                            class="!w-8 !h-8" 
                            title="Back to Routes Table" 
                        />
                        <span class="font-bold text-lg text-on-surface">Map Explorer</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <i v-if="loading" class="pi pi-spin pi-spinner text-primary text-sm mr-1"></i>
                        <Button 
                            :icon="isCollapsed ? 'pi pi-chevron-down' : 'pi pi-chevron-up'" 
                            text 
                            rounded 
                            severity="secondary" 
                            @click="isCollapsed = !isCollapsed" 
                            class="!w-8 !h-8 shrink-0" 
                            :title="isCollapsed ? 'Expand Panel' : 'Collapse Panel'" 
                        />
                    </div>
                </div>

                <div v-show="!isCollapsed" class="flex flex-col gap-3">
                    <!-- Toggles -->
                    <div class="flex justify-between items-center gap-2 py-1">
                        <div class="flex items-center gap-2">
                            <Checkbox v-model="showStops" :binary="true" inputId="chk-stops" />
                            <label for="chk-stops" class="text-xs font-semibold text-on-surface cursor-pointer select-none">Show Stops</label>
                        </div>
                        <div class="flex items-center gap-2">
                            <Checkbox v-model="showRoutes" :binary="true" inputId="chk-routes" />
                            <label for="chk-routes" class="text-xs font-semibold text-on-surface cursor-pointer select-none">Show Routes</label>
                        </div>
                    </div>

                    <!-- Vehicle Types Filter -->
                    <div class="flex flex-col gap-1.5 border-t border-outline-variant/60 pt-3">
                        <span class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Vehicle Types</span>
                        <div v-if="vehicleTypes.length === 0" class="text-xs italic text-on-surface-variant">Loading types...</div>
                        <div v-else class="flex flex-wrap gap-1.5 mt-1">
                            <span 
                                v-for="type in vehicleTypes" 
                                :key="type.id"
                                @click="toggleType(type.id)"
                                :class="[
                                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold uppercase cursor-pointer transition-all border select-none',
                                    selectedTypeIds.includes(type.id)
                                        ? 'bg-primary border-primary text-white shadow-sm'
                                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:bg-surface-container-high'
                                ]"
                            >
                                <span class="material-symbols-outlined text-[12px]">{{ getIcon(type.name) }}</span>
                                {{ type.name }}
                            </span>
                        </div>
                        <div class="flex justify-end gap-2 mt-1">
                            <button 
                                @click="clearAllFilters" 
                                class="text-[10px] font-bold text-primary hover:underline cursor-pointer border-none bg-transparent"
                            >
                                Clear Filters
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Selected Stop Info Panel -->
            <div v-if="selectedStop" class="bg-surface-container/95 backdrop-blur border border-outline-variant rounded-2xl shadow-xl p-4 flex flex-col gap-3 pointer-events-auto overflow-y-auto max-h-[45vh]">
                <div class="flex items-start justify-between border-b border-outline-variant/60 pb-2">
                    <div class="flex flex-col">
                        <span class="text-[10px] font-bold text-primary uppercase tracking-widest">Selected Stop</span>
                        <span class="font-bold text-base text-on-surface leading-tight mt-0.5">{{ selectedStop.name }}</span>
                    </div>
                    <Button 
                        icon="pi pi-times" 
                        text 
                        rounded 
                        severity="secondary" 
                        @click="clearStopSelection" 
                        class="!w-6 !h-6 !p-0 shrink-0" 
                    />
                </div>

                <div v-if="selectedStop.description" class="text-xs text-on-surface-variant italic whitespace-pre-wrap bg-surface-container-high/40 p-2 rounded-lg border border-outline-variant/40">
                    {{ selectedStop.description }}
                </div>

                <!-- Stop Vehicles Badge -->
                <div v-if="selectedStop.vehicle_types && selectedStop.vehicle_types.length > 0" class="flex flex-wrap gap-1">
                    <span 
                        v-for="vt in selectedStop.vehicle_types" 
                        :key="vt.id"
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-bold uppercase"
                    >
                        <span class="material-symbols-outlined text-[10px]">{{ getIcon(vt.name) }}</span>
                        {{ vt.name }}
                    </span>
                </div>

                <!-- Connected Routes -->
                <div class="flex flex-col gap-1.5 border-t border-outline-variant/60 pt-3">
                    <span class="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center justify-between">
                        Connected Routes
                        <span class="bg-primary/10 text-primary text-[10px] px-1.5 py-0.2 rounded-full font-bold">{{ connectedRoutes.length }}</span>
                    </span>
                    <div v-if="connectedRoutes.length === 0" class="text-xs italic text-on-surface-variant">No explicit connected routes.</div>
                    <div v-else class="flex flex-col gap-1.5 max-h-[150px] overflow-y-auto pr-1">
                        <div 
                            v-for="route in connectedRoutes" 
                            :key="route.id"
                            @click="selectRoute(route)"
                            :class="[
                                'flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors',
                                selectedRoute?.id === route.id
                                    ? 'bg-primary/5 border-primary'
                                    : 'bg-surface-container-low border-outline-variant/50 hover:bg-surface-container-high'
                            ]"
                        >
                            <div class="flex items-center gap-2 overflow-hidden">
                                <div class="w-1.5 h-6 rounded-full shrink-0" :style="{ backgroundColor: route.color || '#006a69' }"></div>
                                <div class="flex flex-col min-w-0">
                                    <span class="font-bold text-xs text-on-surface truncate leading-tight">{{ route.name }}</span>
                                    <span class="text-[9px] text-on-surface-variant truncate">ID: {{ route.code || '-' }}</span>
                                </div>
                            </div>
                            <span class="material-symbols-outlined text-xs text-on-surface-variant shrink-0">chevron_right</span>
                        </div>
                    </div>
                </div>

                <!-- Nearby Routes (Within 400m) -->
                <div class="flex flex-col gap-1.5 border-t border-outline-variant/60 pt-3">
                    <span class="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center justify-between">
                        Nearby Routes (≤ 400m)
                        <span class="bg-secondary/15 text-secondary text-[10px] px-1.5 py-0.2 rounded-full font-bold">{{ nearbyRoutes.length }}</span>
                    </span>
                    <div v-if="nearbyRoutes.length === 0" class="text-xs italic text-on-surface-variant">No nearby routes within 400m.</div>
                    <div v-else class="flex flex-col gap-1.5 max-h-[150px] overflow-y-auto pr-1">
                        <div 
                            v-for="route in nearbyRoutes" 
                            :key="route.id"
                            @click="selectRoute(route)"
                            :class="[
                                'flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors',
                                selectedRoute?.id === route.id
                                    ? 'bg-primary/5 border-primary'
                                    : 'bg-surface-container-low border-outline-variant/50 hover:bg-surface-container-high'
                            ]"
                        >
                            <div class="flex items-center gap-2 overflow-hidden">
                                <div class="w-1.5 h-6 rounded-full shrink-0" :style="{ backgroundColor: route.color || '#006a69' }"></div>
                                <div class="flex flex-col min-w-0">
                                    <span class="font-bold text-xs text-on-surface truncate leading-tight">{{ route.name }}</span>
                                    <span class="text-[9px] text-on-surface-variant truncate">ID: {{ route.code || '-' }}</span>
                                </div>
                            </div>
                            <span class="material-symbols-outlined text-xs text-on-surface-variant shrink-0">chevron_right</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Selected Route Highlight Card -->
            <div v-if="selectedRoute" class="bg-surface-container/95 backdrop-blur border border-outline-variant rounded-2xl shadow-xl p-4 flex flex-col gap-2 pointer-events-auto">
                <div class="flex items-start justify-between">
                    <div class="flex flex-col overflow-hidden">
                        <span class="text-[9px] font-bold text-success uppercase tracking-widest">Active Route Highlight</span>
                        <div class="flex items-center gap-2 mt-0.5">
                            <div class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: selectedRoute.color || '#006a69' }"></div>
                            <span class="font-bold text-sm text-on-surface truncate">{{ selectedRoute.name }}</span>
                        </div>
                    </div>
                    <Button 
                        icon="pi pi-times" 
                        text 
                        rounded 
                        severity="secondary" 
                        @click="clearRouteSelection" 
                        class="!w-6 !h-6 !p-0 shrink-0" 
                    />
                </div>
                <div class="text-[10px] text-on-surface-variant leading-normal flex items-center justify-between border-t border-outline-variant/40 pt-2 mt-1">
                    <span>Stops: <span class="font-bold">{{ selectedRoute.stops?.length || 0 }}</span></span>
                    <span>Code: <span class="font-bold font-mono">{{ selectedRoute.code || '-' }}</span></span>
                </div>
            </div>
        </div>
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
:deep(.custom-all-stop) {
    background: transparent;
    border: none;
}
</style>
