import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routes } from "../app/routes";
import { idFromLogin, reach, validMatch, type GitCheck, type GitConfig, type GitOverview, type GitRepo, type GitSetup } from "../lib/git";
import { useUi } from "../store/ui";

const accounts = [
  { login: "me-personal", active: true, scopes: ["repo", "read:org"], token_source: "keyring" },
  { login: "office-dev", active: false, scopes: ["repo"], token_source: "keyring" },
];

const overview = (over: Partial<GitOverview> = {}): GitOverview => ({
  gh_installed: true,
  gh_path: "C:/gh.exe",
  accounts,
  connections: [
    { id: "personal", gh_user: "me-personal", name: "Me Personal", email: "me@example.com", signed_in: true },
    { id: "office", gh_user: "office-dev", name: "Me Office", email: "me@office.example", signed_in: true },
  ],
  rules: [{ match: "github.com/acme/*", connection: "office" }],
  ...over,
});

const setupState = (over: Partial<GitSetup> = {}): GitSetup => ({
  git_found: true,
  applied: false,
  registered: "",
  registered_program: "",
  registered_exists: false,
  helper: '!"C:/devdeck/devdeck.exe" git-credential',
  commands: ["git config --global credential.https://github.com.useHttpPath true", 'git config --global --add credential.https://github.com.helper ""'],
  current_helpers: [],
  general_helpers: ["manager"],
  use_http_path: "",
  can_undo: false,
  ...over,
});

type Call = { method: string; url: string; body?: unknown };
const calls: Call[] = [];
const sent = (method: string, suffix: string) => calls.filter((c) => c.method === method && c.url.endsWith(suffix));

type Server = {
  overview?: GitOverview;
  setup?: GitSetup;
  repos?: GitRepo[];
  check?: GitCheck | { error: string };
  saveError?: string;
  setupError?: string;
  match?: { matched: boolean; connection?: string } | "invalid";
};

function mockServer(opts: Server = {}) {
  let current = opts.overview ?? overview();
  let setup = opts.setup ?? setupState();
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      const path = url.replace("/api/v1", "");
      const json = (v: unknown, status = 200) => Promise.resolve(Response.json(v, { status }));

      if (path === "/health") return json({ status: "ok", version: "test" });
      if (path === "/workspaces") return json([]);
      if (path === "/runs") return json([]);
      if (path === "/git" && method === "GET") return json(current);
      if (path === "/git/config" && method === "PUT") {
        if (opts.saveError) return json({ message: opts.saveError }, 422);
        const cfg = body as GitConfig;
        current = { ...current, connections: cfg.connections.map((c) => ({ ...c, signed_in: true })), rules: cfg.rules };
        return json(current);
      }
      if (path.startsWith("/git/connections/") && path.endsWith("/check")) {
        if (opts.check && "error" in opts.check) return json({ message: opts.check.error }, 502);
        return json(opts.check ?? { login: "office-dev", scopes: ["repo"], orgs: ["acme"] });
      }
      if (path.startsWith("/git/match")) {
        if (opts.match === "invalid") return json({ message: "that isn't a repository address" }, 400);
        return json(opts.match ?? { matched: true, connection: "office" });
      }
      if (path === "/git/setup") return json(setup);
      if (path === "/git/setup/apply") {
        if (opts.setupError) return json({ message: opts.setupError }, 500);
        setup = setupState({ applied: true, can_undo: true });
        return json(setup);
      }
      if (path === "/git/setup/undo") {
        setup = setupState();
        return json(setup);
      }
      if (path === "/git/repos" && method === "GET") return json(opts.repos ?? []);
      if (path === "/git/repos/identity") return json({}, 200);
      return json({ message: "not found" }, 404);
    }),
  );
}

const profiles = () => screen.findByRole("table", { name: "Connection profiles" });
/** Opens a row's sheet from its pill, e.g. "office" or "rule github.com/acme/*". */
const openRow = (name: string) => fireEvent.click(screen.getByRole("button", { name: `Open ${name}` }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (role: "dialog" | "alertdialog", name: string) => fireEvent.click(within(screen.getByRole(role)).getByRole("button", { name }));
const saved = () => sent("PUT", "/git/config").map((c) => c.body as GitConfig);

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  useUi.setState({ sidebarOpen: false, closedGroups: [] });
  vi.unstubAllGlobals();
  calls.length = 0;
});

