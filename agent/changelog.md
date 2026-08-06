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














