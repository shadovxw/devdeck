# From a tag to a running container: the whole flow

The full path of a release in devdeck, button by button, with what each click does underneath. It joins [`docker-builds.md`](docker-builds.md) (build and push) and [`remote-versions.md`](remote-versions.md) (change tags on a host); read those for the one-time setup.

Names below (`acme/auth-service`, `demo-host`) are examples.

## The path in one picture

```
Project → Images            Remote hosts → stack → Versions
────────────────            ───────────────────────────────
1. type a tag per image     4. type the same tag per service
2. Build & push             5. Deploy
3. wait for "Pushed"        6. confirm → the host pulls and recreates
```

Steps 1 to 3 run on **this PC**: docker builds, then pushes to Docker Hub. Steps 4 to 6 run on the **host**: its agent edits `versions.env`, pulls and recreates. Docker Hub is all that sits between them: the host pulls whatever tag you pushed.

## Part 1: build and push (Project → Images)

1. Open the project, then **Images**. Each row is one image from `workspace.yaml`: the commit checked out on this PC, the latest tag on Docker Hub, and a **Tag to push** box.
2. Type a tag in each box you want to build (`1.0.5`). The page checks the tag's shape and whether Docker Hub already has it (then the button reads **Push over it**).
3. **One image:** its **Build & push** button, then **Build and push** in the confirmation under the row.
   **Several:** tick the rows, **Build & push selected**, then **Build and push** in the bar above the Builds strip. Ticked images with an empty or invalid tag, or a tag Docker Hub already has, are left out, and the bar says which.
4. The **Builds** strip along the bottom shows each job: Queued, Build, Push, then **Pushed** or **Failed**, with the time it took. A row shows docker's output as it streams.
5. When a build ends **Pushed**, its row offers **Deploy 1.0.5 to a host**. That link opens Remote hosts with `?deploy=acme/auth-service:1.0.5` (one repository and one tag).

Underneath, each job is a `POST /api/v1/images/<workspace>/<repo>/<image>/build` whose answer streams docker's output as lines of JSON and ends with `{"done":true,"ok":…}`. The server runs `docker buildx build --push` with a private, temporary docker configuration, so your own `docker login` is never touched, and the build runs to its end even if the page is closed.

### Order and limits

- **Builds run one after another.** The page keeps a queue and starts the next job only when none is running, so ten ticked images take the sum of their times.
- **One build per Docker Hub repository at a time**, on the server. A second build of the same `acme/auth-service` (even under another tag) is refused once it starts, with "this image is already being built". Images with different repositories do not block each other on the server.
- A build is bounded at 30 minutes.

## Part 2: change the tags on the host (Remote hosts → stack → Versions)

1. Open **Remote hosts**, **Connect** the host (this opens the SSM tunnel), open the stack, then **Versions**.
2. The table shows, per service: the tag **in the file** (`versions.env`), the tag that **runs**, a **differs** mark when they disagree, its state, and a **New tag** box.
3. Type the new tag in the box of each service you built. Coming from **Deploy 1.0.5 to a host**, the services that use that repository are filled in for you, once.
4. Choose what happens:

| Button | What the host does | When to use it |
|---|---|---|
| **Deploy** / **Deploy N changes** (below the table) | Saves `versions.env` (the old one stays as `versions.env.prev`), pulls the images of those services, recreates only those containers (`up -d --no-deps`), then waits up to two minutes for each to run and be healthy. If the pull fails, the file is put back. | The normal case: it saves **and** redeploys, for every service with a tag typed, in one go. |
| **Save only** (below the table) | Changes `versions.env` and nothing else. | You will deploy later with your own up script. |
| **Redeploy** (end of a row) | Pulls the tag already in the file again and recreates that one container. | A tag that was pushed again under the same name. |

5. Every button first opens a confirmation **below the table** listing `service: old → new`. Nothing is sent until you press the button inside it. So **Save only** and **Redeploy** are each two clicks: the button, then the same action in the confirmation.
6. The result block shows each service's state and, for one that didn't come up, its last 50 log lines (secrets masked). The **Changes** table keeps the history, with **Roll back**.
7. While one change runs, every button and box on the page is disabled: one change at a time per stack.

Underneath: `PUT /v1/stacks/<stack>/versions` on the agent with `{"changes":[{"service","tag"}],"apply":true|false}`, 1 to 50 services per request. **Deploy with five tags typed is one request, one pull and one recreate for all five.** **Save only** followed by **Redeploy** per row is the same end state in more requests: one save, then a separate pull and recreate for each service.

## Part 3: from the build to the host, by hand

**Deploy N to a host** carries one `repository:tag`. After building several images, the other tags have to be carried across by hand: read them off the Builds strip or the rows, open Remote hosts, and type each into its service's box.

## Checking it yourself

1. **Images:** type a throwaway tag in two rows, tick them, press **Build & push selected**. The confirmation lists `acme/auth-service:<tag>` for each. **Cancel** leaves everything untouched.
2. **Remote hosts:** a host that isn't connected shows **Not connected** and **Connect**; its stacks and Versions appear after the tunnel opens.
3. To see the whole path for real, build one image with a tag you can delete, press its **Deploy … to a host**, **Connect**, open **Versions**, and **Deploy** that one service. That pushes a tag to Docker Hub and recreates one container on the host.
