# Architectural Decisions

| Date | Decision | Rationale | Outcome |
| :--- | :--- | :--- | :--- |
| 2026-06-03 | Agent Persona System | To ensure long-term knowledge preservation and continuity across sessions. | Infrastructure established. |
| 2026-08-14 | Stop Pin Redesign & Sizing | To make stops visually unique, instantly recognizable as public transit boarding points, and standardized across the entire application map interfaces. | Integrated a teardrop pin with a white circular core (scaled to 38px for main/sequence stops, and 26px for all stops overlay). Physical stops show a bus front icon, while sequence/route stops display their sequence number inside. |
| 2026-08-14 | Full-Page Map Explorer | Decided to build the map explorer as a full-page view rather than a modal to provide enough canvas space for filters, overlays, and stop details without layout compression. | Implemented RoutesMap.vue under /transport/routes/map. |

