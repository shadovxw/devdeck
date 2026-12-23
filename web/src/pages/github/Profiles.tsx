import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { idFromLogin, useCheckConnection, useSaveGitConfig, type GitCheck, type GitConfig, type GitOverview } from "../../lib/git";
import { Section, Status } from "./parts";

/** What the server saves, without what it only reports. */
export function configOf(o: GitOverview): GitConfig {
  return { connections: o.connections.map(({ id, gh_user, name, email }) => ({ id, gh_user, ...(name ? { name } : {}), ...(email ? { email } : {}) })), rules: o.rules };
}

/** `taken` is the other profiles’ ids when the sheet opened, so a save doesn’t make the form clash with itself. */
type Form = { was: string | null; taken: string[]; id: string; gh_user: string; name: string; email: string; idTyped: boolean };

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** The same checks as internal/gitx/config.go, which stays the authority. */
function problems(f: Form, taken: string[]) {
  return {
    id: !/^[a-z][a-z0-9-]{0,39}$/.test(f.id) ? "Lowercase letters, digits and dashes, starting with a letter, up to 40." : taken.includes(f.id) ? "Another profile has this id." : "",
    name: f.name.length > 100 ? "Up to 100 characters." : "",
    email: f.email !== "" && (!emailPattern.test(f.email) || f.email.length > 200) ? "That isn’t an email address." : "",
  };
}

function CheckResult({ result }: Readonly<{ result: GitCheck | Error }>) {
  if (result instanceof Error) {
    return (
      <p role="alert" className="m-0 text-base text-critical">
        {result.message}
      </p>
    );
  }
  return (
    <p className="m-0 text-base text-ink-2">
      Signed in as <span className="font-mono text-ink">{result.login}</span>. Token may: <span className="font-mono">{(result.scopes ?? []).join(", ") || "nothing listed"}</span>.{" "}
      {result.orgs && result.orgs.length > 0 ? (
        <>
          Organisations: <span className="font-mono">{result.orgs.join(", ")}</span>.
        </>
      ) : (
        (result.orgs_note ?? "No organisations.")
      )}
    </p>
  );
}

/**
 * The connection profiles. Each add, edit and removal is saved at once. `locked` holds them back
 * while the rules below have unsaved changes, which a save would reset.
 */
