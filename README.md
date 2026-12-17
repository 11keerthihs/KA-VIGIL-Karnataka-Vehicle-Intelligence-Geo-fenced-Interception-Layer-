# KA-NETRA — Karnataka ANPR Toll Surveillance & Police HQ Dispatch

**KA-NETRA** (*Karnataka Network for Enforcement, Toll Recognition & Alerting*) is a full-stack Automatic Number Plate Recognition (ANPR) command platform built exclusively for Karnataka-registered vehicles (`KA-01` to `KA-71`). It connects toll-gate cameras and AI CCTV feeds to a real-time Police Headquarters seizure dispatch system using $O(n \log n)$ RTO-partitioned indexing and Role-Based Access Control (RBAC).

---

## Core Capabilities

- **Latest AI ANPR Vision (`/api/anpr/analyze`)**: Extracts Indian HSRP number plates, vehicle type, color, and confidence from toll-gate CCTV frames, uploaded images, or live camera streams via server-side Gemini Vision.
- **Karnataka-Only 3-Stage $O(n \log n)$ Matcher**:
  1. **RTO Partition (`KA-01` to `KA-71`)**: Routes every Karnataka plate to its dedicated RTO Partition UID (`KA-DST-01`–`KA-DST-71`, e.g., `KA-06` Tumakuru, `KA-44` Tiptur), while automatically rejecting out-of-state plates (`MH`, `TN`, `AP`, etc.).
  2. **Series Alphabet Segregation**: Sub-partitions plates inside each RTO by the alphabet letter immediately following the district number (e.g., `KA-DST-06-ALPHA-M`) and sorts via deterministic Merge Sort ($O(n \log n)$).
  3. **Complete Plate Binary Search**: Searches the sorted Alphabet Bucket in $O(\log k)$ comparisons and outputs either **SEIZE THE VEHICLE** (triggering an immediate Police HQ alert) or **NO COMPLAINT REGISTERED**.
- **Role-Based Authority (Citizens, Toll Police, HQ Command)**:
  - **Citizen / Vehicle Owner (`CITIZEN`)**: Can file and track their own **Missing Vehicle** complaint (`MISSING`) and check plate clearance status without access to police crime dossiers or HQ seizure dispatches.
  - **Toll-Gate Police (`TOLL_POLICE`)**: Operates toll-gate ANPR scanners, registers crime/missing vehicles, dispatches HQ alerts, and marks vehicles as `INTERCEPTED` at toll barriers.
  - **Police HQ Admin (`HQ_ADMIN`)**: Full command access to confirm final **Vehicle Seizure (`SEIZED`)**, close cases, audit scan logs, and assign officer roles (`TOLL_POLICE` / `HQ_ADMIN`).

---

## Running in Visual Studio Code

1. **Open the Folder**: Open the repository folder in Visual Studio Code.
2. **Install Dependencies**:
   ```bash
   npm install
   ```
3. **Configure Environment**: Copy `.env.example` to `.env` and add your Gemini API key:
   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   PORT=3000
   ```
4. **Launch the App**:
   - Press **F5** (uses `.vscode/launch.json`), or run:
     ```bash
     npm run dev
     ```
   - Open `http://localhost:3000`.
5. **Production Build & Health Check**:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm run dev
   ```
   Verify server status anytime at `GET /api/health`.

---

## Pushing to GitHub

```bash
git init
git add .
git commit -m "feat: KA-NETRA Karnataka ANPR toll surveillance, O(n log n) RTO index, and RBAC"
git branch -M main
git remote add origin https://github.com/<your-username>/ka-netra-anpr.git
git push -u origin main
```

> `.gitignore` excludes `node_modules/`, `dist/`, and `.env*` secrets automatically so sensitive keys are never committed.
