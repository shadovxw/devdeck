import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteBuildSecret, useSetBuildSecret, type BuildSecret } from "../../lib/docker";
import { Mark, OpenPill, Section } from "./parts";

/** `taken` is the names in use when the sheet opened: adding one of them would overwrite its value. */
type Form = { editing: boolean; taken: string[]; name: string; value: string };

// The same checks as internal/dockerx, which stays the authority.
const namePattern = /^[a-z][a-z0-9_-]{0,39}$/;
const valuePattern = /^[^\s]{8,4096}$/;

function problems(f: Form) {
  return {
    name: !namePattern.test(f.name) ? "Lowercase letters, digits, dashes and underscores, starting with a letter, up to 40." : !f.editing && f.taken.includes(f.name) ? "Another secret has this name." : "",
    value: !valuePattern.test(f.value) ? "A value is at least 8 characters, with no spaces." : "",
  };
}

/** The named values a build asks for. A value is typed here, kept in the OS keychain and never shown again. */
export function BuildSecrets({ secrets, loaded }: Readonly<{ secrets: BuildSecret[]; loaded: boolean }>) {
  const save = useSetBuildSecret();
  const del = useDeleteBuildSecret();
  // The form and the name being removed are kept while their sheet or popup fades out.
  const [form, setForm] = useState<Form>({ editing: false, taken: [], name: "", value: "" });
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState("");
  const [asking, setAsking] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);

  const wrong = problems(form);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const rowPill = (name: string) => (name ? document.querySelector<HTMLElement>(`[aria-label="Open secret ${name.replace(/["\\]/g, "\\$&")}"]`) : null);

  function show(s?: BuildSecret) {
    save.reset();
    setForm({ editing: s !== undefined, taken: secrets.map((x) => x.name), name: s?.name ?? "", value: "" });
    setOpen(true);
  }

  /** A typed value never stays in the page, nor in the mutation that sent it. */
  function close() {
    set({ value: "" });
    save.reset();
    setOpen(false);
  }

  return (
    <Section
      title="Build secrets"
      hint="Values an image's Dockerfile asks for while it builds (RUN --mount=type=secret), such as a package token. A workspace file names a secret; the value stays here, in your keychain. A GitHub token needs no entry: devdeck uses the GitHub account that owns the repository."
      aside={
        <Button ref={addButton} variant="secondary" disabled={!loaded} onClick={() => show()}>
          Add secret
        </Button>
      }
    >
      {loaded && secrets.length === 0 && <p className="m-0 text-sm text-ink-3">No build secrets yet.</p>}
      {secrets.length > 0 && (
        <Table aria-label="Build secrets">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {secrets.map((s) => (
              <TableRow key={s.name}>
                <TableCell data-cell="name" className="font-mono">
                  {s.name}
                </TableCell>
                <TableCell>
                  <Mark ok={s.value_set}>{s.value_set ? "Value saved" : "No value"}</Mark>
                </TableCell>
                <TableCell className="text-end">
                  <OpenPill label={`Open secret ${s.name}`} onClick={() => show(s)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <FormSheet
        open={open}
        onClose={close}
        title={form.editing ? `Edit ${form.name}` : "Add secret"}
        description="The value is kept in your OS keychain and never shown again."
        submit={{
          label: "Save secret",
          disabled: Object.values(wrong).some(Boolean),
          onSubmit: () => save.mutate({ name: form.name, value: form.value }, { onSuccess: close }),
        }}
        onRemove={
          form.editing
            ? () => {
                del.reset();
                setRemoving(form.name);
                setAsking(true);
              }
            : undefined
        }
        busy={save.isPending}
        error={save.error?.message}
        returnFocus={() => rowPill(form.name) ?? addButton.current}
      >
        <Field>
          <FieldLabel htmlFor="secret-name">Name</FieldLabel>
          <Input id="secret-name" value={form.name} readOnly={form.editing} onChange={(e) => set({ name: e.target.value })} placeholder="npm-token" spellCheck={false} autoComplete="off" className="font-mono" aria-invalid={form.name !== "" && wrong.name !== ""} />
          {form.name !== "" && wrong.name ? <FieldError>{wrong.name}</FieldError> : <FieldDescription>A workspace file uses it as: {"secrets: [{id: …, from: keyring, name: this name}]"}.</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel htmlFor="secret-value">{form.editing ? "New value" : "Value"}</FieldLabel>
          <Input id="secret-value" type="password" value={form.value} onChange={(e) => set({ value: e.target.value })} autoComplete="off" spellCheck={false} className="font-mono" aria-invalid={form.value !== "" && wrong.value !== ""} />
          {form.value !== "" && wrong.value && <FieldError>{wrong.value}</FieldError>}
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
              close();
            },
          })
        }
        title={`Remove secret ${removing}?`}
        description={<p className="m-0">A build that asks for it will stop until it is added again.</p>}
        confirmLabel="Remove"
        destructive
        busy={del.isPending}
        error={del.error?.message}
        returnFocus={() => rowPill(removing) ?? addButton.current}
      />
    </Section>
  );
}
