# QuietLine — Agentic AI Call-Bombing Defense

**Live demo:** `https://<your-site-here>` — replace this with your deployed URL  
**Discipline:** Agentic AI × cybersecurity  
**Role:** Solo build — product, pipeline design, front end, evaluation  
**Stack:** React 19 · TypeScript · Vite 7 · Tailwind CSS v4 · hand-rolled SVG · Node 22 (optional zero-dependency telephony backend)

QuietLine is a portfolio-ready case study and interactive prototype of a four-agent defense
pipeline for call-bombing. It watches synthetic masked call telemetry arrive in real time,
correlates a coordinated campaign, explains the evidence, drafts the smallest useful response,
and stops at a human approval gate before anything could happen.

The dashboard works instantly on a synthetic stream. It can also subscribe over SSE to the
included Node backend, which moves the risk engine server-side and can ingest metadata from a
Twilio Voice number you control (caller number, time, duration, status). After an operator
approves, the backend answers unknown callers with a "press 1 to continue" prompt while
allowlisted callers keep ringing. Metadata only: no call audio is requested or stored.

It is a defense project by design: there is no dialer, no target list, no telephony credential,
and no call-bombing service was visited, scraped, or contacted.

> **Honest scope.** This is a browser prototype with an optional telephony backend, not a deployed
> carrier product. The default live feed and the replay are synthetic. The Twilio adapter is real
> code and its Twilio mode is covered by signed-webhook integration tests, but no Twilio number is
> registered in this build and no LLM is called at runtime. No call audio is requested, received or
> stored. The site and the resume brief keep that line attached.

---

## What is in the site

| Section | What you can do |
| --- | --- |
| **Why** | The problem framing: one call proves nothing, blocking is blunt, autonomy needs a brake. |
| **Pipeline** | Listener → Detective → Strategist → Dispatcher, plus the human gate that can veto any plan. |
| **Live ops** | A real-time console. Default: synthetic calls arrive at a 1× clock in your browser. Backend mode: the console subscribes over SSE to a QuietLine backend and renders its server-side snapshots; a demo source or a Twilio Voice webhook can feed that backend. Includes a per-call review table. |
| **Replay** | A deterministic, frame-by-frame version of the same hand-off across three campaign archetypes. |
| **Evidence** | A threshold explorer over a seeded 200-session benchmark: precision, recall, F1 and ROC-AUC. |
| **Build notes** | What is actually built, what is blueprint only, and the guardrails. |
| **Brief** | Copy-ready resume summary, six bullets, a 60-second pitch, and a downloadable Markdown case study. |

### How the live console works

- A synthetic event source emits call attempts every 250 ms on a 1× clock, ramping from a
  baseline of about 0.35 calls/s to roughly 10 attack attempts/s.
- On each tick the engine recomputes risk (0–1) from sliding-window features: ring rate vs
  baseline, caller-ID dispersion, short-call share, and corroborating abuse reports.
- When risk reaches **0.80** the pipeline escalates automatically to the human gate and drafts a
  plan. Nothing external executes.
- **Approve** → unknown callers are challenged, known callers keep ringing, the ring rate drops,
  and the incident closes when the 7-second window clears. Detection time, window-clear time,
  peak/final ring rate and challenged-call counts are reported and logged.
- **Decline** → no containment; the record shows the operator's decision and monitoring continues.
- Every run can be exported as a Markdown incident record.

In synthetic mode, timings are measured by the browser event loop. In backend mode the score,
incident state and timings are computed by the Node service from webhook metadata or its demo
generator. Neither mode is a claim of carrier-grade latency or field detection performance.

---

## Real telephony backend (optional)

The repo also contains a zero-dependency Node service in `server/`. It is the seam between a real
telephony provider and the dashboard. The static site keeps working without it.

```text
Caller → your Twilio number → Twilio Voice webhook → QuietLine backend → SSE → QuietLine dashboard
                                     │
                                     └── TwiML: dial the protected number, or "press 1 to continue" once a human has approved screening
```

