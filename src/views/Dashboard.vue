<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { getDashboardSummary, getRecentRouteActivity } from '@/service/admin/dashboard';
import { listRoutes, getRoute } from '@/service/vehicles/routes';
import * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';

const L = (Leaflet as any).default || Leaflet;

const router = useRouter();

// Dashboard Data
const summary = ref({
    totalRoutes: 0,
    totalStops: 0,
    totalVehicles: 0,
    totalContributors: 0
});
const recentActivity = ref<any[]>([]);
const loading = ref(true);

// Map related
const mapContainer = ref<HTMLElement | null>(null);
const allRoutes = ref<any[]>([]);
const selectedRouteId = ref<number | null>(null);
let mapInstance: any = null;
let routeLayers: Record<number, any> = {};
let stopMarkers: any[] = [];
let highlightedPolyline: any = null;
let systemBounds: any = null;

const getIcon = (name: string) => {
    const n = name?.toLowerCase() || '';
    if (n.includes('jeepney')) return 'minor_crash';
    if (n.includes('bus')) return 'directions_bus';
    if (n.includes('van')) return 'airport_shuttle';
    return 'directions_car';
};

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


onMounted(async () => {
    loading.value = true;
    try {
        const [summaryData, activityData, routesData] = await Promise.all([
            getDashboardSummary(),
            getRecentRouteActivity(5),
            listRoutes({ per_page: 100 })
        ]);
        
        summary.value = summaryData;
        recentActivity.value = activityData;
        allRoutes.value = routesData;
        
        nextTick(() => {
            initMap();
        });
    } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
    } finally {
        loading.value = false;
    }
});

onBeforeUnmount(() => {
    if (mapInstance) {
        mapInstance.remove();
    }
});

function initMap() {
    if (!mapContainer.value || mapInstance) return;

    try {
        const defaultCenter: [number, number] = [14.5995, 120.9842];
        
        mapInstance = L.map(mapContainer.value, {
            zoomControl: false,
            attributionControl: false
        }).setView(defaultCenter, 12);
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap contributors'
        }).addTo(mapInstance);

        // Draw system-wide route coverage lines
        const groupPoints: any[] = [];
        routeLayers = {};

        allRoutes.value.forEach(route => {
            if (route.polyline && route.polyline.length > 0) {
                const latlngs = route.polyline.map((p: any) => [p.lat, p.lng]);
                latlngs.forEach((pt: any) => groupPoints.push(pt));

                // Visible line (rendered thin and semi-transparent)
                const visiblePolyline = L.polyline(latlngs, {
                    color: route.color || '#006a69',
                    weight: 4,
                    opacity: 0.5,
                    interactive: false
                }).addTo(mapInstance);

                // Invisible thick interactive overlay (handles all clicks and hovers)
                const interactivePolyline = L.polyline(latlngs, {
                    color: route.color || '#006a69',
                    weight: 16,
                    opacity: 0.0001,
                    interactive: true
                }).addTo(mapInstance);

                const typesList = route.vehicle_types?.map((vt: any) => vt.name).join(', ') || 'Route';
                const typesIcons = route.vehicle_types?.map((vt: any) => `<span class="material-symbols-outlined text-[12px]">${getIcon(vt.name)}</span>`).join(' ') || '';

                interactivePolyline.bindTooltip(`
                    <div class="font-geist p-1">
                        <div class="font-bold text-xs text-primary flex items-center gap-1 mb-0.5">
                            ${typesIcons}
                            ${typesList}
                        </div>
                        <div class="font-bold text-sm text-on-surface">${route.name}</div>
                        <div class="text-[10px] text-on-surface-variant mt-0.5">${route.stops?.length || 0} stops • Code: ${route.code || '-'}</div>
                    </div>
                `, { sticky: true });

                interactivePolyline.bindPopup(createRoutePopupContent(route));
                interactivePolyline.on('click', (e: any) => {
                    selectRoute(route.id, e.latlng);
                });

                routeLayers[route.id] = visiblePolyline;
            }
        });

        // Fit map bounds to show all routes if available
        if (groupPoints.length > 0) {
            systemBounds = L.polyline(groupPoints).getBounds();
            mapInstance.fitBounds(systemBounds, { padding: [50, 50] });
        }

    } catch (error) {
        console.error('Failed to initialize map:', error);
    }
}

