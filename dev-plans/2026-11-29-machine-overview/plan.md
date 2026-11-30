# Overview shows this computer

> 2026-11-29 · status: built.

## Why

Overview was the dashboard of running stacks, so it was almost blank whenever nothing ran, and it was about projects. The owner wants it to show what the computer is doing: CPU, memory, disk space, and what Docker takes.

This replaces the "dashboard moves to Overview" decision of the portfolio-look plan (§8a), and the merge-stacks plan's "Overview still shows everything that runs".

## What

- **CPU** and **memory**: the share now, and a graph of the last 3 minutes.
- **Disk space**: a ring per drive, with used and free.
- **Docker**: the memory of the WSL virtual machine Docker Desktop runs in, a bar per running container (memory and CPU), and the disk taken by images, containers, volumes and build cache. It says when Docker isn't running or isn't installed.
- **Stacks**: one line, only while some run, with how many, their problems, **Stop all** (asks first) and **Open projects**. Restarting a service is done in its project.
- The **Resources** page under Coming soon goes: Overview does its job for the whole computer.
- Graphs use shadcn's chart component (Recharts), in theme colours. Their code loads only when Overview opens.

## How

- `GET /api/v1/system/usage` (gopsutil: CPU over half a second, memory, disks) and `GET /api/v1/system/docker` (`docker stats`, `docker system df`, and on Windows `tasklist` for the virtual machine). Both only read and take no input. The Claude connector can't call them.
- The page asks every 3 s, and every 15 s for Docker, only while it is open and in front.
- The graphs' history is what this window has seen. Nothing is stored.

## Not included

- Buttons to open Teams, VS Code or Claude Code: asked for, then dropped by the owner.
- Stored history (main plan 5.1.4), RAM by service or by program, clean-up actions (5.2.2) and idle detection (5.3).
- Go caches and `node_modules` sizes (5.2.1 beyond Docker's).
- Memory of a project's own services: if wanted, it becomes a project tab.
