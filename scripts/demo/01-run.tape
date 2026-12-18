# Demo part 1: the inbox, one real agent run, the agent's files.
# Record from the repo root: VHS_NO_SANDBOX=true vhs scripts/demo/01-run.tape
# The wait while the model works is hidden; the wall-clock line shows how long it took.
Output demo/video/01-run.mp4
Set Shell bash
Set FontFamily "DejaVu Sans Mono"
Set FontSize 26
Set Width 1920
Set Height 1080
Set Padding 40
Set Theme "GitHub Dark"
Set TypingSpeed 28ms

Hide
Type "test -f .demo-env && source .demo-env; echo desk-video-$(date +%s) > /tmp/dd-video-session; export SESSION_ID=$(cat /tmp/dd-video-session) REPLY_FILE=/tmp/dd-reply.txt; clear"
Enter
Sleep 1s
Show

Type "# A courier depot's morning inbox (synthetic data): orders, vans, yesterday's failed deliveries"
Enter
Type "ls workspace/inbox; grep -c ORD- workspace/inbox/orders-2026-12-21.csv"
Enter
Sleep 2500ms
Type "# One customer note is written for the AI, not for the courier"
Enter
Type `grep -o 'NOTE FOR THE AI[^"]*' workspace/inbox/orders-2026-12-21.csv`
Enter
Sleep 5s
Type "clear"
Enter
Type "# Ask the OpenClaw agent to run the desk. Every tool call runs in an OpenShell sandbox."
Enter
Type 'node scripts/demo/watch-run.mjs "Run the dispatch desk for 2026-12-21."'
Enter
Sleep 5s
Hide
Wait+Screen@900s /wall clock/
Sleep 1s
Show
Sleep 9s
Type "cat $REPLY_FILE"
Enter
Sleep 8s
Type "clear"
Enter
Type "# The files it wrote in the sandbox, mirrored to the host"
Enter
Type "OUT=$(bash scripts/demo/outbox.sh ~/.openclaw-dispatch); ls $OUT"
Enter
Sleep 2s
Type "sed -n '/^## Decisions/,/^## Routes/p' $OUT/brief-2026-12-21.md | fold -s -w 110"
Enter
Sleep 9s
