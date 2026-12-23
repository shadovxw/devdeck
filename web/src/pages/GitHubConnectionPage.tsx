import { KeyRound } from "lucide-react";
import { useState } from "react";

import { navByPath } from "../app/nav";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormSheet } from "@/components/ui/form-sheet";
import { PageHeader } from "@/components/ui/page-header";
import { pill, pillDanger, pillInput, pillPrimary, pillSelect, squareAdd } from "../design/pills";
import { stagger } from "../lib/motion";
import { useChangeSetup, useGit, useGitSetup, useMatch, useSaveGitConfig, type GitOverview, type GitSetup } from "../lib/git";
import { useDebounced } from "../lib/use-debounced";
import { Section, Status } from "./github/parts";
import { configOf, Profiles } from "./github/Profiles";

// Inside a table the fields look like text until pointed at.
const cell =
  "h-9 w-full min-w-0 rounded-ctl bg-transparent px-2 text-base text-ink outline-none placeholder:text-ink-3 hover:bg-fill focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-accent";
// Every action is a pill (a shadcn badge) on the sidebar's background; see design/pills.ts.
const button = pill;
const primary = pillPrimary;
const th = "px-3 py-2 text-start text-sm font-medium text-ink-3";

/** What a rule's pattern covers, in words. */
export function reach(match: string): string {
  const parts = match.split("/");
  if (parts.length === 2 && parts[1] === "*") return "Every repository on " + parts[0];
  if (parts.length === 3 && parts[2] === "*") return `Every repository of ${parts[1]}`;
  if (parts.length === 3) return "One repository";
  return "";
}

const signInCommand = "gh auth login --hostname github.com --git-protocol https --web";