- **Ingestion** — `POST /telephony/twilio/voice` receives one event per call with caller number, time and status. `POST /telephony/twilio/status` supplies duration and final status.
- **Signature validation** — every Twilio webhook is verified with Twilio's HMAC-SHA1 signature scheme. Twilio mode refuses to start without `TWILIO_AUTH_TOKEN`; unsigned or badly signed requests are rejected with 403 (covered by tests).
- **Risk engine** — the same sliding-window logic now runs server-side over the last few seconds of call attempts (ring rate vs baseline, caller-ID dispersion, short-call share, corroborating reports). The incident opens when risk reaches the gate threshold (default 0.80).
- **SSE** — `GET /api/stream` sends a snapshot on every change. The Live ops console switches its data source from the in-browser synthetic generator to this stream; the same dashboard renders it.
- **Call review** — every snapshot carries the 12 most recent call attempts, newest first: arrival time, masked caller (`+1••••••01`), duration once the provider reports it, and handling (dialed, challenged, or press-1 verified), plus whether the caller was known/allowlisted. Nothing full, nothing audio.
- **Human gate** — `POST /api/decisions` with `approve`, `decline` or `lift` and the `x-operator-key` header. In Twilio mode, approval is what arms screening; callers cannot be challenged without it. An unanswered gate withdraws itself after risk has stayed low.
- **Call control** — while screening is armed, the TwiML returned to Twilio challenges unknown callers with a `<Gather>` prompt ("press 1 to continue"); allowlisted numbers and callers who pressed 1 are dialed to `PROTECTED_NUMBER`; everyone else is never connected. Screening lifts automatically at the end of `SCREENING_TTL_SECONDS` (default 900 s for live calls, 30 s in demo mode).
- **Endpoints** — `GET /api/health`, `GET /api/stream`, `POST /api/decisions`, `POST /api/demo/reset`, `POST /telephony/twilio/voice`, `POST /telephony/twilio/verify`, `POST /telephony/twilio/status`.

### Metadata only — no recordings

Detection does not need audio, so QuietLine does not ask for it. Only caller number, time, duration
and status are handled. TwiML responses contain call-control instructions only; the server reads no
recording fields and never asks the provider to record. Caller IDs are used in memory for the
allowlist, dispersion and challenges, masked in snapshots, traces and records, and pruned after the
retention window. That is the privacy story on the resume: **detects coordinated calling without
storing any call audio**.

If you ever add recordings: only on your own test number, with a spoken consent notice at the start
of the call, stored securely, access-controlled and retained for the minimum time. That is outside
this build.

### Running the backend

Requires Node 20.19+ or 22.12+. There are no packages to install.

```bash
cd server
cp .env.example .env      # edit values
npm start                 # node src/index.mjs
npm test                  # node:test integration suite
```

Start in demo mode (`DEMO_MODE=true`, no credentials): the backend injects a synthetic burst into
the server-side risk engine and serves snapshots over SSE, so you can connect the dashboard without
any telephony account. Twilio mode (`DEMO_MODE=false`) requires `TWILIO_AUTH_TOKEN` and refuses to
start without it. Every setting is documented in `server/.env.example`.

---

## Quick start (local)

Requires **Node.js 20.19+ or 22.12+** (Vite 7). `.nvmrc` pins 22 for hosts that read it.

```bash
npm install
npm run dev        # local dev server, usually http://localhost:5173
npm run build      # produces dist/index.html (single self-contained file)
npm run preview    # serves the production build locally
```

There are no environment variables, API keys, databases or backend services to configure.

The production build is one HTML file with JavaScript, CSS and Latin-subset fonts inlined. That
\1
### Run the backend locally (demo mode, no Twilio account needed)

```bash
cd server
npm start          # zero dependencies to install; listens on http://localhost:8080
```

With no Twilio credentials the backend starts in **demo mode**: a built-in event source injects a
synthetic burst into the same server-side risk engine, and `POST /api/demo/reset` starts a fresh
run. Set `OPERATOR_KEY` in `server/.env` for anything public. Then open the site, go to
**Live ops → Data source → Backend · SSE**, enter `http://localhost:8080` plus the operator key,
and press **Connect**. To exercise the real Twilio webhook path locally, configure Twilio
credentials and expose the backend over HTTPS with a tunnel.

