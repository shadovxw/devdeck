import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCheckDockerAccount, useDeleteDockerAccount, useForgetDockerToken, useSaveDockerAccount, useSetDockerToken, type DockerAccount } from "../../lib/docker";
import { Mark, OpenPill, Section } from "./parts";

/** `taken` is the names in use when the sheet opened: adding one of them would overwrite it. */
type Form = { editing: boolean; taken: string[]; id: string; username: string; namespaces: string; token: string };

// The same checks as internal/dockerx/accounts.go, which stays the authority.
const idPattern = /^[a-z][a-z0-9-]{0,39}$/;
const namePattern = /^[a-z0-9][a-z0-9_.-]{1,254}$/;
const tokenPattern = /^[!-~]{8,4096}$/;

const list = (text: string) =>
  text
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

function problems(f: Form) {
  const orgs = list(f.namespaces);
  const bad = orgs.find((o) => !namePattern.test(o));
  return {
    id: !idPattern.test(f.id) ? "Lowercase letters, digits and dashes, starting with a letter, up to 40." : !f.editing && f.taken.includes(f.id) ? "Another account has this name." : "",
    username: !namePattern.test(f.username) ? "Lowercase letters, digits, dots, dashes and underscores, at least 2." : "",
    namespaces: bad ? `“${bad}” isn’t a Docker Hub namespace.` : new Set(orgs).size !== orgs.length ? "An organisation is listed twice." : "",
    token: f.token !== "" && !tokenPattern.test(f.token) ? "A token is at least 8 characters, with no spaces." : "",
  };
}

