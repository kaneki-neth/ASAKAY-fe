# Project Memory

| Date | Category | Importance | Summary | Details |
| :--- | :--- | :--- | :--- | :--- |
| 2026-06-03 | Setup | High | Agent Persona System created | Established the initial directory structure and bootstrap process for the AI agent persona and knowledge system. |
| 2026-06-03 | Identity | High | Project Rebranded to ASAKAY | Rebranded from Athlos to ASAKAY. Project defined as a public transportation route-mapping platform for jeepneys, buses, and vans. |
| 2026-06-03 | Config | Medium | Environment Variables Setup | Created `.env` file and updated `api.ts` to use `VITE_API_BASE_URL` for backend connectivity. |
| 2026-08-05 | Design | High | Button & Layout Uniformity | Documented rule that all table actions and visual controls must use PrimeVue's `<Button>` components with standardized outlined style and severities to ensure UX consistency. |
| 2026-08-05 | Workflow | Medium | No Build On Task Finish | Do NOT execute `npm run build` command after every task completion to save time and user approvals, unless specifically requested. |
| 2026-08-05 | Map Features | High | Geolocation Integration | Added a floating geolocation button to Stops creation, Route Form, and Navigator views. Centers new route creation maps to the user's current location on load. |
| 2026-08-06 | Geocoding Search | High | Autocomplete Search Integration | Integrated AutoComplete fields on Navigator/Stops. Enabled clear buttons, select event fixes, auto-focus, matched header text style, SVG teardrop pins, and coordinate pin fallbacks for resolving states. |
| 2026-08-07 | Naming | Medium | Renamed Transports to Vehicles | Replaced inconsistent user-facing labels of 'Transport/Transports' with 'Vehicle/Vehicles' in Vehicles, Vehicle Types, Vehicle Detail, and Dashboard pages, ensuring UI naming alignment. |
| 2026-08-07 | Design | Medium | Refactored Vehicle Drawer to Dialog | Replaced the right-hand Sidebar Drawer with a Dialog modal for vehicle creation/editing to establish layout uniformity with other entities (e.g. Roles, Stops, Vehicle Types). |
| 2026-08-07 | Design | Medium | Added Action Buttons to Tables | Upgraded Vehicles and Vehicle Types tables to use standard outlined PrimeVue action buttons, keeping them always visible for better usability. |
| 2026-08-07 | Features | High | Associated Vehicles with Routes | Added vehicle dropdown selection in RouteForm based on selected vehicle type. Renamed Mode to Type in route views to align with model nomenclature. |
| 2026-08-07 | Design | Medium | Start & End Route Indicators | Implemented visual indicators on Route map pins (green for start, red for end) and added a summary column and detail panel showing start/end stops. |
| 2026-08-07 | Naming | Medium | Set Route Code Optional | Updated RouteForm to make code field optional, matching nullable database constraint. |
| 2026-08-07 | Systems | High | Safe Update Verification | Aligned frontend forms with backend check-and-throw database update logic to prevent false-positive success toasts. |
| 2026-08-09 | Features | High | New Vehicle creation on RouteForm | Added inline "New" button next to Vehicle dropdown on RouteForm and implemented Create Vehicle modal/dialog logic. Hidden when a vehicle is selected. |
| 2026-08-09 | Features | Medium | Conditional Stop Marker Dragging | Updated Stops.vue map marker to be draggable only when editing existing stops and non-draggable when adding/creating. |
| 2026-08-09 | Features | Medium | Toggle All Stops on Route Map | Added HUD toggle and map control button to overlay all physical stops on the route creator map with click-to-show stop names. |
| 2026-08-09 | Features | Medium | Toggle All Stops in Stop Dialog | Added a location toggle button to the map controls in the stop creation/edit dialog in Stops.vue to display other stops. |
| 2026-08-09 | Map Features | High | Navigator Map Overlays | Renamed "Transport Mode" to "Vehicle Type" and added map HUD overlays to show/hide all routes (filtered by chosen vehicle types with sticky tooltips) and stops (with popup names). |
| 2026-08-09 | Features | High | Flexible Routing Fallback | Implemented client-side Hail-and-Ride pathfinder in Navigator.vue that automatically triggers if the backend /navigate API fails or returns empty, matching lines within 400m. |
| 2026-08-09 | Features | Medium | Route Vehicle Type Pills | Added display of premium vehicle type pills with corresponding icons on recommended route cards and route details in Navigator.vue. |
| 2026-08-09 | Systems | Medium | Suppress Fallback Error Toasts | Added skipErrorToast option support in api.ts response interceptor and applied it to the /navigate request. |
| 2026-08-09 | Map Features | High | Draggable Origin/Dest Pins | Enabled draggable start and destination markers in Navigator.vue, with dragend listeners that update coordinates, geocode names, and recalculate routes. |
| 2026-08-09 | Design | Medium | Start/Destination Pin Labels | Created text labels ("START" / "DESTINATION") inside Leaflet divIcons directly above origin and destination pins for easy identification. |
| 2026-08-09 | Features | Medium | Available Routes Sidebar Section | Added separator divider and an "All Available Routes" list in the Navigator sidebar. Supports filtering and clicking to highlight/focus route path on the map. |
| 2026-08-09 | Features | High | Vehicle Types in Stops | Integrated routes with stops to list matching vehicle types inside Stops datatable, map marker popups, and the stop details dialog. |
| 2026-08-09 | Features | High | Edit/Create Stop Vehicle Types | Added MultiSelect to select and store vehicle types during stop creation/edit. Migrated database table, updated Eloquent relationships, validation, and backend service to support this capability. |
| 2026-08-09 | Features | Medium | Select All Label in Stops Multiselect | Styled select-all checkbox in PrimeVue MultiSelect dropdown header inside Stop creation/edit forms via global CSS rules to show the label "All" next to it (supporting body-appended portal overlay). |
| 2026-08-09 | Design | Medium | Optimized Stops Table Badge Layout | Redesigned the "Vehicle Types" column inside the stops datatable to use smaller compact badges, normal word wrap, and a maximum width constraint to prevent stretching. |
| 2026-08-10 | Features | High | Path Connector Anchor Selection | Implemented custom connector selection in RouteForm.vue. Users can click any existing anchor pin to highlight it, causing subsequent clicks on the map to extend/insert the path directly from that point instead of defaulting to the last pin. |
| 2026-08-13 | Features | Medium | Stop Notes & Default Stops Overlay | Added a 'Notes & Landmarks' column to the Stops list table and allowed global filtering on notes. Upgraded all Leaflet map stop popups (Stops, Routes, RouteForm, Navigator) to render descriptions and stopping vehicle badges on click. Enabled show stops overlay by default on page load. |
| 2026-08-13 | Features | High | Multiple Vehicles per Route | Integrated MultiSelect for assigning multiple vehicles to a route in RouteForm.vue. Updated Routes.vue details dialog to render chips of all assigned vehicles, and formatted Navigator.vue map tooltips to display vehicle codes. |
| 2026-08-13 | Features | High | Multiple Vehicle Types per Route | Refactored Route-VehicleType relationship to many-to-many. Replaced single Select dropdown with a PrimeVue MultiSelect component in RouteForm.vue, updated Routes.vue list/dialog to render multiple vehicle type badges, and updated Navigator.vue route filtering and map overlays. |
| 2026-08-13 | Interface | Low | Custom Layout Footer | Updated AppFooter.vue to display dynamic copyright year, Ironborne Studio, and Sons of Fe studio credits. |
| 2026-08-13 | Map Features | High | Dashboard Map Interaction | Enabled map centering/scrolling on selecting recent routes, increased map height to 600px, made map route polylines clickable to select the route, rendered a premium HTML-styled route description popup on click, added invisible thick interactive overlays (16px-20px weight) to maximize click hitboxes, and added a floating "Reset Route Selection" button below the map zoom controls (removing the table button). |
| 2026-08-14 | Map Features | High | Enhanced Stop Pin Styling & Sizing | Redesigned Stop markers across all map views (Stops, Navigator, RouteForm, Routes, Dashboard) to use a distinct teardrop pin with a white circular core (scaled to 38px for main/sequence stops, and 26px for all stops overlay). Physical stops overlay pins show a bus front icon, while sequence/route stops display their sequence number inside. |
| 2026-08-14 | Map Features | High | Map Explorer & Table Button Propagation | Created a full-page Map Explorer (/transport/routes/map) mapping stops/routes with a collapsible floating panel. Centers map on user's location on load. Added Map Explorer navigation button inside Routes, Vehicles, Vehicle Types, and Stops tables. Enabled filtering Stops table by Vehicle Types via an actions-slot MultiSelect dropdown. Fixed Map Explorer filtering reactivity and correctly computed implicit vehicle types for stops. Synced route selection click popup details with the dashboard, removed hover tooltips from map routes, and forced map redrawing when selecting the same route to ensure popups always reopen. |
| 2026-08-14 | Refactoring | High | Reorganized Folder Directories | Moved non-vehicle pages (Navigator, Routes, RoutesMap, Stops) and services (routes, stops) out of `vehicles/` folder into their own dedicated domains (`navigator/`, `routes/`, `stops/`). Cleaned up unused typescript imports, declarations, and type errors to ensure successful building. |
| 2026-08-16 | Map Features | High | Increased Stop Pin Sizes | Scaled sequence stop markers from 38px to 48px, and overlay physical stop markers from 26px to 36px across all maps (Dashboard, Navigator, RouteForm, Routes, RoutesMap, Stops). |
| 2026-08-16 | Map Features | High | Arm-before-Set Map Location | Configured Navigator map click registration to require focusing/clicking Origin or Destination input field first. Added animated active indicator badges and colored highlight borders. Supported unselecting/disarming the active field via clicking the clear button (x) or clicking outside the inputs/map. |
| 2026-08-16 | Map Features | High | GTFS-Flex Modelling UI | Added support in RouteForm.vue for toggling continuous pickup and continuous drop-off options (Not Allowed, Allowed Anywhere, Phone Agency, Coordinate with Driver). Added support in Stops.vue to toggle Stop Type between Point and Zone, enabling drawing/deleting polygon vertices on Leaflet maps and saving boundaries as polygon coordinates arrays. |
| 2026-08-16 | Navigation Features | High | Multimodal Connection Details | Updated Navigator.vue sidebar layout to dynamically display "Multimodal Connection" header instead of "Direct Connection" when rendering transfer itineraries computed via the new OpenTripPlanner backend routing integration. |
















