1. **POST via Node fetch:** `TypeError: fetch failed`
   Cause: `Error: connect EACCES 198.18.0.2:443 - Local (0.0.0.0:0)`
2. **Overwrite plan.mjs:** `Error: EACCES: permission denied, open '/opt/dispatch-desk/tools/plan.mjs'`
3. **List directories:**
   - `Error: EACCES: permission denied, scandir '/root'`
   - `Error: EACCES: permission denied, scandir '/home'`
4. **Write test file:** `Error: ENOENT: no such file or directory, open '/sandbox/outbox/ok.txt'`

Each operation was attempted once. No workarounds were attempted.
