# Workroom private project preview
The deployed sample remains independent of the private project panel. The panel
is enabled only when the UI build sets `VITE_WORKROOM_PROJECTS_ENABLED=true`.
The server separately requires `WORKROOM_PROJECTS_ENABLED=true` and a verified
owner JWT for `GET /api/workroom/projects`. The build flag is not an access
control. Demo mode makes no project request. GitHub issue numbers are references,
not locally maintained defects.

Before enabling live reads, verify the migration on disposable PostgreSQL and
check signed-out, demo, owner and second-account responses over HTTP. A disabled
endpoint leaves the sample usable. Roll back by disabling the backend flag
first; no data deletion is required.

OMB dependency: reuse the existing Discord conversation enrollment broker after
its production admission and credential isolation are proven. That rollout's
isolated tests are not deployment evidence. Workroom must verify its private
board binding and must not fall back to an operator identity. GitHub push events
and maintenance execution are not enabled by either project-read flag.

Owner project cards can link to their source message when the API supplies a
canonical Discord message URL. Other URLs are not rendered as links. The
browser opens Discord only when the user clicks, without a referrer. Missing
links remain compatible with the earlier project-read payload. GitHub issue
numbers remain references until a canonical repository slug is verified:
the numeric GitHub web issue path tested against a public repository did
not resolve. No production project data or rollout flags were changed.

## Public sample browser smoke

Build the candidate into a scratch output directory using
`VITE_WORKROOM_PROJECTS_ENABLED=false` and a loopback `VITE_API_URL`
matching the loopback preview origin. Run:

```sh
WORKROOM_SMOKE_ORIGIN=http://127.0.0.1:41793 \
WORKROOM_SMOKE_RELEASE="$(git rev-parse HEAD)" \
WORKROOM_SMOKE_ENTRY_SHA256="<sha256 of the built JavaScript entry>" \
WORKROOM_SMOKE_CHROMIUM=/usr/bin/chromium \
node scripts/check-workroom-public-sample.mjs
```

The browser blocks external network requests, uses a synthetic demo profile,
and refuses a sample run that requests private projects. It verifies a digest
of the JavaScript entry actually served against the expected build entry;
this is not an attestation of all release assets. Normal renders
return a pass. Only the known public placeholder title emits the sanitized
synthetic report shape; unknown titles do not emit a defect report. The
script never publishes to GitHub, wakes a worker, modifies a board, or
overrides deployment approval. For a controlled defect, build a detached
fixture commit changing only the sample title to
`Sample project unavailable`; do not merge or deploy that commit.

## Private release switch

The UI deployment reads the Actions repository variable
`VITE_WORKROOM_PROJECTS_ENABLED` at build time. Unset or anything other
than the literal string `true` leaves project controls off. Changing the
variable requires a new build. It does not issue grants or turn on Service
features. Confirm the owner project endpoint is ready before opting in.

Project linking in **Settings → Connected Apps** additionally requires
`WORKROOM_GRANT_ADMIN_ENABLED=true`, a pinned `WORKROOM_AGENT_ISSUER`,
and an owner-scoped candidate lookup on the Service. Without a verified
provider there are no conversations to approve. Existing project grants
are separate from Neon team membership. Unlink project access explicitly
before retiring a conversation; unsetting the build flag only hides UI.
