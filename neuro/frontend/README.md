# NeuroVision AI — Frontend

React (Vite) + Tailwind CSS frontend for the NeuroVision AI explainable ASD
detection platform. Built to plug directly into the FastAPI backend
(`neurovision-backend`) — same routes, same auth flow, same response shapes.

## Setup

```bash
npm install
cp .env.example .env
# edit .env if your backend isn't on http://localhost:8000
```

## Run

```bash
npm run dev
```

Make sure the backend (`uvicorn app.main:app --reload`) is running first —
this app has no offline/mock data mode of its own; it relies entirely on the
backend's `MODEL_READY` flag and `is_mock` response field to signal demo vs.
real predictions.

## What's wired up

- **Auth** — register/login pages, JWT stored in `localStorage`, Axios
  interceptors attach the access token to every request and auto-refresh on
  a `401` using the refresh token (falls back to logout + redirect if refresh
  also fails).
- **Dashboard** (`/dashboard`) — upload a `.nii`/`.nii.gz` file with a patient
  ID, see real upload progress, then a simulated multi-stage pipeline
  indicator (Sync → QC → Preprocess → Inference → Grad-CAM → Overlay →
  Store) while the backend processes the request. Result card shows
  prediction, confidence gauge, per-class probabilities, and the Grad-CAM /
  overlay viewer across axial/coronal/sagittal planes.
- **Mock mode banner** — any prediction with `is_mock: true` (i.e. the
  backend's `MODEL_READY=false`) shows a visible "demo prediction" banner, so
  the UI is always honest about whether the model is trained yet.
- **History** (`/history`) — paginated prediction list, confidence trend
  chart, and a detail view per prediction reusing the same result card.
- **PDF reports** — "Download PDF report" calls `POST
  /reports/generate/{id}` then streams `GET /reports/{id}/download` as a
  browser file download.

## Known gap: image URLs

The backend currently returns local filesystem paths in `heatmap_refs` /
`overlay_refs` (e.g. `storage/images/overlays/P001_axial_...png`), not public
URLs — there's no static file route serving them yet. Image slots render a
placeholder until that's added.

**All image URL resolution lives in one place:** `src/utils/resolveImageUrl.js`.
Once the backend adds a static route (e.g. `app.mount("/images",
StaticFiles(directory="storage/images"))`) or swaps to S3/GCS, update that
one function — no component changes needed.

## Project structure

```
src/
├── api/              # axiosClient (JWT interceptors) + auth/fmri/reports calls
├── context/           # AuthContext
├── components/        # ProtectedRoute, AppShell, UploadPanel, PredictionResultCard,
│                       # PlaneViewer, ConfidenceGauge, MockModeBanner, HistoryTable, HistoryChart
├── pages/              # LoginPage, RegisterPage, DashboardPage, HistoryPage, HistoryDetailPage
└── utils/              # resolveImageUrl.js
```

## Design notes

Signature accent is the "jet" colormap (blue → cyan → green → yellow → red)
— the exact palette Grad-CAM heatmaps render with — reserved for
confidence/data elements only (gauges, progress bars, the nav underline).
Typography: Space Grotesk (display), Inter (body), JetBrains Mono (patient
IDs, timestamps, confidence numbers — anything that's data reads as data).
