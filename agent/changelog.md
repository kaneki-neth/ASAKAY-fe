# Changelog

| Date | Update | Category | Description |
| :--- | :--- | :--- | :--- |
| 2026-06-03 | Initial Setup | Infrastructure | Created `GEMINI.md`, `agent/` directory, and `project/` directory with initial knowledge files and patterns. |
| 2026-06-03 | API Config Update | Configuration | Migrated hardcoded API base URL to environment variable `VITE_API_BASE_URL`. |
| 2026-08-05 | Stops UI Refactor | Stops Module / UI | Removed read-only Latitude/Longitude inputs from Transport Stop creation dialog, added location validation, implemented "Remove Marker" functionality, enhanced the Notes/Landmarks layout with a helper guidance card, and upgraded the map layer to standard OSM tiles for clearer street views. |
| 2026-08-05 | Global Toast Lifetime | Toast Service | Intercepted the PrimeVue Toast service at the app level to enforce a shortened auto-close duration globally (1.5s for normal notifications, 2.5s for errors). |
| 2026-08-05 | Route Path Editor | Routes Module | Upgraded map to standard OSM tiles, enabled polyline click-to-insert intermediate anchors, added loop route toggles, implemented individual anchor deletion, made the Path Architect HUD overlay collapsible, and added interactive map focusing when clicking stops in the sidebar. |
| 2026-08-05 | Navigator Map Upgrade | Navigator Module | Upgraded the map layer in the Route Explorer (Navigator) view to standard OSM tiles for clearer street levels and names during pathfinding visualization. |
| 2026-08-05 | Sidebar Auto-Collapse | Navigation Layout | Implemented automatic menu sidebar collapsing on enter and restoration on exit for the Route Form (Create/Edit) and Navigator pages. |
| 2026-08-05 | Detail View Modals | Transport Modules | Implemented read-only detail modals for both Transport Stops and Routes (with leaflet map visualization) and replaced native table buttons with standard outlined PrimeVue Buttons for design uniformity. |
| 2026-08-05 | Geolocation Support | Transport Modules | Added a floating geolocation button to Stops creation/editing map, Route creation/editing map, and Navigator map. Additionally, set the default map center for new route creation directly to the user's current location on load. |
| 2026-08-06 | Autocomplete Search | Transport Modules | Integrated AutoComplete fields on Navigator/Stops with OSM Geocoding. Added clear buttons, select event fixes, auto-focus, matched text sizes, fixed type error, upgraded all circular map markers to premium SVG teardrop pins, and implemented Coordinates Fallback ("Pin at lat, lng") for geocoder loading/fails. |
| 2026-08-07 | Renamed Transports to Vehicles | Vehicle Management | Replaced inconsistent user-facing naming of 'Transport/Transports' with 'Vehicle/Vehicles' on the Vehicles page, Vehicle Types page, and Dashboard overview. Fixed compile and unused import errors. |
| 2026-08-07 | Refactored Vehicles Form to Modal | Vehicle Management | Refactored the vehicle creation and editing form from a right-aligned Sidebar Drawer to a Dialog modal, aligning it with other creation flows in the system (e.g. Roles, Stops, Vehicle Types). |
| 2026-08-07 | Added Action Buttons | Vehicle Management | Replaced raw HTML buttons hidden behind hover states with standard outlined PrimeVue `<Button>` components (Edit/Delete in Vehicle Types; View/Edit/Delete in Vehicles) for consistent UX. |
| 2026-08-07 | Associated Vehicles with Routes | Route Management | Added vehicle dropdown selection on Route creation/editing, populated dynamically based on the selected vehicle type. Renamed 'Mode' to 'Type' in form headers, list headers, and detail views. |
| 2026-08-07 | Start & End Stop Indicators | Route Management | Added Start & End stop indicators to Routes. Colored start stops green and end stops red on both map components, added a Start & End Stops column to the routes table, and displayed them clearly in the detail modal and stop sequence editor. |
| 2026-08-07 | Set Route Code Optional | Route Management | Removed frontend validation requiring route code during creation and editing, allowing routes to be saved without a code. |
| 2026-08-07 | Safe Update Verifications | System Alignment | Aligned error handling with backend service updates to ensure that any failed update operations abort correctly and prevent false-positive success toasts. |
| 2026-08-09 | New Vehicle creation on RouteForm | Vehicle Management | Added inline "New" button next to Vehicle dropdown on RouteForm and implemented Create Vehicle modal/dialog logic. The "New" button is hidden once a vehicle is selected and reappears if cleared. |
| 2026-08-09 | Conditional Stop Marker Dragging | Stop Management | Updated Stops.vue map marker so that it is only draggable when editing already existing stops. For newly added/created stops, the marker is non-draggable, and the "Draggable Marker" UI badge is hidden. |
| 2026-08-09 | Toggle All Stops on Route Map | Route Management | Implemented a map layers toggle button (top-right controls) and a HUD toggle switch inside Path Architect in RouteForm.vue to display/hide all created stops. Stops are loaded from the database, rendered as slate SVG pins, and clicking them displays a Leaflet popup showing their names. |
| 2026-08-09 | Toggle All Stops in Stop Dialog | Stop Management | Added a map controls toggle button (floating Controls) to the Map in Stops.vue's creation/edit dialog, allowing users to toggle all other stops on the map. Shows their names in a Leaflet popup on click. |
| 2026-08-09 | Navigator Map Overlays | Navigator Module | Renamed "Transport Mode" to "Vehicle Type" in sidebar. Added map overlays control HUD (top-left of map) containing ToggleSwitches for displaying all routes filtered by active vehicle type selections (with sticky name tooltips) and all physical stops (purple markers showing names in popups). |
| 2026-08-09 | Flexible Routing Fallback | Navigator Module | Implemented client-side Hail-and-Ride (proximity-based) pathfinding fallback. Runs if the backend /navigate endpoint fails or returns no routes, computing boarding/alighting points within 400m along the route's polyline and calculating walking/riding segments seamlessly. |
| 2026-08-09 | Route Vehicle Type Pills | Navigator Module | Added helper functions to resolve vehicle types for recommended route segments and display premium vehicle type pills/icons on each recommended route card and segment detail. |
| 2026-08-09 | Suppress Fallback Error Toasts | API Service | Configured Axios response interceptor to check for skipErrorToast config, and enabled it on the Navigator /navigate request to suppress redundant error popups during client-side fallback routing. |
| 2026-08-09 | Draggable Origin/Dest Pins | Navigator Module | Configured origin and destination map pins to be draggable. Listens to dragend events to dynamically resolve new coordinates, geocode addresses, and trigger pathfinding searches. Swapped pins re-bind events correctly. |
| 2026-08-09 | Start/Destination Pin Labels | Navigator Module | Created floating text badge indicators ("Start" and "Destination") directly above the map pin teardrops inside the Leaflet divIcon template for easy identification. |
| 2026-08-09 | Available Routes Sidebar Section | Navigator Module | Added a visual divider separator and a new "All Available Routes" section to the sidebar, listing all routes matching active vehicle type filters. Clicking an available route focuses it on the map and toggles its overlay polyline. |
| 2026-08-09 | Vehicle Types in Stops | Stops & Navigator | Integrated stops with routes to dynamically identify stopping vehicles. Added a "Vehicle Types" column in the Stops list datatable, added popup listings on map stop pins in both Stops and Navigator pages, and added a detailed "Stopping Vehicle Types" card in the read-only stop details dialog. |
| 2026-08-09 | Edit/Create Stop Vehicle Types | Stops & Backend API | Added a MultiSelect component to allow selecting vehicle types during creation and update of stops in Stops.vue. Added a pivot table migration, updated Stop model relationships with auto-eager loading, and updated form requests validation and service classes on Laravel backend to sync associations. |
| 2026-08-09 | Select All Label in Stops Multiselect | Stop Management | Added a clear global CSS-based "All" text label next to the select-all checkbox in the PrimeVue MultiSelect dropdown header inside the Stop Form (targeting body-appended portal overlay). |
| 2026-08-09 | Optimized Stops Table Badge Layout | Stop Management | Redesigned the "Vehicle Types" column in the Stops datatable to use compact badges and allow wrapping text layout (!whitespace-normal), preventing table column stretching. |
| 2026-08-10 | Path Connector Anchor Selection | Route Creator Map | Implemented connector selection for path builder anchors in RouteForm.vue. Clicking an anchor highlights it (glowing badge) and configures subsequent map clicks or line splits to insert new points after the selection, allowing paths to be extended from any intermediate point. Deletions auto-rebind active connector correctly. |
| 2026-08-13 | Display Stop Notes & Default Stops On | Stop Management | Added a 'Notes & Landmarks' (description) column to the Stops list table and allowed global search filtering on descriptions. Upgraded Leaflet map stop popups across Stops, Routes, RouteForm, and Navigator views to display stop descriptions/notes and stopping vehicle types. Configured all maps to display stops overlay by default on page load. |
| 2026-08-13 | Multiple Vehicles per Route | Route Management | Refactored Route-Vehicle relationship to support multiple vehicles per route (One-to-Many). Replaced the single Select dropdown with a PrimeVue MultiSelect component in RouteForm.vue, updated Routes.vue to render assigned vehicle badge chips in the details dialog, and formatted Navigator.vue map tooltips to display vehicle codes. |
| 2026-08-13 | Multiple Vehicle Types per Route | Route Management | Refactored Route-VehicleType relationship to support multiple vehicle types per route (Many-to-Many). Created route_vehicle_type pivot table, updated Eloquent models, validation requests, RouteResource, and RouteService. Swapped the single vehicle type Select with a MultiSelect component in RouteForm.vue, updated Routes.vue DataTable and details dialog to display all associated vehicle type badges, and updated Navigator.vue filtering and overlay rendering. |
| 2026-08-13 | Custom Layout Footer | Layout Styling | Updated AppFooter.vue to display dynamic copyright year, Ironborne Studio, and Sons of Fe studio credits. |
| 2026-08-13 | Dashboard Map Interaction | Dashboard Module | Enhanced route selection from the Recent Route Activity table to scroll the map container into view, increased map height to 600px, made map route polylines clickable to select the route, implemented detailed route description popups, added invisible thick interactive overlays (16px-20px weight) to maximize click hitboxes, and added a floating "Reset Route Selection" button below the map zoom controls (removing the table button). |


















