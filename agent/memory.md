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
