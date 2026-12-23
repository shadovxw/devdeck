import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reach, validMatch, useSaveGitConfig, type GitConfig, type GitOverview } from "../../lib/git";
import { configOf } from "./Profiles";
import { OpenPill, Section } from "../connections/parts";

type Rule = GitConfig["rules"][number];

const same = (a: Rule, b: Rule | null) => b !== null && a.match === b.match && a.connection === b.connection;

/** The routing rules. Each add, edit and removal is saved at once. */
export function Rules({ overview, children }: Readonly<{ overview: GitOverview; children: ReactNode }>) {
  const server = configOf(overview);
  const save = useSaveGitConfig();
  // The form and the removal are kept while their sheet or popup fades out.
  const [form, setForm] = useState<{ was: Rule | null } & Rule>({ was: null, match: "", connection: "" });
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<Rule>({ match: "", connection: "" });
  const [asking, setAsking] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  // The pattern is only called wrong once the field is left.
  const [left, setLeft] = useState(false);

  const invalid = form.match !== "" && !validMatch(form.match);
  const rowPill = (match: string | undefined) => (match ? document.querySelector<HTMLElement>(`[aria-label="Open rule ${match.replace(/["\\]/g, "\\$&")}"]`) : null);
  const missing = form.connection !== "" && !server.connections.some((c) => c.id === form.connection);

  function open(was: Rule | null) {
    save.reset();
    setLeft(false);
    setForm({ was, ...(was ?? { match: "", connection: server.connections[0]?.id ?? "" }) });
    setEditing(true);
  }

  function submit() {
    const rule = { match: form.match, connection: form.connection };
    const there = server.rules.some((r) => same(r, form.was));
    save.mutate(
      { ...server, rules: there ? server.rules.map((r) => (same(r, form.was) ? rule : r)) : [...server.rules, rule] },
      { onSuccess: () => setEditing(false) },
    );
  }

  return (
    <Section
      title="Repository routing rules"
      hint="Which profile a repository uses, by its address. The most specific rule wins: github.com/owner/repo, then github.com/owner/*, then github.com/*."
      aside={
        <Button ref={addButton} variant="secondary" onClick={() => open(null)} disabled={server.connections.length === 0}>
          Add a rule
        </Button>
      }
    >
      {server.rules.length === 0 ? (
        <p className="m-0 text-base text-ink-3">No rule yet. A repository no rule matches is flagged on the Repositories page.</p>
      ) : (
        <Table aria-label="Repository routing rules">
          <TableHeader>
            <TableRow>
              <TableHead>Repository pattern</TableHead>
              <TableHead>Covers</TableHead>
              <TableHead>Uses profile</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {server.rules.map((r, i) => (
              <TableRow key={`${r.match} ${i}`}>
                <TableCell data-cell="name" className="font-mono">{r.match}</TableCell>
                <TableCell className="text-ink-3">{reach(r.match)}</TableCell>
                <TableCell data-cell="meta">{r.connection}</TableCell>
                <TableCell className="text-end">
                  <OpenPill label={`Open rule ${r.match}`} onClick={() => open(r)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {children}

      <FormSheet
        open={editing}
        onClose={() => setEditing(false)}
        title={form.was === null ? "Add a rule" : "Edit rule"}
        description="Repositories whose address matches the pattern use this profile."
        submit={{ label: "Save rule", onSubmit: submit, disabled: form.match === "" || invalid || form.connection === "" }}
        onRemove={
          form.was === null
            ? undefined
            : () => {
                save.reset();
                setRemoving(form.was!);
                setAsking(true);
              }
        }
        busy={save.isPending}
        error={asking ? undefined : save.error?.message}
        returnFocus={() => rowPill(form.was?.match) ?? rowPill(form.match) ?? addButton.current}
      >
        <Field>
          <FieldLabel htmlFor="rule-match">Repository pattern</FieldLabel>
          <Input id="rule-match" value={form.match} onChange={(e) => setForm((f) => ({ ...f, match: e.target.value.trim() }))} placeholder="github.com/owner/*" spellCheck={false} autoComplete="off" className="font-mono" aria-invalid={left && invalid} onBlur={() => setLeft(true)} />
          {left && invalid ? <FieldError>Write github.com/owner/repo, github.com/owner/* or github.com/*.</FieldError> : <FieldDescription>{reach(form.match) || "One repository, everything of an owner, or a whole host."}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-profile">Profile</FieldLabel>
          <NativeSelect id="rule-profile" wrapperClassName="w-full" value={form.connection} onChange={(e) => setForm((f) => ({ ...f, connection: e.target.value }))}>
            {server.connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}
              </option>
            ))}
            {missing && <option value={form.connection}>{form.connection} (missing)</option>}
          </NativeSelect>
        </Field>
      </FormSheet>

      <ConfirmDialog
        open={asking}
        onClose={() => {
          save.reset();
          setAsking(false);
        }}
        onConfirm={() =>
          save.mutate(
            { ...server, rules: server.rules.filter((r) => !same(r, removing)) },
            {
              onSuccess: () => {
                setAsking(false);
                setEditing(false);
              },
            },
          )
        }
        title={`Remove rule ${removing.match}?`}
        description={<p className="m-0">This is saved at once.</p>}
        confirmLabel="Remove"
        destructive
        busy={save.isPending}
        error={save.error?.message}
        returnFocus={() => rowPill(removing.match) ?? addButton.current}
      />
    </Section>
  );
}
