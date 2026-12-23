import { KeyRound } from "lucide-react";
import { useState } from "react";

import { navByPath } from "../app/nav";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { stagger } from "../lib/motion";
import { useChangeSetup, useGit, useGitSetup, useMatch, type GitSetup } from "../lib/git";
import { useDebounced } from "../lib/use-debounced";
import { Section, Status } from "./connections/parts";
import { Profiles } from "./github/Profiles";
import { Rules } from "./github/Rules";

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
      <Input
        id="try-address"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="https://github.com/owner/repo"
        spellCheck={false}
        autoComplete="off"
        className="w-96 max-w-full font-mono"
      />
      <span role="status" className="text-base text-ink-2">
        {settled === "" || match.isPending
          ? "No rule matched yet."
          : match.isError
            ? "That isn’t a repository address."
            : match.data?.matched
              ? `Uses the profile ${match.data.connection}.`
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
              <Button variant="secondary" onClick={() => ask("apply")}>
                Set up helper
              </Button>
            )}
            {state.can_undo && (
              <Button variant="secondary" onClick={() => ask("undo")}>
                Undo
              </Button>
            )}
            <Button variant="secondary" aria-expanded={learn} onClick={() => setLearn((v) => !v)}>
              Learn what changes
            </Button>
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
              <Button variant="secondary" onClick={() => setAdding(true)}>
                Add account
              </Button>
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

        <Profiles overview={o} />

        <Rules overview={o}>
          <AddressTester />
        </Rules>

        {setup.data && <SetupSection state={setup.data} />}
        {setup.isError && <p className="text-ink-3">Could not read the git settings.</p>}
      </div>
    </>
  );
}