describe("the GitHub connection page", () => {
  it("shows who gh is signed in as, the connections and the rules", async () => {
    mockServer();
    renderAt("/connections/github");
    const signed = within(await screen.findByRole("region", { name: "GitHub CLI accounts" }));
    expect(signed.getByText("me-personal")).toBeTruthy();
    expect(signed.getByText("Current")).toBeTruthy();
    expect(signed.getByText("office-dev")).toBeTruthy();

    const table = within(await profiles());
    expect(table.getByText("office-dev")).toBeTruthy();
    expect(table.getByText("Me Office <me@office.example>")).toBeTruthy();
    const rules = within(screen.getByRole("table", { name: "Repository routing rules" }));
    expect(rules.getByText("github.com/acme/*")).toBeTruthy();
    expect(rules.getByText("office")).toBeTruthy();
  });

  it("asks to install gh when it isn't there", async () => {
    mockServer({ overview: overview({ gh_installed: false, accounts: [] }) });
    renderAt("/connections/github");
    expect(await screen.findByText("Install the GitHub CLI first")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Connection profiles" })).toBeNull();
  });

  it("says when gh is signed in nowhere, or can't be asked", async () => {
    mockServer({ overview: overview({ accounts: [], connections: [], rules: [], accounts_error: "gh auth: boom" }) });
    renderAt("/connections/github");
    expect((await screen.findByRole("alert")).textContent).toContain("gh auth: boom");
    cleanup();
    mockServer({ overview: overview({ accounts: [], connections: [], rules: [] }) });
    renderAt("/connections/github");
    expect(await screen.findByText(/isn’t signed in to any account/)).toBeTruthy();
    expect(screen.getByText("No profile yet. Add one for each account you use.")).toBeTruthy();
    expect(screen.getByText(/No rule yet/)).toBeTruthy();
  });

  it("adds a rule from a sheet, checking the pattern, and saves at once", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    fireEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    const save = () => screen.getByRole("button", { name: "Save rule" }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    type("Repository pattern", "github.com");
    expect(screen.queryByText(/Write github.com/)).toBeNull(); // not while typing
    fireEvent.blur(screen.getByLabelText("Repository pattern"));
    expect(screen.getByText(/Write github.com\/owner\/repo/)).toBeTruthy();
    type("Repository pattern", "github.com/me-personal/*");
    expect(screen.getByText("Every repository of me-personal")).toBeTruthy();
    type("Profile", "personal");
    press("dialog", "Save rule");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved()).toHaveLength(1);
    expect(saved()[0].rules).toEqual([
      { match: "github.com/acme/*", connection: "office" },
      { match: "github.com/me-personal/*", connection: "personal" },
    ]);
  });

  it("asks about an address again after the rules change", async () => {
    mockServer({ match: { matched: false } });
    renderAt("/connections/github");
    await profiles();
    type("Test a repository URL", "https://github.com/x/y");
    await screen.findByText(/No rule matches/);
    const asked = () => calls.filter((c) => c.url.includes("/git/match")).length;
    const before = asked();
    openRow("rule github.com/acme/*");
    press("dialog", "Remove");
    press("alertdialog", "Remove");
    await waitFor(() => expect(asked()).toBeGreaterThan(before));
  });

  it("edits a rule in place, and keeps the sheet open when the save is refused", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    openRow("rule github.com/acme/*");
    type("Repository pattern", "github.com/acme/api");
    press("dialog", "Save rule");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved()[0].rules).toEqual([{ match: "github.com/acme/api", connection: "office" }]);
    cleanup();
    mockServer({ saveError: "that pattern is taken" });
    renderAt("/connections/github");
    await profiles();
    openRow("rule github.com/acme/*");
    press("dialog", "Save rule");
    expect((await within(screen.getByRole("dialog")).findByRole("alert")).textContent).toContain("that pattern is taken");
  });

  it("adds a profile from a sheet, offering the account that has none, and saves at once", async () => {
    mockServer({ overview: overview({ connections: [{ id: "personal", gh_user: "me-personal", signed_in: true }], rules: [] }) });
    renderAt("/connections/github");
    await profiles();
    fireEvent.click(screen.getByRole("button", { name: "Add a connection" }));
    expect((screen.getByLabelText("Id") as HTMLInputElement).value).toBe("office-dev");
    expect((screen.getByLabelText("GitHub account") as HTMLSelectElement).value).toBe("office-dev");
    type("Commit email", "me@office.example");
    press("dialog", "Save profile");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved()).toHaveLength(1);
    expect(saved()[0].connections[1]).toEqual({ id: "office-dev", gh_user: "office-dev", email: "me@office.example" });
  });

  it("checks the fields before saving, and Cancel saves nothing", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    fireEvent.click(screen.getByRole("button", { name: "Add a connection" }));
    const save = () => screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement;
    expect(save().disabled).toBe(true); // no account is free, so nothing is filled in
    type("GitHub account", "office-dev");
    type("Id", "office");
    expect(screen.getByText("Another profile has this id.")).toBeTruthy();
    type("Id", "Office 2");
    expect(screen.getByText(/starting with a letter/)).toBeTruthy();
    type("Id", "office-2");
    type("Commit email", "nope");
    expect(save().disabled).toBe(true);
    type("Commit email", "");
    expect(save().disabled).toBe(false);
    press("dialog", "Cancel");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saved()).toHaveLength(0);
  });

  it("renames a profile and takes its rules with it", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    openRow("office");
    type("Id", "work");
    press("dialog", "Save profile");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved()[0].connections.map((c) => c.id)).toEqual(["personal", "work"]);
    expect(saved()[0].rules).toEqual([{ match: "github.com/acme/*", connection: "work" }]);
  });

  it("keeps the sheet open and says why when a save is refused", async () => {
    mockServer({ saveError: "that account is gone" });
    renderAt("/connections/github");
    await profiles();
    openRow("office");
    press("dialog", "Save profile");
    expect((await within(screen.getByRole("dialog")).findByRole("alert")).textContent).toContain("that account is gone");
  });

  it("removes a profile with its rules only after the popup is confirmed", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    openRow("office");
    press("dialog", "Remove");
    expect(screen.getByRole("alertdialog").textContent).toContain("github.com/acme/*");
    press("alertdialog", "Cancel");
    expect(saved()).toHaveLength(0);
    press("dialog", "Cancel");
    openRow("office");
    press("dialog", "Remove");
    press("alertdialog", "Remove");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(saved()).toHaveLength(1);
    expect(saved()[0].connections.map((c) => c.id)).toEqual(["personal"]);
    expect(saved()[0].rules).toEqual([]);
  });

  it("removes a rule only after the popup is confirmed", async () => {
    mockServer();
    renderAt("/connections/github");
    await profiles();
    openRow("rule github.com/acme/*");
    press("dialog", "Remove");
    press("alertdialog", "Cancel");
    expect(saved()).toHaveLength(0);
    press("dialog", "Cancel");
    openRow("rule github.com/acme/*");
    press("dialog", "Remove");
    press("alertdialog", "Remove");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(saved()).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull(); // the sheet goes with it
    expect(saved()[0].rules).toEqual([]);
    expect(screen.getByText(/No rule yet/)).toBeTruthy();
  });

  it("warns about a connection whose account gh isn't signed in to", async () => {
    mockServer({ overview: overview({ connections: [{ id: "ghost", gh_user: "not-signed-in", signed_in: false }], rules: [] }) });
    renderAt("/connections/github");
    expect(await screen.findByText(/gh isn’t signed in to not-signed-in/)).toBeTruthy();
    openRow("ghost");
    expect(within(screen.getByLabelText("GitHub account")).getByText("not-signed-in (not signed in)")).toBeTruthy();
  });

  it("checks a saved connection, and says so when GitHub refuses", async () => {
    mockServer({ check: { login: "office-dev", scopes: ["repo", "read:org"], orgs: ["acme", "other"] } });
    renderAt("/connections/github");
    await profiles();
    openRow("office");
    press("dialog", "Check access");
    await waitFor(() => expect(sent("POST", "/git/connections/office/check")).toHaveLength(1));
    const text = (await screen.findByText(/Signed in as/)).parentElement?.textContent ?? "";
    expect(text).toContain("office-dev");
    expect(text).toContain("repo, read:org");
    expect(text).toContain("acme, other");
  });

  it("shows a refused check", async () => {
    mockServer({ check: { error: "GitHub didn't accept the token of office-dev" } });
    renderAt("/connections/github");
    await profiles();
    openRow("office");
    press("dialog", "Check access");
    expect((await screen.findByRole("alert")).textContent).toContain("didn't accept the token");
  });

  it("says which connection an address would use", async () => {
    mockServer({ match: { matched: true, connection: "office" } });
    renderAt("/connections/github");
    await profiles();
    fireEvent.change(screen.getByLabelText("Test a repository URL"), { target: { value: "https://github.com/acme/api.git" } });
    await waitFor(() => expect(screen.getByText("Uses the profile office.")).toBeTruthy());
    expect(calls.some((c) => c.url.includes("/git/match?remote=https%3A%2F%2Fgithub.com%2Facme%2Fapi.git"))).toBe(true);
  });

  it("says when no rule matches an address, or it isn't an address", async () => {
    mockServer({ match: { matched: false } });
    renderAt("/connections/github");
    await profiles();
    fireEvent.change(screen.getByLabelText("Test a repository URL"), { target: { value: "https://github.com/x/y" } });
    await waitFor(() => expect(screen.getByText(/No rule matches: git asks as it did before/)).toBeTruthy());
    cleanup();
    mockServer({ match: "invalid" });
    renderAt("/connections/github");
    await profiles();
    fireEvent.change(screen.getByLabelText("Test a repository URL"), { target: { value: "nonsense" } });
    await waitFor(() => expect(screen.getByText("That isn’t a repository address.")).toBeTruthy());
  });

  it("previews the git change and applies it only after a confirmation, then undoes it", async () => {
    mockServer();
    renderAt("/connections/github");
    const section = within(await screen.findByRole("region", { name: "Git credential helper" }));
    expect(await section.findByText("Not configured")).toBeTruthy();
    expect(section.queryByText(/useHttpPath true/)).toBeNull(); // behind "Learn what changes"
    fireEvent.click(section.getByRole("button", { name: "Learn what changes" }));
    expect(section.getByText(/useHttpPath true/)).toBeTruthy();
    expect(section.getByText(/Your other helper \(manager\) stays/)).toBeTruthy();
    expect(section.queryByRole("button", { name: "Undo" })).toBeNull();

    fireEvent.click(section.getByRole("button", { name: "Set up helper" }));
    expect(sent("POST", "/git/setup/apply")).toHaveLength(0); // nothing yet: it asks first
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(sent("POST", "/git/setup/apply")).toHaveLength(0);

    fireEvent.click(section.getByRole("button", { name: "Set up helper" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Change the settings" }));
    await waitFor(() => expect(sent("POST", "/git/setup/apply")).toHaveLength(1));
    expect(sent("POST", "/git/setup/apply")[0].body).toEqual({ confirm: true });
    expect(await section.findByText("Set up")).toBeTruthy();
    expect(section.queryByRole("button", { name: "Set up helper" })).toBeNull();

    fireEvent.click(section.getByRole("button", { name: "Undo" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Put them back" }));
    await waitFor(() => expect(sent("POST", "/git/setup/undo")).toHaveLength(1));
    expect(await section.findByText("Not configured")).toBeTruthy();
  });

  it("keeps the popup open and says why when the change is refused", async () => {
    mockServer({ setupError: "git config is locked" });
    renderAt("/connections/github");
    const section = within(await screen.findByRole("region", { name: "Git credential helper" }));
    fireEvent.click(await section.findByRole("button", { name: "Set up helper" }));
    const popup = within(screen.getByRole("alertdialog"));
    expect(popup.getByText(/useHttpPath true/)).toBeTruthy();
    fireEvent.click(popup.getByRole("button", { name: "Change the settings" }));
    expect((await popup.findByRole("alert")).textContent).toContain("git config is locked");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("counts a helper whose program is another copy of devdeck as set up, and says which program", async () => {
    mockServer({ setup: setupState({ registered: "!\"C:/devdeck/bin/devdeck.exe\" git-credential", registered_program: "C:/devdeck/bin/devdeck.exe", registered_exists: true, can_undo: true }) });
    renderAt("/connections/github");
    const section = within(await screen.findByRole("region", { name: "Git credential helper" }));
    expect(await section.findByText("Set up")).toBeTruthy();
    expect(section.getByText("C:/devdeck/bin/devdeck.exe")).toBeTruthy();
    expect(section.queryByRole("button", { name: "Set up helper" })).toBeNull();
    expect(section.getByRole("button", { name: "Undo" })).toBeTruthy();
  });

  it("warns when the helper’s program is gone, and offers to set it up again", async () => {
    mockServer({ setup: setupState({ registered: "!\"C:/gone/devdeck.exe\" git-credential", registered_program: "C:/gone/devdeck.exe", registered_exists: false }) });
    renderAt("/connections/github");
    const section = within(await screen.findByRole("region", { name: "Git credential helper" }));
    expect(await section.findByText("Set up, program missing")).toBeTruthy();
    expect(section.getByText(/isn’t there any more/)).toBeTruthy();
    expect(section.getByRole("button", { name: "Set up helper" })).toBeTruthy();
  });

  it("says so when git isn't installed", async () => {
    mockServer({ setup: setupState({ git_found: false, commands: [] }) });
    renderAt("/connections/github");
    expect(await screen.findByText(/Git isn’t installed/)).toBeTruthy();
  });
});

describe("the GitHub page, in small parts", () => {
  it("shows how to add an account, with the command to copy", async () => {
    mockServer();
    const write = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText: write } });
    renderAt("/connections/github");
    const accounts = within(await screen.findByRole("region", { name: "GitHub CLI accounts" }));
    expect(accounts.getByText("gh authenticated")).toBeTruthy();
    expect(accounts.queryByText(/gh auth login --hostname/)).toBeNull();
    fireEvent.click(accounts.getByRole("button", { name: "Add account" }));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByText(/gh auth login --hostname github.com --git-protocol https --web/)).toBeTruthy();
    fireEvent.click(sheet.getByRole("button", { name: "Copy" }));
    expect(write).toHaveBeenCalledWith("gh auth login --hostname github.com --git-protocol https --web");
    expect(sheet.getByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("says in words what each rule covers, and the status of each profile", async () => {
    mockServer({ overview: overview({ rules: [{ match: "github.com/*", connection: "personal" }, { match: "github.com/acme/*", connection: "office" }, { match: "github.com/acme/api", connection: "office" }] }) });
    renderAt("/connections/github");
    await profiles();
    expect(screen.getByText("Every repository on github.com")).toBeTruthy();
    expect(screen.getByText("Every repository of acme")).toBeTruthy();
    expect(screen.getByText("One repository")).toBeTruthy();
    expect(screen.getAllByText("Available")).toHaveLength(2);
  });

  it("shows the whole page of a gh that is signed in nowhere without any profile row", async () => {
    mockServer({ overview: overview({ accounts: [], connections: [], rules: [] }) });
    renderAt("/connections/github");
    expect(await screen.findByText("gh not signed in")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("describes a rule’s reach", () => {
    expect(reach("github.com/*")).toBe("Every repository on github.com");
    expect(reach("github.com/acme/*")).toBe("Every repository of acme");
    expect(reach("github.com/acme/api")).toBe("One repository");
    expect(reach("nonsense")).toBe("");
  });

  it("knows which patterns the server takes", () => {
    for (const ok of ["github.com/*", "github.com/acme/*", "github.com/acme/api"]) expect(validMatch(ok)).toBe(true);
    for (const bad of ["github.com", "github.com/acme", "github.com/*/api", "*/acme", "github.com/acme/api/x", "a b/c"]) expect(validMatch(bad)).toBe(false);
  });
});

describe("Connections, the page above GitHub", () => {
  it("lists the kinds of connection, with GitHub and Docker Hub as the ones that are built", async () => {
    mockServer();
    renderAt("/connections");
    // The cards, not the GitHub and Docker Hub tabs of the Connections family.
    const github = (await screen.findAllByRole("link", { name: /GitHub/ })).find((a) => a.closest("main") && !a.closest('[data-ui="family-tabs"]'))!;
    expect(github.getAttribute("href")).toBe("/connections/github");
    expect(await within(github).findByText("2 connections · 2 accounts signed in with gh")).toBeTruthy();
    expect((await screen.findAllByRole("link", { name: /Docker Hub/ })).find((a) => a.closest("main") && !a.closest('[data-ui="family-tabs"]'))!.getAttribute("href")).toBe("/connections/docker");
    // the others say when they come, and are not links
    for (const [name, phase] of [["SonarQube", "Phase 8"], ["Postgres", "Phase 6"]]) {
      expect(screen.queryByRole("link", { name: new RegExp(name) })).toBeNull();
      expect(screen.getByText(name).closest("[aria-disabled]")?.textContent).toContain("Comes with " + phase);
    }
  });

  it("says when the GitHub CLI isn’t there", async () => {
    mockServer({ overview: overview({ gh_installed: false, accounts: [], connections: [], rules: [] }) });
    renderAt("/connections");
    expect(await screen.findByText("The GitHub CLI isn’t installed yet")).toBeTruthy();
  });

  it("puts GitHub in the breadcrumb, with a way back to Connections", async () => {
    mockServer();
    renderAt("/connections/github");
    const crumbs = within(await screen.findByRole("navigation", { name: "Breadcrumb" }));
    expect(crumbs.getByText("System")).toBeTruthy();
    expect(crumbs.getByRole("link", { name: "Connections" }).getAttribute("href")).toBe("/connections");
    expect(crumbs.getByText("GitHub")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "GitHub" })).toBeTruthy();
  });
});

describe("making a connection id from an account name", () => {
  it("gives lowercase letters, digits and dashes, starting with a letter", () => {
    expect(idFromLogin("Office-Dev")).toBe("office-dev");
    expect(idFromLogin("123abc")).toBe("a-123abc");
    expect(idFromLogin("a_b.c")).toBe("a-b-c");
    expect(idFromLogin("---")).toBe("account");
    expect(idFromLogin("x".repeat(60))).toHaveLength(40);
  });
});

const repo = (over: Partial<GitRepo>): GitRepo => ({
  workspace: "acme",
  workspace_name: "acme",
  repo: "api",
  path: "C:/code/api",
  remote: "https://github.com/acme/api.git",
  connection: "office",
  expected: { name: "Me Office", email: "me@office.example" },
  actual: { name: "Me Office", email: "me@office.example" },
  state: "ok",
  ...over,
});

describe("the Repositories page", () => {
  it("shows each repository's account and flags the ones that need attention", async () => {
    mockServer({
      repos: [
        repo({}),
        repo({ repo: "frontend", state: "wrong-identity", actual: { name: "", email: "me@personal.example" } }),
        repo({ repo: "tools", state: "no-rule", connection: undefined, remote: "https://github.com/stranger/tools.git" }),
        repo({ repo: "old", state: "missing", remote: "", connection: undefined }),
      ],
    });
    renderAt("/repos");
    const table = within(await screen.findByRole("table"));
    expect(table.getByText("Right account")).toBeTruthy();
    expect(table.getByText("Wrong identity")).toBeTruthy();
    expect(table.getByText("No rule")).toBeTruthy();
    expect(table.getByText("Not found")).toBeTruthy();
    expect(table.getByText("me@personal.example instead of me@office.example")).toBeTruthy();
    expect(screen.getByText("4 repositories, 2 need attention.")).toBeTruthy();
    expect(table.getByRole("link", { name: "Add a rule" }).getAttribute("href")).toBe("/connections/github");
    expect(table.getAllByText("office")).toHaveLength(2); // the account chips of api and frontend
  });

  it("writes the identity of one repository", async () => {
    mockServer({ repos: [repo({ repo: "frontend", state: "wrong-identity", actual: { name: "", email: "x@y.z" } })] });
    renderAt("/repos");
    fireEvent.click(await screen.findByRole("button", { name: "Set the identity of frontend" }));
    await waitFor(() => expect(sent("POST", "/git/repos/identity")).toHaveLength(1));
    expect(sent("POST", "/git/repos/identity")[0].body).toEqual({ workspace: "acme", repo: "frontend" });
  });

  it("says when all repositories are fine, and when there are none", async () => {
    mockServer({ repos: [repo({})] });
    renderAt("/repos");
    expect(await screen.findByText("1 repository, all fine.")).toBeTruthy();
    cleanup();
    mockServer({ repos: [] });
    renderAt("/repos");
    expect(await screen.findByRole("heading", { name: "No repos linked" })).toBeTruthy();
    expect(screen.getByText("$ devdeck schema workspace")).toBeTruthy();
  });
});
