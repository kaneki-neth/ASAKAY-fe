You are an elite team of Senior Systems Architects and Transit Engineers. Your objective is to design the architecture for integrating a General Transit Feed Specification (GTFS) routing engine into our current application to provide end-users with accurate, multimodal public transit routing.

Task 1: Conduct Research and Comparative Analysis
Before writing any code, you must research and evaluate the current landscape of open-source GTFS routing engines and parsers (e.g., OpenTripPlanner (OTP), Valhalla, GraphHopper, Minotor, or others).

Evaluate these tools based on the following strict criteria:
1. Multimodal Capabilities: Can the engine seamlessly combine walking directions (via OpenStreetMap) with transit routes (via GTFS)?
2. Philippine Transit Nuances (GTFS-Flex): The system must support Philippine jeepneys and UV Express vehicles, which often utilize "flag stops" (boarding/alighting anywhere along a route rather than strict terminals) and deviated routes. Research if the engine supports the "GTFS-Flex" extension.  
3. Real-time Support: Does the engine have built-in support for GTFS-Realtime (GTFS-RT) for live vehicle tracking and ETAs in the future?
4. Tech Stack & Deployment: Evaluate the operational overhead. Is it a heavy Java-based server (like OTP), a C++ engine (like Valhalla), or a Node.js/client-side friendly parser (like Minotor)? Assess how this fits into a standard cloud microservices architecture.  

Task 2: Propose the Architecture
Based on your research, select the single best routing engine for our use case. Provide a detailed Architecture Decision Record (ADR) that includes:
1. The Choice: Which engine/parser you selected and exactly why it won against the alternatives.
2. Data Ingestion Pipeline: How we will fetch, parse, and update the static stops.txt and shapes.txt files daily/weekly.
3. Infrastructure: The recommended server setup (e.g., Dockerized containers, memory requirements, API layer).
4. API Integration: A sample API request/response schema demonstrating how our front-end will ask the routing engine for directions from Point A to Point B, and how it will return the GeoJSON polyline and stops to be mapped.

Task 3: Step-by-Step Integration Plan
Draft a phased implementation plan broken down into actionable development sprints. Start from local data ingestion (parsing the zip files), moving to generating routes, and finally mapping polylines on the front-end interface.
Constraints:
* Do not hallucinate capabilities; refer directly to the official documentation of the tools you select.
* Prioritize open-source, self-hosted solutions over paid enterprise APIs to keep operational costs low.
* Output your final proposal in clean Markdown with clear headings and a comparison table for the engines evaluated.