---

## How to use the website (visitor guide)

### 1. Watch the live incident — the main demo

1. Click **“Watch the live feed”** in the hero, **“Open live feed”** in the header, or
   **Live ops** in the navigation.
2. The console **auto-starts the first time it scrolls into view** and opens the synthetic
   telemetry stream. If your system requests reduced motion, it waits for you to press
   **Start live feed**.
3. Watch the top row update four times a second: calls on line, caller IDs seen, ring rate per
   minute and campaign risk. The chart is a rolling 24-second window of calls in 2-second bins:
   orange bars are attack traffic, grey bars are baseline or screened traffic, the dashed line is
   the expected baseline, and the lime marker shows when the alert fired.
4. Within a couple of seconds the burst trips the 0.80 risk gate. The status changes to
   **“Human decision required”**, a plan appears in the incident file, and the feed keeps
   running while you decide. Expand **What the evidence says** to see how the points add up to
   the risk score.
5. Choose **Approve plan** to watch the approved scope take effect: unknown callers are
   challenged while verified callers keep ringing, the ring rate falls, and the incident closes
   once the risk window clears. You get detection and clearance timings, peak/final ring rate,
   a sealed trace, and **Download incident record** (a Markdown audit trail).
6. Or choose **Decline · keep monitoring**: nothing is screened, the flood continues, and the
   record states that no external action was taken.
7. Use **Pause / Resume** to freeze or continue the clock, **Restart** to reset the current
   stream, and **New stream** after a session closes to run it again. Every run is slightly
   different because call arrivals are probabilistic.

### 1b. Use your own Twilio number (optional)

