# Frontend Mission integration — 2026-11-02

This change only modifies FE-Web. Backend/Robot remain separate deliveries. CHECK_IF still runs on Backend; the UI does not implement a Robot-owned Workflow graph.

| Frontend task | Result |
| --- | --- |
| FE-01 | Normalize legacy catalog field names, cap navigation speed at 0.2 m/s, honor Backend executable flags, validate supported editor inputs. PATROL_ZONE uses zoneKey/maxSpeed/sensors and per-leg timeout; legacy pathPattern/coverageRequired are omitted. |
| FE-02 | Confidence is sent only for PERSON_DETECTION/FACE_DETECTION, including valid zero confidence. |
| FE-03 | PERSON_DETECTION evidence editor supports BEST_SHOT, 1–10 seconds, 1–3 images, and preserves evidence when editing. Explicit mode changes remove incompatible fields. |
| FE-04 | New Flow 1 v2 uses a real selected map Endpoint, valid variableContract, actual recognition_status output and localized forward branch names. Existing user workflows are not rewritten. |
| FE-05 | Poll actual MissionEvent id/eventType/description, deduplicate by ID, bound retained identities, propagate errors and abort on House changes. UI labels describe polling rather than SSE. |
| FE-06 | Current Endpoint errors reference DB configuration rather than Sync Now; step retry is zero and mappings are empty. Mission control keeps Backend-returned states. |
| FE-08 | Camera restores the dedicated teleop workspace: live relay and D-pad/PTZ/speed controls on the left, AI conversation on the right. The single-step capture Mission picker has been removed from this page. Remote controls report that commands were not sent while their BE/Robot APIs remain unavailable. Chat holds session-only unsent drafts, without fabricated AI results or evidence. Display zoom/fullscreen work locally. Linear/angular sliders are capped at 0.2 m/s and 0.5 rad/s; their settings are not applied to the Robot. Dashboard remains a quick camera view; Mission execution and media access remain in Mission coordination. |

PATROL_ZONE and ordered Zone endpoints were reconciled with the newer Backend contract observed during implementation (`0d629bc` plus the ongoing Zone–Endpoint API changes). PATROL_ZONE remains hidden when Backend reports it non-executable. Ordering uses GET/PUT `/api/maps/{mapId}/zones/{zoneId}/endpoints`; failed reads do not enable a blind replacement. The compatible Backend/Robot rollout and real physical acceptance are separate prerequisites.

## Verification

- `cd web && npm run lint`
- `cd web && npm test`
- `cd web && npm run build`
- Optional browser smoke: install `playwright@1.56.1` locally with `npm install --no-save --package-lock=false --ignore-scripts playwright@1.56.1`, then run the two commands below in separate terminals.

```sh
VITE_API_URL=http://127.0.0.1:59999 DISABLE_HMR=true npm run dev -- --port 4173 --host 127.0.0.1 --strictPort
npm run test:browser
```

Browser smoke uses a fresh headless Chrome profile and intercepts every API/websocket/evidence request. `TEST_CHROME` can supply another Chromium executable and `TEST_WEB_ORIGIN` another localhost port. The fixture exercises evidence preservation, FACE_RECOGNITION, capability-gated PATROL_ZONE/Endpoint ordering, the Camera teleop/chat layout, speed bounds, unsent chat drafts, keyboard focus, and responsive layouts. It verifies that Camera controls do not mutate telemetry or dispatch commands. It never contacts a live Backend or Robot.

No deployed API, broker, Storage, camera, motor, database migration or physical robot was exercised. The existing large Vite bundle warning remains. Mobile implementation and native bundle verification are in the companion FE-Mobile PR.

## Dashboard Workflow measurements — 2026-11-03

Dashboard sensors now read authenticated Mission lists scoped by House/Robot, then Mission execution details.
The latest valid COMPLETED `SENSE_AND_DETECT/READ_ENVIRONMENT` step wins by its UTC `completedAt`,
including a successful step inside a Mission that later failed. No command, safety evaluation or alert is initiated.
Temperature/humidity retain °C/%; MQ-2 and MQ-135 are ADC raw. Missing values stay unavailable, including on initial load.
The timestamp is Backend result completion, not an Arduino sample timestamp; readings are window maxima.
Age over 60 seconds is marked stale independently of Robot online status. Sensor badges do not claim safety.

Each Dashboard session searches at most 100 Missions / 5 pages within 20 seconds, with two execution reads
at a time. Terminal execution details are cached for that session. Visible-page polling runs every 30 seconds;
existing sensor-step completion/reconnect events and the refresh button also refresh reads. No new socket or event is added.
An incomplete/failed search never publishes a candidate as newest. A previous verified result retains its timestamp
with an explicit refresh error; 401/403 clear readings. Automatic reads stop on 401/403, incomplete history, or
three consecutive failures until retry/reopen. Changing House/Robot immediately clears visible data and aborts old reads.
Histories beyond the search limit require a later Backend latest-measurement query if they must be supported.

Focused verification: `cd web && node --import tsx --test test/dashboardSensors.test.tsx` and the existing
lint/typecheck/build/test commands. With the localhost fixture server, run `node test/dashboardSensorsBrowser.mjs`.
The browser fixture intercepts every API/WebSocket, checks fresh/stale/error/permission states, pagination,
existing result events and House/Robot switching, and rejects measurement-side command/alert writes.
Local verification used an environment-free copy for Vite so private `.env` files were not read.