/** How to sign in to another account: gh does it in the browser, once per account. */
function SignInCommand() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col items-start gap-2 text-base text-ink-2">
      <code className="w-full bg-fill px-3 py-2 font-mono text-sm break-words text-ink">{signInCommand}</code>
      <Button
        variant="secondary"
        onClick={() => {
          void navigator.clipboard?.writeText(signInCommand);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function AddressTester() {
  const [text, setText] = useState("");
  const settled = useDebounced(text.trim(), 300);
  const match = useMatch(settled);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-ctl bg-fill px-3 py-2">
      <label htmlFor="try-address" className="text-base font-medium text-ink-2">
        Test a repository URL
      </label>
      <input
        id="try-address"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="https://github.com/owner/repo"
        spellCheck={false}
        autoComplete="off"
        className={`${pillInput} w-96 max-w-full font-mono`}
      />
      <span role="status" className="text-base text-ink-2">
        {settled === "" || match.isPending
          ? "No rule matched yet."
          : match.isError
            ? "That isn’t a repository address."
            : match.data?.matched
              ? `Uses the profile ${match.data.connection} (as saved).`
              : "No rule matches: git asks as it did before."}
      </span>
    </div>
  );
}

function SetupSection({ state }: { state: GitSetup }) {
  const apply = useChangeSetup("apply");
  const undo = useChangeSetup("undo");
  // Which change is being asked about is kept while the popup fades out.
  const [confirming, setConfirming] = useState<"apply" | "undo">("apply");
  const [asking, setAsking] = useState(false);
  const [learn, setLearn] = useState(false);
  const change = confirming === "apply" ? apply : undo;
  const ask = (which: "apply" | "undo") => {
    apply.reset();
    undo.reset();
    setConfirming(which);
    setAsking(true);
  };
  // Set up by a devdeck program that is still there (maybe another copy than this one): fine.
  // Set up by a program that is gone: git quietly falls back to the next helper.
  const working = state.applied || (state.registered !== "" && state.registered_exists);
  const broken = state.registered !== "" && !state.registered_exists && !state.applied;

  return (
    <Section
      title="Git credential helper"
      hint="Makes git (and VS Code, and devdeck) ask devdeck which account to use for github.com, instead of asking you. Repositories no rule matches go on as before."
      aside={state.git_found ? <Status ok={working}>{working ? "Set up" : broken ? "Set up, program missing" : "Not configured"}</Status> : undefined}
    >
      {!state.git_found ? (
        <p className="m-0 text-base text-ink-2">Git isn’t installed, so there is nothing to set up.</p>
      ) : (
        <>
          {working && state.registered_program !== "" && <p className="m-0 text-sm text-ink-3">Git runs <span className="font-mono">{state.registered_program}</span>.</p>}
          {broken && (
            <p className="m-0 text-base text-warning">
              The program git is set to run, <span className="font-mono">{state.registered_program}</span>, isn’t there any more, so git is asking as it did before. Set up the helper again from this devdeck.
            </p>
          )}
          {learn && (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-base text-ink-2">
                {state.applied ? "What was changed" : "What this would change"} in your global git settings, for github.com only:
              </p>
              <pre className="m-0 overflow-x-auto rounded-ctl bg-fill p-3 font-mono text-sm leading-5 text-ink-2">{state.commands.join("\n")}</pre>
              {state.general_helpers.length > 0 && <p className="m-0 text-sm text-ink-3">Your other helper ({state.general_helpers.join(", ")}) stays in the list after devdeck.</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!working && (
              <button type="button" onClick={() => ask("apply")} className={button}>
                Set up helper
              </button>
            )}
            {state.can_undo && (
              <button type="button" onClick={() => ask("undo")} className={button}>
                Undo
              </button>
            )}
            <button type="button" aria-expanded={learn} onClick={() => setLearn((v) => !v)} className={button}>
              Learn what changes
            </button>
          </div>
          <ConfirmDialog
            open={asking}
            onClose={() => setAsking(false)}
            onConfirm={() => change.mutate(undefined, { onSuccess: () => setAsking(false) })}
            title={confirming === "apply" ? "Set up the credential helper?" : "Undo the credential helper?"}
            description={
              confirming === "apply" ? (
                <>
                  <p className="m-0">Change your global git settings like this? What is there now is saved, and Undo puts it back.</p>
                  <pre className="m-0 min-w-0 bg-fill p-3 text-start font-mono text-sm leading-5 whitespace-pre-wrap break-all text-ink-2">{state.commands.join("\n")}</pre>
                </>
              ) : (
                <p className="m-0">Put your global git settings back as they were?</p>
              )
            }
            confirmLabel={confirming === "apply" ? "Change the settings" : "Put them back"}
            busy={change.isPending}
            error={change.error?.message}
          />
        </>
      )}
    </Section>
  );
}

/** The profiles, saved one change at a time, and the routing rules, still a draft saved together. */
function Editor({ overview }: { overview: GitOverview }) {
  const server = configOf(overview);
  const serverKey = JSON.stringify(server.rules);
  const [draft, setDraft] = useState(server.rules);
  const [seen, setSeen] = useState(serverKey);
  // The server's copy changed (saved, or edited elsewhere): start from it.
  if (serverKey !== seen) {
    setSeen(serverKey);
    setDraft(server.rules);
  }
  const dirty = JSON.stringify(draft) !== serverKey;
  const save = useSaveGitConfig();

  // What the popup asks about, taken when Remove is pressed so it still reads right while it fades out.
  const [removal, setRemoval] = useState({ title: "", index: -1 });
  const [asking, setAsking] = useState(false);

  function askRemoveRule(i: number) {
    setRemoval({ title: `Remove rule ${draft[i].match || i + 1}?`, index: i });
    setAsking(true);
  }

  const setRule = (i: number, patch: Partial<(typeof draft)[number]>) => setDraft((d) => d.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <>
      <Profiles overview={overview} locked={dirty} />

      <Section
        title="Repository routing rules"
        hint="Which profile a repository uses, by its address. The most specific rule wins: github.com/owner/repo, then github.com/owner/*, then github.com/*."
        aside={
          <button type="button" onClick={() => setDraft((d) => [...d, { match: "", connection: server.connections[0]?.id ?? "" }])} className={squareAdd}>
            Add a rule
          </button>
        }
      >
        {draft.length === 0 ? (
          <p className="m-0 text-base text-ink-3">No rule yet. A repository no rule matches is flagged on the Repositories page.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-base">
              <thead>
                <tr>
                  <th className={th}>Repository pattern</th>
                  <th className={th}>Covers</th>
                  <th className={th}>Uses profile</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-1 py-1.5">
                      <input aria-label={`Pattern of rule ${i + 1}`} value={r.match} onChange={(e) => setRule(i, { match: e.target.value })} placeholder="github.com/owner/*" spellCheck={false} className={`${cell} w-80 max-w-full font-mono text-base`} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-sm text-ink-3">{reach(r.match)}</td>
                    <td className="px-1 py-1.5">
                      <select aria-label={`Connection of rule ${i + 1}`} value={r.connection} onChange={(e) => setRule(i, { connection: e.target.value })} className={`${pillSelect} w-44`}>
                        {r.connection === "" && <option value="">Pick a profile…</option>}
                        {server.connections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id}
                          </option>
                        ))}
                        {r.connection !== "" && !server.connections.some((c) => c.id === r.connection) && <option value={r.connection}>{r.connection} (missing)</option>}
                      </select>
                    </td>
                    <td className="px-1 py-1.5 text-end">
                      <button type="button" aria-label={`Remove rule ${i + 1}`} onClick={() => askRemoveRule(i)} className={pillDanger}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AddressTester />
      </Section>

      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setDraft((d) => d.filter((_, j) => j !== removal.index));
          setAsking(false);
        }}
        title={removal.title}
        description={<p className="m-0">Your saved settings don’t change until you press Save changes.</p>}
        confirmLabel="Remove"
        destructive
      />

      {(dirty || save.isSuccess || save.error) && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-ctl bg-fill px-4 py-3">
          {dirty && (
            <p className="m-0 text-base text-ink">
              <span className="font-medium">Unsaved changes</span> <span className="text-ink-3">You have made changes that are not saved.</span>
            </p>
          )}
          {!dirty && save.isSuccess && (
            <p role="status" className="m-0 text-base text-ink-2">
              Saved.
            </p>
          )}
          {save.error && (
            <p role="alert" className="m-0 text-base text-critical">
              {save.error.message}
            </p>
          )}
          <span className="ms-auto flex gap-2">
            <button type="button" disabled={!dirty} onClick={() => setDraft(server.rules)} className={button}>
              Discard
            </button>
            <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate({ ...server, rules: draft })} className={primary}>
              Save changes
            </button>
          </span>
        </div>
      )}
    </>
  );
}

