import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteDockerAccount, useSaveDockerAccount, type DockerAccount } from "../../lib/docker";
import { OpenPill, Section } from "./parts";

/** `taken` is the names in use when the sheet opened: adding one of them would overwrite it. */
type Form = { editing: boolean; taken: string[]; id: string; username: string; namespaces: string };

// The same checks as internal/dockerx/accounts.go, which stays the authority.
const idPattern = /^[a-z][a-z0-9-]{0,39}$/;
const namePattern = /^[a-z0-9][a-z0-9_.-]{1,254}$/;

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
  };
}

/** The Docker Hub accounts. A row's token is drawn by the page; the rest is added, edited and removed in a sheet. */
export function DockerAccounts({ accounts, loaded, token }: Readonly<{ accounts: DockerAccount[]; loaded: boolean; token: (a: DockerAccount) => ReactNode }>) {
  const save = useSaveDockerAccount();
  const del = useDeleteDockerAccount();
  // The form and the name being removed are kept while their sheet or popup fades out.
  const [form, setForm] = useState<Form>({ editing: false, taken: [], id: "", username: "", namespaces: "" });
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState("");
  const [asking, setAsking] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const wrong = problems(form);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const rowPill = (id: string) => (id ? document.querySelector<HTMLElement>(`[aria-label="Open ${id.replace(/["\\]/g, "\\$&")}"]`) : null);

  function show(a?: DockerAccount) {
    save.reset();
    setForm({ editing: a !== undefined, taken: accounts.map((x) => x.id), id: a?.id ?? "", username: a?.username ?? "", namespaces: a?.namespaces.join(", ") ?? "" });
    setOpen(true);
  }

  return (
    <Section
      title="Accounts"
      hint="A token is made on hub.docker.com under Account settings, Personal access tokens, with Read & Write permission. It is kept in your OS keychain and never shown again."
      aside={
        <Button ref={addButton} variant="secondary" onClick={() => show()}>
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
                <TableCell>{token(a)}</TableCell>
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
        onClose={() => setOpen(false)}
        title={form.editing ? `Edit ${form.id}` : "Add account"}
        description="The Docker Hub account to push with, and the organisations it can push to."
        submit={{
          label: "Save account",
          disabled: Object.values(wrong).some(Boolean),
          onSubmit: () => save.mutate({ id: form.id, username: form.username, namespaces: list(form.namespaces) }, { onSuccess: () => setOpen(false) }),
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
        busy={save.isPending}
        error={save.error?.message}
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
              setOpen(false);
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
    </Section>
  );
}
