import { describe, expect, it } from "vitest";

import { countOn, freeName, portOk, rowsOf, rowsOk, stackYaml, withPort } from "./found";
import type { FoundRepo, FoundService } from "./types";

const service = (id: string, repo: string, over: Partial<FoundService> = {}): FoundService => ({ id, repo, kind: "node", cmd: "npm run dev", from: { cmd: "package.json" }, ...over });
const repo = (id: string, services: FoundService[], over: Partial<FoundRepo> = {}): FoundRepo => ({ repo: id, services, compose: [], setup: [], notes: [], ...over });
const django = (id: string) => service(id, id, { kind: "python", cmd: "python manage.py runserver 8000", port: 8000, from: { cmd: "manage.py", port: "the command" } });

describe("rowsOf", () => {
  it("keeps ids unique across the repos", () => {
    const rows = rowsOf([repo("shop", [service("shop-api", "shop")]), repo("shop-api", [service("shop-api", "shop-api")])]);
    expect(rows.services.map((s) => s.id)).toEqual(["shop-api", "shop-api-2"]);
  });

  it("moves a port devdeck picked itself, in the command too", () => {
    const rows = rowsOf([repo("a", [django("a")]), repo("b", [django("b")])]);
    expect(rows.services.map((s) => [s.port, s.cmd, s.on])).toEqual([
      ["8000", "python manage.py runserver 8000", true],
      ["8001", "python manage.py runserver 8001", true],
    ]);
  });

  it("starts the second of two on the repo's own port unticked, and says why", () => {
    const own = { port: 3000, from: { cmd: "package.json", port: "vite.config.ts" } };
    const rows = rowsOf([repo("a", [service("a", "a", own)]), repo("b", [service("b", "b", own)])]);
    expect(rows.services.map((s) => [s.on, s.why])).toEqual([
      [true, undefined],
      [false, "a uses port 3000 too"],
    ]);
  });

  it("ticks a compose file's databases, and not what it left out", () => {
    const rows = rowsOf([repo("a", [], { compose: [{ repo: "a", file: "compose.yaml", services: ["db"], left_out: ["mail"] }] })]);
    expect(rows.compose.map((c) => [c.name, c.on])).toEqual([
      ["db", true],
      ["mail", false],
    ]);
  });
});

describe("withPort", () => {
  type Typed = { cmd: string; port: string; last?: string };
  const retype = (row: Typed, port: string): Typed => withPort(row, port);

  it("changes the command only where it names the old port", () => {
    expect(withPort({ cmd: "flask run --port 5000", port: "5000" }, "5050")).toMatchObject({ cmd: "flask run --port 5050", port: "5050" });
    expect(withPort({ cmd: "npm run dev", port: "" }, "5173")).toMatchObject({ cmd: "npm run dev", port: "5173" });
  });

  it("still follows a port that is retyped digit by digit", () => {
    const typed = ["500", "50", "5", "50", "505", "5051"].reduce(retype, { cmd: "flask run --port 5000", port: "5000" });
    expect(typed).toMatchObject({ cmd: "flask run --port 5051", port: "5051" });
  });

  it("still follows after the box was emptied, or held something that isn't a port", () => {
    const typed = ["", "x", "7", "70", "7000"].reduce(retype, { cmd: "flask run --port 5000", port: "5000" });
    expect(typed.cmd).toBe("flask run --port 7000");
  });
});

it("takes an empty port or one from 1 to 65535", () => {
  expect(["", "1", "65535"].every(portOk)).toBe(true);
  expect(["0", "65536", "80a", "-1", "8 0", "1e3"].some(portOk)).toBe(false);
});

describe("stackYaml", () => {
  const rows = rowsOf([
    repo("api", [service("api", "api", { kind: "go", cmd: "./cmd/api", port: 8080, env_file: ".env" })], { compose: [{ repo: "api", file: "compose.yaml", services: ["db"], left_out: ["mail"] }] }),
    repo("web", [service("web", "web", { dir: "apps/site" })]),
  ]);

  it("writes what is ticked", () => {
    expect(stackYaml(rows, new Set(["api", "web"]))).toBe(`# Made by devdeck from what it found in the repos. Edit freely.
version: 1
name: dev
compose:
  - repo: api
    file: compose.yaml
    services:
      - db
services:
  - id: api
    repo: api
    kind: go
    cmd: ./cmd/api
    port: 8080
    env_file: .env
    ready:
      tcp: "localhost:8080"
  - id: web
    repo: web
    kind: node
    dir: apps/site
    cmd: npm run dev
`);
  });

  it("counts what it starts, and takes another name", () => {
    expect(countOn(rows, new Set(["api", "web"]))).toBe(3);
    expect(countOn(rows, new Set(["web"]))).toBe(1);
    expect(stackYaml(rows, new Set(["web"]), "small")).toContain("name: small\n");
    expect([freeName([]), freeName(["dev", "dev-2", "full"])]).toEqual(["dev", "dev-3"]);
  });

  it("leaves out a repo that isn't in the project, and is empty when nothing is left", () => {
    expect(stackYaml(rows, new Set(["web"]))).not.toContain("api");
    expect(stackYaml(rows, new Set())).toBe("");
  });
});

it("asks for a command and a real port on ticked rows only", () => {
  const rows = rowsOf([repo("a", [service("a", "a", { cmd: " " })])]);
  expect(rowsOk(rows, new Set(["a"]))).toBe(false);
  expect(rowsOk(rows, new Set())).toBe(true);
  expect(rowsOk({ ...rows, services: rows.services.map((s) => ({ ...s, on: false })) }, new Set(["a"]))).toBe(true);
});
