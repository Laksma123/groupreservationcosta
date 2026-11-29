# Costa Group Dining Reservation System (Group DRS) — Interactive Prototype

Live browser-based prototype demonstrating a unified **3-role group dining coordination workflow** connecting **Genova Shoreside**, **Shipboard DRS**, and **Travel Agencies / Group Leaders** with an interactive 3D vessel cutaway, 2D floor plan, and SAPI-ready table assignment export.

**Live Demo:** https://laksma123.github.io/groupreservationcosta/

---

## Key Capabilities Demonstrated

- **Role-Based Workspaces:** Separate operational views for Genova Shoreside, Shipboard DRS, and external Agency Group Leaders.
- **Interactive 3D + 2D Dining Map:** Synchronized WebGL 3D walkthrough (*Costa Smeralda* — *Ristorante Arlecchino*, Deck 6) and interactive 2D floor plan with real-time seat-capacity validation.
- **Structured Group Queue:** Replaces scattered email threads and manual screenshot markup with a trackable reservation pipeline (`Pending` → `Proposed` → `Re-Layout` → `Approved`).
- **SAPI-Ready Export:** Capacity-checked table assignment export with OWASP CSV formula-injection neutralization.

---

## Demo Access Codes

> **Note:** The quick-login shortcuts and sample codes below exist **strictly for static prototype evaluation**. In live production, all quick-login buttons and static demo codes are removed and replaced by Corporate SSO (Entra ID / OIDC) and server-issued signed tokens.

| Workspace / Role | Demo Code | Description |
| :--- | :--- | :--- |
| **Genova Shoreside Hub** | `GENOVADRS` | Manage group queue, assign dining periods, and track approval status |
| **Shipboard DRS Team** | `DRSCOSMA` | Allocate tables on 3D/2D map, issue group access codes, and export SAPI CSV |
| **Agency Group Leader** | `A98XKJ90` | Review proposed seating (44 Pax · Proposed) and approve or request changes |
| **Agency Group Leader** | `ALPINE86` | Sample group in `Re-Layout` status (86 Pax) |
| **Agency Group Leader** | `DIAMOND28` | Sample group in `Approved` status (28 Pax) |

---

## Repository Scope & Technical Review

This public repository contains **only the compiled static runtime bundle** required to host the interactive browser prototype on GitHub Pages.

Master 3D source files, system architecture blueprints, production backend integration specifications, and full security review documentation are maintained privately and available for internal IT review upon request.