export function Profiles({ overview, locked }: Readonly<{ overview: GitOverview; locked: boolean }>) {
  const server = configOf(overview);
  const save = useSaveGitConfig();
  const check = useCheckConnection();
  const [results, setResults] = useState<Record<string, GitCheck | Error>>({});
  // The form and the removal are kept while their sheet or popup fades out.
  const [form, setForm] = useState<Form>({ was: null, taken: [], id: "", gh_user: "", name: "", email: "", idTyped: false });
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; rules: string[] }>({ id: "", rules: [] });
  const [asking, setAsking] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const signedIn = new Set(overview.accounts.map((a) => a.login.toLowerCase()));
  const wrong = problems(form, form.taken);
  const rowMenu = (id: string) => document.querySelector<HTMLElement>(`[aria-label="More actions for ${id}"]`);

  function open(next: Omit<Form, "taken">) {
    save.reset();
    setForm({ ...next, taken: server.connections.map((c) => c.id).filter((id) => id !== next.was) });
    setEditing(true);
  }

  function add() {
    const free = overview.accounts.find((a) => !server.connections.some((c) => c.gh_user.toLowerCase() === a.login.toLowerCase()));
    const login = free?.login ?? "";
    open({ was: null, id: login ? idFromLogin(login) : "", gh_user: login, name: "", email: "", idTyped: false });
  }

  function submit() {
    const { was, id, gh_user, name, email } = form;
    const profile = { id, gh_user, ...(name ? { name } : {}), ...(email ? { email } : {}) };
    const there = server.connections.some((c) => c.id === was);
    save.mutate(
      {
        connections: there ? server.connections.map((c) => (c.id === was ? profile : c)) : [...server.connections, profile],
        // A renamed profile takes its rules with it.
        rules: server.rules.map((r) => (r.connection === was ? { ...r, connection: id } : r)),
      },
      {
        onSuccess: () => {
          forget(was, id);
          setEditing(false);
        },
      },
    );
  }

  /** A check's answer is about the profile as it was. */
  function forget(...ids: (string | null)[]) {
    setResults((cur) => Object.fromEntries(Object.entries(cur).filter(([id]) => !ids.includes(id))));
  }

  function remove() {
    const { id } = removing;
    save.mutate(
      // Its rules go too: the server refuses a rule with no profile.
      { connections: server.connections.filter((c) => c.id !== id), rules: server.rules.filter((r) => r.connection !== id) },
      {
        onSuccess: () => {
          forget(id);
          setAsking(false);
        },
      },
    );
  }

  function runCheck(id: string) {
    check.mutate(id, {
      onSuccess: (r) => setResults((cur) => ({ ...cur, [id]: r })),
      onError: (e) => setResults((cur) => ({ ...cur, [id]: e })),
    });
  }

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Section
      title="Connection profiles"
      hint="Each profile is one GitHub account that gh is signed in to, with the name and email its commits should carry."
      aside={
        <Button ref={addButton} variant="secondary" onClick={add} disabled={locked}>
          Add a connection
        </Button>
      }
    >
      {locked && <p className="m-0 text-sm text-ink-3">Save or discard the rule changes below to change profiles.</p>}
      {server.connections.length === 0 ? (
        <p className="m-0 text-base text-ink-3">No profile yet. Add one for each account you use.</p>
      ) : (
        <Table aria-label="Connection profiles">
          <TableHeader>
            <TableRow>
              <TableHead>Profile</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Commits as</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {server.connections.map((c) => (
              <TableRow key={c.id}>
                <TableCell data-cell="name">{c.id}</TableCell>
                <TableCell data-cell="meta">{c.gh_user}</TableCell>
                <TableCell>{[c.name, c.email && `<${c.email}>`].filter(Boolean).join(" ") || "—"}</TableCell>
                <TableCell>{signedIn.has(c.gh_user.toLowerCase()) ? <Status ok>Available</Status> : <Status ok={false}>Not signed in</Status>}</TableCell>
                <TableCell className="text-end">
                  <MoreMenu
                    label={`More actions for ${c.id}`}
                    items={[
                      { label: "Edit", disabled: locked, onSelect: () => open({ was: c.id, id: c.id, gh_user: c.gh_user, name: c.name ?? "", email: c.email ?? "", idTyped: true }) },
                      { label: "Check access", disabled: check.isPending, onSelect: () => runCheck(c.id) },
                      {
                        label: "Remove…",
                        destructive: true,
                        disabled: locked,
                        onSelect: () => {
                          save.reset();
                          setRemoving({ id: c.id, rules: server.rules.filter((r) => r.connection === c.id).map((r) => r.match) });
                          setAsking(true);
                        },
                      },
                    ]}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {server.connections.map((c) => (
        <div key={c.id} className="flex flex-col gap-1 empty:hidden">
          {!signedIn.has(c.gh_user.toLowerCase()) && (
            <p className="m-0 text-base text-warning">
              gh isn’t signed in to {c.gh_user}. Run <span className="font-mono">gh auth login</span> for it.
            </p>
          )}
          {results[c.id] && <CheckResult result={results[c.id]} />}
        </div>
      ))}

      <FormSheet
        open={editing}
        onClose={() => setEditing(false)}
        title={form.was === null ? "Add a connection" : `Edit ${form.was}`}
        description="The GitHub account to use, and the name and email its commits carry."
        submit={{ label: "Save profile", onSubmit: submit, disabled: form.gh_user === "" || Object.values(wrong).some(Boolean) }}
        busy={save.isPending}
        error={save.error?.message}
        returnFocus={() => rowMenu(form.id) ?? addButton.current}
      >
        <Field>
          <FieldLabel htmlFor="profile-id">Id</FieldLabel>
          <Input id="profile-id" value={form.id} onChange={(e) => set({ id: e.target.value, idTyped: true })} placeholder="e.g. office" spellCheck={false} autoComplete="off" className="font-mono" aria-invalid={form.id !== "" && wrong.id !== ""} />
          {form.id !== "" && wrong.id && <FieldError>{wrong.id}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="profile-account">GitHub account</FieldLabel>
          <NativeSelect
            id="profile-account"
            wrapperClassName="w-full"
            value={form.gh_user}
            onChange={(e) => set({ gh_user: e.target.value, ...(form.idTyped ? {} : { id: idFromLogin(e.target.value) }) })}
          >
            {form.gh_user === "" && <option value="">Pick an account…</option>}
            {overview.accounts.map((a) => (
              <option key={a.login} value={a.login}>
                {a.login}
              </option>
            ))}
            {form.gh_user !== "" && !overview.accounts.some((a) => a.login === form.gh_user) && <option value={form.gh_user}>{form.gh_user} (not signed in)</option>}
          </NativeSelect>
          <FieldDescription>For another account, run gh auth login and reload.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="profile-name">Commit name</FieldLabel>
          <Input id="profile-name" value={form.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={wrong.name !== ""} />
          {wrong.name && <FieldError>{wrong.name}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="profile-email">Commit email</FieldLabel>
          <Input id="profile-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@example.com" aria-invalid={wrong.email !== ""} />
          {wrong.email && <FieldError>{wrong.email}</FieldError>}
        </Field>
      </FormSheet>

      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={remove}
        title={`Remove profile ${removing.id}?`}
        description={
          <>
            {removing.rules.length > 0 && (
              <p className="m-0">
                These rules use it and are removed too: <span className="font-mono text-ink">{removing.rules.join(", ")}</span>.
              </p>
            )}
            <p className="m-0">This is saved at once.</p>
          </>
        }
        confirmLabel="Remove"
        destructive
        busy={save.isPending}
        error={save.error?.message}
        returnFocus={() => rowMenu(removing.id) ?? addButton.current}
      />
    </Section>
  );
}
