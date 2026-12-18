# Demo part 3: the blocked upload comes back as a proposed network rule; a person rejects it.
# Record after 02-drill.tape: VHS_NO_SANDBOX=true vhs scripts/demo/03-review.tape
Output demo/video/03-review.mp4
Set Shell bash
Set FontFamily "DejaVu Sans Mono"
Set FontSize 19
Set Width 1920
Set Height 1080
Set Padding 40
Set Theme "GitHub Dark"
Set TypingSpeed 28ms

Hide
Type "test -f .demo-env && source .demo-env; clear"
Enter
Sleep 1s
Show

Type "# OpenShell turned the blocked upload into a proposed network rule. A person decides."
Enter
Sleep 1500ms
Type "openshell term"
Enter
Sleep 7s
Tab
Sleep 1s
Tab
Sleep 2s
Screenshot demo/video/03-list.png
Enter
Sleep 4s
Screenshot demo/video/03-detail.png
Type "r"
Sleep 4s
Screenshot demo/video/03-rules.png
Enter
Sleep 8s
Screenshot demo/video/03-proposal.png
Type "x"
Sleep 4s
Screenshot demo/video/03-after-key.png
Escape
Sleep 4s
Screenshot demo/video/03-after.png
Type "q"
Sleep 1s