1. Deploy the backend from `server/` to a public HTTPS host (see "Deploy the telephony backend" below) and set the variables from `server/.env.example`. Start in demo mode first to confirm the dashboard connects.
2. In the Twilio Console, open **Phone Numbers → Manage → Active numbers → your number → Voice configuration**. Set **A call comes in** to a webhook: `https://<your-backend>/telephony/twilio/voice` with HTTP `POST`, and set **Call status changes** to `https://<your-backend>/telephony/twilio/status` with HTTP `POST`.
3. Set the backend environment: `DEMO_MODE=false`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `PROTECTED_NUMBER` (the phone that should ring when a call is allowed — verify it in your Twilio trial account if required), `ALLOWLIST_NUMBERS` (numbers that must always ring through; may be empty), `PUBLIC_BASE_URL` (the backend's public HTTPS origin), `OPERATOR_KEY` and `DASHBOARD_ORIGIN`.
4. Restart the backend. In the dashboard choose **Backend · SSE**, enter the backend URL and operator key, and press **Connect**. Call your Twilio number from another phone. Within a second or two the call appears in the **Call review** table as a *Dialed* row with a masked caller ID; its duration fills in when Twilio sends the status callback. Ordinary calls keep risk low and will not reach the gate — demo mode is the way to rehearse the gate and screening flow, or lower `GATE_THRESHOLD` for testing only.
5. When the risk gate is reached, press **Approve plan**. For the lifetime of the screening TTL, unknown callers are answered with the "press 1 to continue" prompt; allowlisted callers are bridged to `PROTECTED_NUMBER`; a caller who presses 1 is bridged and remembered for that screening window. **Lift screening now** ends it early; otherwise it lifts automatically at TTL expiry.

Twilio trial accounts have their own limits and restrictions; check them in the console. For another
provider (Exotel, Plivo, Knowlarity) you need a small adapter that verifies that provider's
signatures and returns its call-control instructions; it can reuse the engine and SSE stream as they are.

**Call review.** Below the chart and the agent trace, the *Call review* panel lists the 12 most recent call attempts, newest first: session time, masked caller ID, duration (once the provider has reported it) and how the call was handled — *Challenged*, *Dialed*, or *Rang line* for the synthetic source — with *known* or *press-1 verified* markers. It answers the practical question "did that call ring, and what did QuietLine do with it?" The downloadable incident record repeats the same table. No audio, transcript or full caller number is shown anywhere.

**If someone calls you:** the call appears in *Call review* only when the console is connected to a backend (**Backend · SSE**) whose address your Twilio number's webhooks point at. On the default synthetic source — or in this page with no backend connected — real calls do not appear. A single legitimate call is treated as ordinary traffic and will not trip the risk gate; the pipeline escalates on a sustained burst (which you can rehearse instantly with the synthetic source).

### 2. Replay the incident, frame by frame

Open **Replay** and pick one of three synthetic campaigns: *Weekend flood* (burst), *Slow drip*
(low-and-slow), or *On-call spoof* (a clinic's rota). Each tab opens at the human gate so you can
study the evidence and plan first. Press **Watch from the start** to replay the agent hand-off,
**Skip to the gate** to jump ahead, then approve or decline and download the decision record.
This is the deterministic, inspectable cut of the live demo.

### 3. Explore the evaluation trade-off

Open **Evidence**. Drag the alert-threshold slider (or use the presets) and watch precision,
recall and F1 recompute from a seeded 200-session benchmark, including 28 hard negatives. The
section explains exactly what the benchmark is, what it shows, and what it cannot tell you.
The scores are synthetic; there is no trained model behind them.

### 4. Check what is real

**Build notes** separates what exists in this repo from what is blueprint only (backend
orchestrator, carrier APIs, policy retrieval, an actual LLM). It also shows the hard-boundary
pseudo-code: no policy pass, no human approval, no action.

### 5. Take the short version with you

Open **Brief**. Use **Copy summary**, **Copy all** (or the icon button on any bullet), and
**Copy pitch** to paste into your resume, GitHub profile, or interview notes. **Download case
study (.md)** saves the whole brief — summary, bullets, pitch, pipeline, usage notes and scope.
Keep the honest-framing note attached.

**Navigation tips:** the header highlights the section you are in; anchors keep the heading
below the sticky bar; on mobile the menu button opens all sections; the page supports keyboard
navigation, visible focus states, and reduced motion.

---

## Deploy it

The output is fully static, so anything that serves a file works. Choose one option; all are
free for a personal project at the time of writing.

### Option A — Netlify Drop (fastest, no account needed to start)

1. Run `npm run build` in this folder.
2. Open <https://app.netlify.com/drop> and drag the **`dist`** folder onto the page.
3. You get a live URL in seconds. Create a free account to claim the site and keep it; change
   the site name (e.g. `quietline`) under **Site configuration → Site details**.
4. Add your URL to the top of this README and to your resume.

For continuous deployment instead, connect the repo in Netlify — the included `netlify.toml`
already sets the build command (`npm run build`), publish directory (`dist`) and Node version.

### Option B — Vercel

1. Push the project to GitHub (see below).
2. In <https://vercel.com/new>, import the repository. Vercel auto-detects **Vite**; confirm
   build command `npm run build` and output directory `dist`.
3. Deploy. Every push to `main` redeploys.
4. CLI alternative, from the project folder: `npx vercel --prod` (it will sign you in).

### Option C — GitHub Pages (included workflow)

1. Create a GitHub repository and push this project (commands below). Use `main` as the branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/deploy-pages.yml`) runs on every push to `main`:
   `npm ci` → `npm run build` → upload `dist` → deploy to Pages.
4. Your site appears at `https://<your-username>.github.io/<repo-name>/`.

The single-file build uses only inline/inlined assets and hash anchors, so no base-path or SPA
redirect configuration is needed for project pages.

### Option D — Cloudflare Pages or any static host

- **Cloudflare Pages:** connect the repo, build command `npm run build`, output directory `dist`,
  env var `NODE_VERSION=22`.
- **Any other host / uploader:** run `npm run build` and upload `dist/index.html`. It is one
  self-contained file.

### Deploy the telephony backend (optional)

The backend is a single zero-dependency Node service. On **Render**: New → Web Service → connect this repo → Root Directory `server`, Build Command `npm install`, Start Command `npm start`, Health Check Path `/api/health`. Add the variables from `server/.env.example` (at minimum `OPERATOR_KEY`, `DASHBOARD_ORIGIN`, `PUBLIC_BASE_URL`). After the first deploy, set `PUBLIC_BASE_URL` to the service's public HTTPS origin and restart, then configure the two Twilio webhook URLs above. The included `server/Dockerfile` works on any container host (Fly.io, Railway, Cloud Run, a VPS). State is in memory, so run a single instance; it is plenty for a demo.

### Push the project to GitHub

`git` is not initialized in this folder yet. From the project root:

```bash
git init -b main
git add .
git commit -m "QuietLine: agentic AI call-bombing defense with a live console"
# create an empty repository named quietline on github.com first, then:
git remote add origin https://github.com/<your-username>/quietline.git
git push -u origin main
```

`.gitignore` already excludes `node_modules/`, `dist/`, logs and local env files.

### Optional: custom domain

All four hosts support a custom domain under their domain settings. After pointing DNS and
issuing a certificate, the site is ready — there is no server code to migrate.

---

## Customize it for your resume

| What to change | Where |
| --- | --- |
| Your deployed URL, role and stack wording in this README | top of `README.md` |
| Browser tab title and SEO description | `index.html` |
| Hero lines and section copy | `src/components/Hero.tsx`, `Problem.tsx`, `Pipeline.tsx` |
| Resume summary, bullets, pitch, honesty note, exported case study | `src/data/brief.ts` |
| Live console behaviour: attack ramp, gate threshold, TTL, tick rate | constants at the top of `src/lib/liveEngine.ts` |
| Benchmark numbers or distributions | `src/lib/benchmark.ts` |
| Colours, fonts, motion rules | `src/index.css`, `src/fonts.css` |

Keep the scope statements accurate when editing. If you have not connected a real feed, do not
claim one; the project is stronger when the "what is real vs blueprint" line is explicit.

### Short résumé entry you can paste

> **QuietLine — Agentic AI Call-Bombing Defense** · React, TypeScript, Node.js, Twilio Voice, Vite, Tailwind CSS  
> Live demo: `<url>` · Code: `github.com/<you>/quietline`
>
> - Designed a four-agent defense pipeline (Listener → Detective → Strategist → Dispatcher) that turns masked call telemetry and abuse reports into explainable, policy-gated containment plans.
> - Built a real-time React/TypeScript operations console with a 1× synthetic stream, 250 ms ticks, sliding-window risk re-scoring, automatic escalation to a human gate at risk ≥ 0.80, and live mitigation decay with exportable incident records.
> - Built a zero-dependency Node backend that moves the risk engine server-side, streams snapshots over SSE and validates Twilio Voice webhook signatures; operator approval arms a time-boxed TwiML press-1 challenge for unknown callers while allowlisted callers still ring.
> - Made the pipeline metadata-only: caller number, time, duration and status are the only inputs, no call audio is requested or stored, and caller IDs are masked in snapshots and records.
> - Added a deterministic replay of three campaign archetypes and a 200-session synthetic evaluation workbench exploring precision/recall trade-offs; documented limits rather than overclaiming field results.

The Brief section in the site generates the full version, including the 60-second pitch.

---

## Project structure

```text
src/
  App.tsx                  page composition
  components/
    Header.tsx  Hero.tsx  Problem.tsx  Pipeline.tsx
    LiveOps.tsx  LiveChart.tsx      real-time console + rolling SVG chart
    Drill.tsx  CallChart.tsx        deterministic replay + smoothed chart
    Evidence.tsx                    threshold explorer + ROC-AUC
    Build.tsx  Brief.tsx  Footer.tsx  ui.tsx
  hooks/
    useLiveDrill.ts         RAF-free 250 ms interval driving the engine, snapshots into React
    useDrill.ts             replay state machine
    useMeasureWidth.ts      ResizeObserver chart sizing
  lib/
    liveEngine.ts           seeded synthetic stream, sliding-window risk, gate + mitigation
    report.ts               Markdown live + replay incident records
    benchmark.ts            seeded 200-session benchmark, metrics, ROC-AUC
    browser.ts  traceStyles.ts
  data/
    scenarios.ts            three replay archetypes and their traces
    brief.ts                resume summary, bullets, pitch
  fonts.css  index.css      Latin-subset fonts, theme tokens, base + component styles
index.html                  metadata, favicon, mount point
netlify.toml                Netlify build config
.github/workflows/deploy-pages.yml  GitHub Pages CI
```

---

### Backend

```text
server/
  src/engine.mjs      server-side risk engine: sliding windows, gate, TTL screening, allowlist, history
  src/telephony.mjs   Twilio signature validation, TwiML builders, phone masking/normalisation
  src/server.mjs      HTTP + SSE routes, decisions, demo reset, Twilio webhook adapter
  src/index.mjs       entrypoint and .env loader
  test/               node:test integration suite (signed webhooks, SSE, approval, TTL)
  .env.example        every configuration knob, with comments
  Dockerfile
```

## Verification

- `npm run build` and `tsc --noEmit` pass.
- Backend: `cd server && npm test` — 4 integration tests against the real HTTP/SSE service: demo SSE stream, gate → approve → TTL closure, new demo run, signed Twilio webhooks, rejected signatures and wrong keys, server-side gate, TwiML press-1 challenge after approval, allowlisted bridging, press-1 verification, TTL expiry, and Twilio endpoints disabled in demo mode.
- Call-review assertions are part of the backend suite: newest-first ordering, masking, the 12-row cap, durations from status callbacks, and a *challenged* row for an unknown caller next to a *press-1 verified* dialed row.
- Browser QA: 23 checks against a production build connected to a local backend over SSE — synthetic regression, data-source switching, wrong-then-correct operator key, server-side gate rendering, approval with TTL countdown, TTL closure, incident-record download with provenance, new demo run, decline, switching sources, mobile (390 px), reduced motion and overflow. axe-core reported zero violations in the backend idle form, backend gate (desktop + mobile) and backend closed states. No runtime or console errors.
- Call-review browser QA on the final build: 17 checks — synthetic and backend SSE rows, mask format (`+1••••••NN`), the 12-row cap, newest-first order, arrival time / duration / handling, the exported record table (challenged and dialed outcomes, no full phone numbers), mobile auto-start and contained horizontal scrolling, with zero axe violations at the gate and closed states on desktop and mobile.
- The single-file `dist/index.html` is self-contained and also runs opened directly from disk, fully on the synthetic source.

---

## Limits and next steps

- **Twilio adapter included, nothing connected by default.** No number is registered in this build and nothing is placed, routed, screened or reported unless you add your own Twilio credentials and point the dashboard at a deployed backend. Exotel, Plivo or Knowlarity need their own adapter (signature verification and call-control instructions differ; the engine ingestion path is shared).
- **No LLM at runtime.** Agent steps are deterministic, typed logic. The architecture describes where a tool-calling LLM and policy retrieval would sit, with policy checks outside the model.
- **Metadata only; no audio.** Only caller number, time, duration and status are handled, in server memory, with a retention window. This is not a certified compliance product.
- **Synthetic evaluation only.** The benchmark is seeded data, not measured field performance. A real pilot needs lawfully collected, labelled data, a frozen holdout split, calibrated scores, and measurement of false-positive harm.
- **Not a hotline or emergency service.** If you or someone you know is being targeted by call-bombing, contact your carrier and local support services.
  call-bombing, contact your carrier and local support services.

**To make it genuinely production-grade:** calibrate a risk model on lawfully collected CDRs;
append-only audit store, auth/SSO on operator routes, rate limiting and alerts; a managed queue if
you need more than one instance; provider adapters beyond Twilio; and red-teaming for prompt
injection through report text, threshold drift and low-and-slow evasion. No audio recording is needed
for any of that.

---

Built as a portfolio project. Synthetic data only. No call-bombing service was visited,
scraped or contacted.