/** The Docker Hub accounts and their tokens, added, edited and removed in a sheet. */
export function DockerAccounts({ accounts, loaded }: Readonly<{ accounts: DockerAccount[]; loaded: boolean }>) {
  const save = useSaveDockerAccount();
  const del = useDeleteDockerAccount();
  const setToken = useSetDockerToken();
  const forget = useForgetDockerToken();
  const check = useCheckDockerAccount();
  // The form and the name being removed are kept while their sheet or popup fades out.
  const [form, setForm] = useState<Form>({ editing: false, taken: [], id: "", username: "", namespaces: "", token: "" });
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState("");
  const [asking, setAsking] = useState(false);
  const [forgetting, setForgetting] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const wrong = problems(form);
  const saved = accounts.find((a) => a.id === form.id)?.token_set === true;
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const rowPill = (id: string) => (id ? document.querySelector<HTMLElement>(`[aria-label="Open ${id.replace(/["\\]/g, "\\$&")}"]`) : null);

  function show(a?: DockerAccount) {
    save.reset();
    setToken.reset();
    check.reset();
    setForm({ editing: a !== undefined, taken: accounts.map((x) => x.id), id: a?.id ?? "", username: a?.username ?? "", namespaces: a?.namespaces.join(", ") ?? "", token: "" });
    setOpen(true);
  }

  /** A typed token never stays in the page, nor in the mutation that sent it. */
  function close() {
    set({ token: "" });
    setToken.reset();
    setOpen(false);
  }

  /** Two requests: the account, then its token. A refused token leaves the sheet open on the saved account. */
  function submit() {
    const { id, username, namespaces, token } = form;
    setToken.reset();
    save.mutate(
      { id, username, namespaces: list(namespaces) },
      {
        onSuccess: () => {
          if (!token) return close();
          set({ editing: true });
          setToken.mutate({ id, token }, { onSuccess: close });
        },
      },
    );
  }

  return (
    <Section
      title="Accounts"
      hint="A token is made on hub.docker.com under Account settings, Personal access tokens, with Read & Write permission. It is kept in your OS keychain and never shown again."
      aside={
        <Button ref={addButton} variant="secondary" disabled={!loaded} onClick={() => show()}>
          Add account
        </Button>
      }
    >
      {accounts.length > 0 && (
        <Table aria-label="Docker Hub accounts">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>Organisations</TableHead>
              <TableHead>Token</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.map((a) => (
              <TableRow key={a.id}>
                <TableCell data-cell="name">{a.id}</TableCell>
                <TableCell data-cell="meta">{a.username}</TableCell>
                <TableCell>{a.namespaces.join(", ") || "—"}</TableCell>
                <TableCell>
                  <Mark ok={a.token_set}>{a.token_set ? "Token saved" : "No token yet"}</Mark>
                </TableCell>
                <TableCell className="text-end">
                  <OpenPill label={`Open ${a.id}`} onClick={() => show(a)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {loaded && accounts.length === 0 && <p className="m-0 text-sm text-ink-3">No account yet. Add one to push images.</p>}

      <FormSheet
        open={open}
        onClose={close}
        title={form.editing ? `Edit ${form.id}` : "Add account"}
        description="The Docker Hub account to push with, and the organisations it can push to."
        submit={{
          label: "Save account",
          disabled: Object.values(wrong).some(Boolean),
          onSubmit: submit,
        }}
        onRemove={
          form.editing
            ? () => {
                del.reset();
                setRemoving(form.id);
                setAsking(true);
              }
            : undefined
        }
        busy={save.isPending || setToken.isPending}
        error={(save.error ?? setToken.error)?.message}
        returnFocus={() => rowPill(form.id) ?? addButton.current}
      >
        <Field>
          <FieldLabel htmlFor="docker-name">Name</FieldLabel>
          <Input id="docker-name" value={form.id} readOnly={form.editing} onChange={(e) => set({ id: e.target.value })} placeholder="work" spellCheck={false} autoComplete="off" className="font-mono" aria-invalid={form.id !== "" && wrong.id !== ""} />
          {form.id !== "" && wrong.id ? <FieldError>{wrong.id}</FieldError> : <FieldDescription>{form.editing ? "The name can’t be changed." : "A short name for this account, for example work or personal."}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel htmlFor="docker-username">Docker Hub username</FieldLabel>
          <Input id="docker-username" value={form.username} onChange={(e) => set({ username: e.target.value })} spellCheck={false} autoComplete="off" aria-invalid={form.username !== "" && wrong.username !== ""} />
          {form.username !== "" && wrong.username && <FieldError>{wrong.username}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="docker-orgs">Organisations (optional)</FieldLabel>
          <Input id="docker-orgs" value={form.namespaces} onChange={(e) => set({ namespaces: e.target.value })} placeholder="acme, acme-labs" spellCheck={false} autoComplete="off" aria-invalid={wrong.namespaces !== ""} />
          {wrong.namespaces && <FieldError>{wrong.namespaces}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="docker-token">{saved ? "New access token" : "Access token"}</FieldLabel>
          <Input id="docker-token" type="password" value={form.token} onChange={(e) => set({ token: e.target.value })} autoComplete="off" spellCheck={false} className="font-mono" aria-invalid={wrong.token !== ""} />
          {wrong.token ? <FieldError>{wrong.token}</FieldError> : <FieldDescription>{saved ? "A token is saved. Type a new one to replace it." : "Optional. It is kept in your OS keychain."}</FieldDescription>}
        </Field>
        {saved && (
          <div className="flex flex-col items-start gap-2">
            <div className="flex flex-wrap gap-2">
              {/* Signs in with what is saved, so not while a new token is typed. */}
              <Button variant="secondary" disabled={check.isPending || form.token !== ""} onClick={() => check.mutate(form.id)}>
                {check.isPending ? "Testing…" : "Test"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  forget.reset();
                  setForgetting(true);
                }}
              >
                Forget token
              </Button>
            </div>
            {check.data && (
              <p role="status" className="m-0 text-base text-ink-2">
                Signed in as {check.data.username}. Can push to: {check.data.namespaces.join(", ")}.
              </p>
            )}
            {check.error && (
              <p role="alert" className="m-0 text-base text-critical">
                {check.error.message}
              </p>
            )}
          </div>
        )}
      </FormSheet>

      <ConfirmDialog
        open={asking}
        onClose={() => {
          del.reset();
          setAsking(false);
        }}
        onConfirm={() =>
          del.mutate(removing, {
            onSuccess: () => {
              setAsking(false);
              close();
            },
          })
        }
        title={`Remove account ${removing}?`}
        description={<p className="m-0">Its saved token is removed too. This is done at once.</p>}
        confirmLabel="Remove"
        destructive
        busy={del.isPending}
        error={del.error?.message}
        returnFocus={() => rowPill(removing) ?? addButton.current}
      />
      <ConfirmDialog
        open={forgetting}
        onClose={() => setForgetting(false)}
        onConfirm={() =>
          forget.mutate(form.id, {
            onSuccess: () => {
              check.reset();
              setForgetting(false);
            },
          })
        }
        title={`Forget the token of ${form.id}?`}
        description={<p className="m-0">The account stays, but can’t push until a token is added again.</p>}
        confirmLabel="Forget"
        destructive
        busy={forget.isPending}
        error={forget.error?.message}
        returnFocus={() => document.getElementById("docker-token")}
      />
    </Section>
  );
}
