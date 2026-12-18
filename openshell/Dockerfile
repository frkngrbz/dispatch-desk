# Sandbox image for the dispatch desk: Node for the planning tools, nothing else.
FROM node:24-bookworm-slim
COPY tools/ /opt/dispatch-desk/tools/
# A sample day so the policy demo works without OpenClaw; OpenClaw replaces /agent at run time.
COPY data/inbox/ /agent/inbox/
# Owned by the sandbox user on purpose: anything blocked below is blocked by the
# OpenShell policy (Landlock), not by ordinary file permissions.
RUN mkdir -p /sandbox/outbox /sandbox/.openclaw && chown -R node:node /sandbox /agent /opt/dispatch-desk
WORKDIR /sandbox
