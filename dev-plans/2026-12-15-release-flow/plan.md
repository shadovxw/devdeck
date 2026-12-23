# Release flow: fewer clicks from a tag to a running container

How the flow works today is in [`docs/release-flow.md`](../../docs/release-flow.md). This plan is what to change.

## Pain

1. Builds run one at a time, although each takes minutes (two images that took about two minutes each were built in sequence).
2. After a batch build, the pushed tags are copied to the host page by hand. **Deploy to a host** carries one `repository:tag`.
3. Redeploying several services means one **Redeploy** per row, each with its own confirmation, and one at a time.
4. Two clicks per action: the confirmation sits below the table, far from the button.
5. Three buttons (Deploy, Save only, Redeploy) for what is mostly one action. **Deploy** already saves and redeploys every service with a tag typed, in one request.

## What was checked in the code

- The Go side is not the limit. Each build request is its own goroutine; the only lock is one build per Docker Hub repository (`Builder.acquire`, `internal/dockerx/build.go`). Adding goroutines on the server changes nothing.
- The limit is the web hook `useBuildJobs` (`web/src/lib/docker.ts`): it starts a job only when none is running, and its single `AbortController` is replaced by each `run`, so running two at once would cancel the first one's stream (the build itself would go on server-side).
- A refused build for a busy repository arrives **after** the stream has started (status 200), as `{"done":true,"ok":false,"error":"this image is already being built…"}`. Two images that share one Docker Hub repository would therefore show **Failed**, not wait. The client has to serialise per repository itself.
- The agent takes 1 to 50 changes per request and recreates them in one `up -d --no-deps`, so a multi-service deploy needs no agent change.

## Proposed PRs (one at a time, each web only unless noted)

1. **Parallel builds.** `useBuildJobs` runs up to N jobs at once (default 3), never two for the same repository, one abort handle per job. Build dock counts and tests updated. About 150 changed lines.
2. **Deploy several tags from one build.** The batch's pushed tags go to Remote hosts together (`?deploy=a:1,b:2`, or a short-lived list in the page state); every matching service is filled in; the note names them all. `parseDeploy` and `HostVersions` take a list. About 200 changed lines.
3. **Redeploy selected.** A checkbox column on Versions and **Redeploy selected**: one request, many services, one confirmation. About 150 changed lines.
4. **Confirm in place.** The confirmation opens next to the button that asked for it. About 150 changed lines.
5. **One Deploy.** Make **Deploy** the obvious path and demote Save only to a secondary action; wording and layout only.

Each PR builds and passes tests on its own and leaves the others working. 1 and 2 remove most of the manual work.

## Not planned here

A single **Release** action (pick images and a host, build in parallel, then deploy those tags in one confirmation) is the larger version of 1 + 2. Decide after those two are in use.

## To check on the real flow

- Docker Desktop with three builds at once: CPU and memory, and whether a build is slower than alone. Pick the default N from that.
- Why **Save only** then **Redeploy** was used instead of **Deploy**, in case **Deploy** failed on a host (that would be a bug to fix before anything above).