/** The GitHub accounts devdeck uses: who gh is signed in as, which profile and rules pick the account for a repository, and the git credential helper. */
export function GitHubConnectionPage() {
  const item = navByPath("/connections/github");
  const git = useGit();
  const setup = useGitSetup();
  const [adding, setAdding] = useState(false);

  const header = (
    <PageHeader title={item.label} group={item.group} parent={item.parent} parentTo="/connections" description="Manage GitHub identities and repository routing. Sign-in is done by the GitHub CLI; devdeck stores no token." />
  );

  if (git.isPending) {
    return (
      <>
        {header}
        <div role="status" aria-label="Loading…" className="mt-4 flex flex-col gap-3">
          <div className="skeleton h-28 w-full" />
          <div className="skeleton h-28 w-full" />
        </div>
      </>
    );
  }
  if (git.isError) {
    return (
      <>
        {header}
        <p className="mt-4 text-ink-3">Could not load the git accounts.</p>
      </>
    );
  }
  const o = git.data;

  if (!o.gh_installed) {
    return (
      <>
        {header}
        <EmptyState
          icon={KeyRound}
          empty={{
            headline: "Install the GitHub CLI first",
            text: "devdeck uses it to sign in to your GitHub accounts. Install it (winget install GitHub.cli), then run gh auth login once for each account and come back.",
          }}
        />
      </>
    );
  }

  return (
    <>
      {header}
      <div className="enter mt-4 flex flex-col gap-4" style={stagger(1)}>
        <Section
          title="GitHub CLI accounts"
          hint="Accounts available from gh auth login. The active one is only gh’s own default: devdeck picks the account by rule."
          aside={
            <span className="flex items-center gap-3">
              <Status ok={o.accounts.length > 0}>{o.accounts.length > 0 ? "gh authenticated" : "gh not signed in"}</Status>
              <button type="button" onClick={() => setAdding(true)} className={squareAdd}>
                Add account
              </button>
            </span>
          }
        >
          {o.accounts_error && (
            <p role="alert" className="m-0 text-base text-critical">
              {o.accounts_error}
            </p>
          )}
          {o.accounts.length === 0 && !o.accounts_error && (
            <p className="m-0 text-base text-ink-2">
              gh isn’t signed in to any account. Run <span className="font-mono">gh auth login</span> in a terminal.
            </p>
          )}
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
            {o.accounts.map((a) => (
              <li key={a.login} className="flex flex-col gap-2 rounded-ctl bg-fill px-4 py-3">
                <span className="flex items-center gap-2">
                  <span className="font-mono text-base text-ink">{a.login}</span>
                  {a.active && <span className="text-sm text-ink-3">Current</span>}
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {a.scopes.map((s) => (
                    <span key={s} className="rounded-ctl bg-inset px-2 py-0.5 text-sm text-ink-3">
                      {s}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <FormSheet open={adding} onClose={() => setAdding(false)} title="Add a GitHub account" description="Run this in a terminal, sign in as the account you want to add, then reload this page.">
            <SignInCommand />
          </FormSheet>
        </Section>

        <Editor overview={o} />

        {setup.data && <SetupSection state={setup.data} />}
        {setup.isError && <p className="text-ink-3">Could not read the git settings.</p>}
      </div>
    </>
  );
}
