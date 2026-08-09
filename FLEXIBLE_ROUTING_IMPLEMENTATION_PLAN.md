# Implementation Plan: Hail-and-Ride (Polyline-Based) Routing System

This document outlines the strategy for transitioning ASAKAY's public transportation pathfinding engine from a rigid **Stop-to-Stop** constraint model to a flexible **Hail-and-Ride (Polyline-Proximity)** routing model.

---

## 1. Executive Summary & Objective

In flexible transportation networks (e.g., jeepneys, local vans, and flag-stop buses), passengers can board or alight at any location along the vehicle's route, rather than strictly at designated stops. 

The current system throws a `"No transport stops found..."` error if there are no registered `Stops` within 500 meters of the origin or destination, even if a route path (polyline) runs directly past the user's location.

**Objective:** Upgrade the navigation engine to match routes based on the proximity of the user's origin/destination to the **Route Polyline**, while retaining **Stops** as visual landmarks and transfer nodes.

---

## 2. Technical Architecture & Changes

### A. Database Layer
To calculate distances between a user's coordinate and a route's path, we must ensure the route's path is stored as a spatial geometry.

* **Current State:** Route coordinates are stored as a JSON array or a text field (`polyline_coordinates`).
* **Proposed State (using PostgreSQL/PostGIS):**
  * Ensure the backend database has `PostGIS` enabled.
  * Add a `geography(LineString, 4326)` column named `geom` to the `routes` table.
  * Maintain a database trigger or backend hook that updates `geom` whenever `polyline_coordinates` are updated.

### B. Backend Pathfinder (`/navigate` API Endpoint)
The core pathfinding algorithm will be updated from stop-matching to a hybrid polyline-matching logic.

```mermaid
graph TD
    A[Start Search: Origin & Dest] --> B[Find Routes near Origin Polyline]
    A --> C[Find Routes near Dest Polyline]
    B --> D{Common Route?}
    C --> D
    D -- Yes: Single Route --> E[Verify Direction of Travel]
    D -- No: Multi-Route --> F[Find Intersection Stops/Transfer Nodes]
    E --> G[Generate Segment & Alight Points]
    F --> G
    G --> H[Return Itinerary Response]
```

#### Step 1: Spatial Proximity Query
Query for all routes whose polylines pass within a designated threshold (e.g., 300 meters) of the user's clicked coordinates.
```sql
SELECT id, name, color, vehicle_type_id
FROM routes
WHERE ST_DWithin(
    geom,
    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
    300 -- 300 meters threshold
);
```

#### Step 2: Direction of Travel Validation
To verify that the vehicle is going the correct direction, calculate the fractional location (or index) of the closest point on the line string:
* Let $L$ be the route's LineString geometry.
* Let $P_{origin}$ be the user's origin point.
* Let $P_{destination}$ be the user's destination point.
* Find the projection fractions:
  $$F_{origin} = \text{ST\_LineLocatePoint}(L, P_{origin})$$
  $$F_{destination} = \text{ST\_LineLocatePoint}(L, P_{destination})$$
* **Validation:** The route is valid only if $F_{origin} < F_{destination}$ (for one-way routes). If it is a loop route, we may split the loop or return it.

#### Step 3: Transfer Point Calculation (Multi-Route Journeys)
If no single route connects the origin and destination, the engine must find transfer stops:
* Find Route A passing near Origin.
* Find Route B passing near Destination.
* Identify registered **Stops** that are associated with *both* Route A and Route B.
* Route the user from Origin $\rightarrow$ Route A $\rightarrow$ Common Stop (Transfer) $\rightarrow$ Route B $\rightarrow$ Destination.

---

## 3. Frontend Integration (Route Explorer UI)

To maintain a premium user experience, the UI must clearly communicate that boarding/alighting points are projected onto the route line:

1. **Boarding / Alighting Markers:**
   * Instead of drawing a walk line to a random nearby stop, draw the walk line directly to the **closest point on the route line** (the projection point).
   * Render a small "Board Here" marker icon (e.g., a green circle) and an "Alight Here" icon (e.g., a red circle) on the route path.
2. **Visual Tooltips:**
   * Update the path instructions panel:
     * *Old:* `"Ride Jeepney from stop A to stop B"`
     * *New:* `"Walk 150m to [Street Name], ride Jeepney toward [Direction], alight near [Destination Street/Landmark]"`
3. **Retain Stops for Context:**
   * Overlay physical stops on the map so users know where major landmarks are, but do not block routing if a user is not standing right on one.

---

## 4. Phased Roadmap

| Phase | Task | Deliverables | Est. Effort |
| :--- | :--- | :--- | :--- |
| **Phase 1: DB Migration** | Setup PostGIS extension and generate spatial geometries for existing routes. | Migration scripts, triggers. | 1 day |
| **Phase 2: API Rewrite** | Refactor backend `/navigate` service helper to use `ST_DWithin` and `ST_LineLocatePoint`. | Updated `/navigate` route finder logic. | 2-3 days |
| **Phase 3: Frontend Upgrade** | Update `Navigator.vue` map layer to show boarding/alighting projection points and instructions. | Dynamic segment paths on map. | 2 days |
| **Phase 4: Testing & QA** | Test direction validation, loop routes, multi-route transfers, and edge cases. | QA report, bug fixes. | 1 day |

---

## 5. Potential Risks & Mitigation

* **Performance of Spatial Queries:**
  * *Risk:* Running spatial distance calculations on many complex polylines can be slow.
  * *Mitigation:* Ensure a spatial index (`GIST` index) is created on the route's geometry column:
    ```sql
    CREATE INDEX idx_routes_geom ON routes USING GIST (geom);
    ```
* **Bi-directional Routes with Single Polylines:**
  * *Risk:* If a route represents both directions under one geometry, $F_{origin} < F_{destination}$ might block return trips.
  * *Mitigation:* Explicitly model inbound and outbound route paths as separate records in the database (e.g., `Jeepney 01 - Northbound` and `Jeepney 01 - Southbound`).
