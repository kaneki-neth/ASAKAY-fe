# Architectural Decisions

| Date | Decision | Rationale | Outcome |
| :--- | :--- | :--- | :--- |
| 2026-06-03 | Agent Persona System | To ensure long-term knowledge preservation and continuity across sessions. | Infrastructure established. |
| 2026-08-14 | Stop Pin Redesign & Sizing | To make stops visually unique, instantly recognizable as public transit boarding points, and standardized across the entire application map interfaces. | Integrated a teardrop pin with a white circular core (scaled to 38px for main/sequence stops, and 26px for all stops overlay). Physical stops show a bus front icon, while sequence/route stops display their sequence number inside. |
| 2026-08-14 | Full-Page Map Explorer | Decided to build the map explorer as a full-page view rather than a modal to provide enough canvas space for filters, overlays, and stop details without layout compression. | Implemented RoutesMap.vue under /transport/routes/map. |
| 2026-08-16 | Increased Stop Pin Sizes | To improve map visibility, readability of sequence numbers inside pins, and overall user experience. | Scaled sequence stop markers from 38px to 48px, and overlay physical stop markers from 26px to 36px. |
| 2026-08-16 | Arm-before-Set Map Location | To prevent accidental clicks on the map from overwriting set Origin/Destination values and improve UX flow. | Implemented activeInput state tracking in Navigator.vue. Clicking or focusing a field arms it for map selection, displaying a clear pulsed indicator and a highlighted input border. Disarms automatically upon selecting a location, clicking the clear button (x), or clicking outside the inputs/map. |