async function selectRoute(routeId: number, clickLatLng?: any) {
    if (!mapInstance) return;

    // Clear previous highlights and markers
    stopMarkers.forEach(m => m.remove());
    stopMarkers = [];

    if (highlightedPolyline) {
        highlightedPolyline.remove();
        highlightedPolyline = null;
    }

    selectedRouteId.value = routeId;

    // Point/scroll the map below into view
    if (mapContainer.value) {
        mapContainer.value.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    try {
        const routeData = await getRoute(routeId);
        if (!routeData) return;

        // Draw highlighted route polyline on top
        if (routeData.polyline && routeData.polyline.length > 0) {
            const latlngs = routeData.polyline.map((p: any) => [p.lat, p.lng]);
            // Visible highlighted polyline
            const visibleHighlight = L.polyline(latlngs, {
                color: routeData.color || '#006a69',
                weight: 8,
                opacity: 0.95,
                interactive: false
            });

            // Invisible interactive overlay for highlight
            const interactiveHighlight = L.polyline(latlngs, {
                color: routeData.color || '#006a69',
                weight: 20,
                opacity: 0.0001,
                interactive: true
            });

            interactiveHighlight.bindPopup(createRoutePopupContent(routeData));
            if (clickLatLng) {
                interactiveHighlight.openPopup(clickLatLng);
            }

            highlightedPolyline = L.featureGroup([visibleHighlight, interactiveHighlight]).addTo(mapInstance);

            // Fit bounds to selected route
            mapInstance.fitBounds(visibleHighlight.getBounds(), { padding: [50, 50] });
        }

        // Draw route stops sequence
        const stops = routeData.stops || [];
        const routeColor = routeData.color || '#006a69';

        stops.forEach((stop: any, idx: number) => {
            const isStart = idx === 0;
            const isEnd = idx === stops.length - 1;
            const pinColor = isStart ? '#10B981' : isEnd ? '#EF4444' : routeColor;

            const sm = L.marker([stop.latitude, stop.longitude], {
                icon: L.divIcon({
                    className: 'custom-stop-marker',
                    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="38px" height="38px" style="filter: drop-shadow(0px 3px 4px rgba(0, 0, 0, 0.3));"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="${pinColor}"/><circle cx="12" cy="9" r="6" fill="white"/><text x="12" y="9.5" fill="${pinColor}" font-size="8px" font-weight="bold" text-anchor="middle" dominant-baseline="central">${idx + 1}</text></svg>`,
                    iconSize: [38, 38],
                    iconAnchor: [19, 38]
                })
            }).addTo(mapInstance);

            let popupHtml = `
                <div style="font-family: 'Geist', sans-serif; padding: 2px; min-width: 150px;">
                    <div style="font-size: 11px; font-weight: bold; color: #1e293b; margin-bottom: 2px;">${stop.name}</div>
            `;
            if (stop.description) {
                popupHtml += `<div style="font-size: 10px; color: #475569; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 4px; white-space: pre-wrap;">${stop.description}</div>`;
            }
            
            const stopTypes = stop.vehicle_types || [];
            if (stopTypes.length > 0) {
                popupHtml += `<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; border-top: ${stop.description ? '0' : '1px solid #e2e8f0'}; padding-top: ${stop.description ? '0' : '4px'};">`;
                stopTypes.forEach((type: any) => {
                    popupHtml += `
                        <span style="display: inline-flex; align-items: center; gap: 2px; padding: 2px 6px; background-color: rgba(124, 58, 237, 0.1); color: #7c3aed; font-size: 8px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">
                            <span class="material-symbols-outlined" style="font-size: 10px;">${getIcon(type.name || '')}</span>
                            ${type.name}
                        </span>
                    `;
                });
                popupHtml += `</div>`;
            }
            popupHtml += `</div>`;

            sm.bindPopup(popupHtml);
            sm.bindTooltip(stop.name);
            stopMarkers.push(sm);
        });

    } catch (e) {
        console.error('Failed to select route on map', e);
    }
}

function deselectRoute() {
    selectedRouteId.value = null;

    // Clear highlighted markers and overlays
    stopMarkers.forEach(m => m.remove());
    stopMarkers = [];

    if (highlightedPolyline) {
        highlightedPolyline.remove();
        highlightedPolyline = null;
    }

    // Close any open popups on the map
    if (mapInstance) {
        mapInstance.closePopup();
    }

    // Reset map view to fit all routes
    if (mapInstance && systemBounds) {
        mapInstance.fitBounds(systemBounds, { padding: [50, 50] });
    } else if (mapInstance) {
        mapInstance.setView([14.5995, 120.9842], 12);
    }
}

const getStatusSeverity = (status: string) => {
    if (!status) return 'info';
    const s = status.toLowerCase();
    if (s === 'active') return 'success';
    if (s === 'draft') return 'secondary';
    if (s === 'inactive') return 'danger';
    return 'info';
};

function goNewRoute() {
    router.push('/transport/routes/new');
}
</script>

<template>
    <div class="space-y-6 font-geist">
        <!-- Page Header -->
        <header class="flex justify-between items-end mb-6">
            <div>
                <h1 class="text-3xl font-bold text-on-surface">Dashboard Overview</h1>
                <p class="text-sm text-on-surface-variant mt-1">{{ new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) }}</p>
            </div>
            <div class="flex gap-3">
                <button class="bg-surface-container-lowest border border-outline-variant hover:bg-surface-container px-4 py-2 rounded-lg text-sm font-medium text-on-surface transition-colors flex items-center gap-2">
                    <span class="material-symbols-outlined text-[18px]">download</span>
                    Export Report
                </button>
                <button @click="goNewRoute" class="bg-primary hover:bg-primary-container px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors">
                    Add New Route
                </button>
            </div>
        </header>

        <!-- Top Row: Stats Cards -->
        <section class="grid grid-cols-12 gap-6">
            <!-- Total Routes -->
            <div class="col-span-12 sm:col-span-6 lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg p-4 relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div class="flex justify-between items-start mb-2">
                    <h3 class="text-xs text-on-surface-variant uppercase tracking-wider font-medium">Total Routes</h3>
                    <span class="material-symbols-outlined text-outline group-hover:text-primary transition-colors">directions_bus</span>
                </div>
                <div class="text-4xl font-bold text-primary mb-1">{{ summary.totalRoutes }}</div>
                <div class="flex items-center gap-1 text-xs text-secondary">
                    <span class="material-symbols-outlined text-[16px]">trending_up</span>
                    <span>Active coverage</span>
                </div>
                <!-- Sparkline Placeholder -->
                <svg class="absolute bottom-0 left-0 w-full h-12 opacity-20 text-secondary" preserveAspectRatio="none" viewBox="0 0 100 30">
                    <path d="M0,30 L0,20 L10,25 L20,15 L30,22 L40,10 L50,18 L60,5 L70,12 L80,2 L90,8 L100,0 L100,30 Z" fill="currentColor"></path>
                </svg>
            </div>

            <!-- Total Stops -->
            <div class="col-span-12 sm:col-span-6 lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg p-4 relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div class="flex justify-between items-start mb-2">
                    <h3 class="text-xs text-on-surface-variant uppercase tracking-wider font-medium">Total Stops</h3>
                    <span class="material-symbols-outlined text-outline group-hover:text-primary transition-colors">location_on</span>
                </div>
                <div class="text-4xl font-bold text-primary mb-1">{{ summary.totalStops }}</div>
                <div class="flex items-center gap-1 text-xs text-secondary">
                    <span class="material-symbols-outlined text-[16px]">trending_up</span>
                    <span>Mapped locations</span>
                </div>
                <svg class="absolute bottom-0 left-0 w-full h-12 opacity-20 text-secondary" preserveAspectRatio="none" viewBox="0 0 100 30">
                    <path d="M0,30 L0,25 L10,20 L20,28 L30,15 L40,20 L50,10 L60,15 L70,5 L80,10 L90,2 L100,0 L100,30 Z" fill="currentColor"></path>
                </svg>
            </div>

            <!-- Total Vehicles -->
            <div class="col-span-12 sm:col-span-6 lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg p-4 relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div class="flex justify-between items-start mb-2">
                    <h3 class="text-xs text-on-surface-variant uppercase tracking-wider font-medium">Total Vehicles</h3>
                    <span class="material-symbols-outlined text-outline group-hover:text-primary transition-colors">commute</span>
                </div>
                <div class="text-4xl font-bold text-primary mb-1">{{ summary.totalVehicles }}</div>
                <div class="flex items-center gap-1 text-xs text-on-surface-variant">
                    <span class="material-symbols-outlined text-outline text-[16px]">trending_flat</span>
                    <span>Stable units</span>
                </div>
                <svg class="absolute bottom-0 left-0 w-full h-12 opacity-10 text-primary" preserveAspectRatio="none" viewBox="0 0 100 30">
                    <path d="M0,30 L0,15 L20,16 L40,14 L60,15 L80,14 L100,15 L100,30 Z" fill="currentColor"></path>
                </svg>
            </div>

            <!-- Total Contributors -->
            <div class="col-span-12 sm:col-span-6 lg:col-span-3 bg-surface-container-lowest border border-outline-variant rounded-lg p-4 relative overflow-hidden group hover:border-primary/50 transition-colors">
                <div class="flex justify-between items-start mb-2">
                    <h3 class="text-xs text-on-surface-variant uppercase tracking-wider font-medium">Total Contributors</h3>
                    <span class="material-symbols-outlined text-outline group-hover:text-primary transition-colors">volunteer_activism</span>
                </div>
                <div class="text-4xl font-bold text-primary mb-1">{{ summary.totalContributors }}</div>
                <div class="flex items-center gap-1 text-xs text-secondary">
                    <span class="material-symbols-outlined text-[16px]">trending_up</span>
                    <span>Platform growth</span>
                </div>
                <svg class="absolute bottom-0 left-0 w-full h-12 opacity-20 text-secondary" preserveAspectRatio="none" viewBox="0 0 100 30">
                    <path d="M0,30 L0,28 L10,29 L20,25 L30,22 L40,24 L50,18 L60,15 L70,8 L80,10 L90,4 L100,0 L100,30 Z" fill="currentColor"></path>
                </svg>
            </div>
        </section>

        <!-- Middle Row: Table & Chart -->
        <section class="grid grid-cols-12 gap-6">
            <!-- Recent Route Activity -->
            <div class="col-span-12 lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden flex flex-col">
                <div class="px-4 py-4 border-b border-outline-variant flex justify-between items-center bg-surface">
                    <h2 class="text-lg font-semibold text-on-surface">Recent Route Activity</h2>
                    <button @click="router.push('/transport/routes')" class="text-sm font-medium text-primary hover:text-primary-container transition-colors">View All</button>
                </div>
                <div class="overflow-x-auto flex-1">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-surface text-xs text-on-surface-variant uppercase tracking-wider border-b border-outline-variant">
                                <th class="px-4 py-3 font-medium">Route Name</th>
                                <th class="px-4 py-3 font-medium">Vehicle</th>
                                <th class="px-4 py-3 font-medium">Contributor</th>
                                <th class="px-4 py-3 font-medium">Status</th>
                            </tr>
                        </thead>
                        <tbody class="text-sm text-on-surface divide-y divide-outline-variant/50">
                             <tr 
                                v-for="route in recentActivity" 
                                :key="route.id" 
                                @click="selectRoute(route.id)"
                                class="hover:bg-surface-container-low transition-colors cursor-pointer group"
                                :class="{'bg-primary/5 font-semibold border-l-2 border-primary': selectedRouteId === route.id}"
                            >
                                <td class="px-4 py-3 font-medium text-primary group-hover:underline">{{ route.name }}</td>
                                <td class="px-4 py-3">{{ route.transport }}</td>
                                <td class="px-4 py-3 text-on-surface-variant">{{ route.contributor }}</td>
                                <td class="px-4 py-3">
                                    <Tag :value="route.status || 'Active'" :severity="getStatusSeverity(route.status)" />
                                </td>
                            </tr>
                            <tr v-if="recentActivity.length === 0">
                                <td colspan="4" class="px-4 py-8 text-center text-on-surface-variant italic">No recent activity found.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Route Activity Chart -->
            <div class="col-span-12 lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col p-4">
                <div class="flex justify-between items-center mb-6">
                    <h2 class="text-lg font-semibold text-on-surface">Activity (Last 7 Days)</h2>
                    <span class="material-symbols-outlined text-outline">more_horiz</span>
                </div>
                <!-- CSS Bar Chart -->
                <div class="flex-1 flex items-end justify-between gap-2 h-48 mt-auto border-b border-outline-variant pb-2">
                    <div class="flex flex-col items-center gap-2 w-full group cursor-pointer" v-for="(day, i) in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']" :key="day">
                        <div class="w-full bg-primary-fixed-dim rounded-t-sm group-hover:bg-primary transition-colors relative" :style="{ height: [30, 45, 20, 60, 80, 40, 55][i] + '%' }">
                            <div class="absolute -top-8 left-1/2 -translate-x-1/2 bg-on-surface text-white text-[10px] py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                                {{ [12, 18, 8, 24, 32, 16, 22][i] }}
                            </div>
                        </div>
                        <span class="text-[10px] text-on-surface-variant" :class="{'text-primary font-bold': day === 'Sun'}">{{ day }}</span>
                    </div>
                </div>
            </div>
        </section>

        <!-- Bottom Row: Map Coverage -->
        <section class="col-span-12">
            <div class="bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden flex flex-col relative h-[600px]">
                <!-- Map Header Overlay -->
                <div class="absolute top-0 left-0 w-full p-4 flex justify-between items-start z-10 pointer-events-none">
                    <div class="bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm border border-outline-variant p-4 rounded-lg pointer-events-auto max-w-sm shadow-sm">
                        <h2 class="text-lg font-semibold text-on-surface mb-1">System-wide Route Coverage</h2>
                        <p class="text-xs text-on-surface-variant mb-4">Real-time density map of active vehicle routes across the metropolitan area.</p>
                        <div class="flex items-center gap-3">
                            <span class="w-3 h-3 rounded-full bg-[#006a69]"></span>
                            <span class="text-xs text-on-surface">Active Routes</span>
                        </div>
                    </div>
                    <!-- Map Controls -->
                    <div class="flex flex-col gap-2 pointer-events-auto shadow-sm">
                        <button @click="mapInstance?.zoomIn()" class="w-10 h-10 bg-white dark:bg-gray-800 border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container text-on-surface transition-colors" title="Zoom In">
                            <span class="material-symbols-outlined">add</span>
                        </button>
                        <button @click="mapInstance?.zoomOut()" class="w-10 h-10 bg-white dark:bg-gray-800 border border-outline-variant flex items-center justify-center rounded hover:bg-surface-container text-on-surface transition-colors" title="Zoom Out">
                            <span class="material-symbols-outlined">remove</span>
                        </button>
                        <button 
                            v-if="selectedRouteId !== null" 
                            @click="deselectRoute" 
                            class="w-10 h-10 bg-white dark:bg-gray-800 border border-outline-variant flex items-center justify-center rounded hover:bg-red-50 text-red-600 dark:hover:bg-red-950/30 dark:text-red-400 transition-colors shadow-sm" 
                            title="Reset Route Selection"
                        >
                            <span class="material-symbols-outlined">close</span>
                        </button>
                    </div>
                </div>
                <!-- Map Container -->
                <div ref="mapContainer" class="w-full h-full bg-inverse-surface"></div>
            </div>
        </section>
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
:deep(.custom-stop-marker) {
    background: transparent;
    border: none;
}
</style>
