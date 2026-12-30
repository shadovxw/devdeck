import { type FormEvent, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useFix } from "../../lib/queries";
import type { DoctorAction } from "../../lib/types";

type Props = { action: DoctorAction; check: string; workspace: string; stack?: string };

/**
 * The button on a failed check that devdeck can fix itself. It says what will happen and asks first.
 * A fix with values to type keeps its pop-up open until it has worked, so nothing typed is lost.
 * The others can take minutes (an install), so the pop-up closes and the button shows the progress.
 */
export function FixButton({ action, check, workspace, stack }: Readonly<Props>) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const fix = useFix(workspace, stack);

  const fields = action.fields ?? [];
  const error = fix.error?.message;
  const close = () => {
    setOpen(false);
    setValues({}); // they may be secrets
  };
  const run = () => {
    fix.mutate({ check, values }, { onSuccess: close });
    if (fields.length === 0) close();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!fix.isPending) run();
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        size="sm"
        disabled={fix.isPending}
        onClick={() => {
          fix.reset();
          setOpen(true);
        }}
      >
        {fix.isPending ? "Working…" : action.label}
      </Button>
      {error && !open && (
        <p role="alert" className="m-0 min-w-0 flex-1 break-words text-sm text-critical">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={run}
        busy={fix.isPending}
        error={error}
        title={`${action.label}?`}
        description={
          <>
            <p className="m-0">{action.does}</p>
            {action.command && <code className="block break-all bg-inset px-2 py-1 font-mono text-xs text-ink-2">{action.command}</code>}
            {action.warning && <p className="m-0 text-warning">{action.warning}</p>}
          </>
        }
        confirmLabel={fix.isPending ? "Working…" : action.label}
      >
        {fields.length > 0 && (
          <form onSubmit={submit} className="flex max-h-[45vh] flex-col gap-4 overflow-y-auto">
            {fields.some((f) => !f.required) && <p className="m-0 text-sm text-ink-3">These are empty in the example. What you leave empty here stays empty.</p>}
            {fields.map((f) => (
              <Field key={f.name}>
                <FieldLabel htmlFor={`${id}-${f.name}`}>{f.label}</FieldLabel>
                <Input
                  id={`${id}-${f.name}`}
                  type={f.secret ? "password" : "text"}
                  value={values[f.name] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  required={f.required}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={fix.isPending}
                />
              </Field>
            ))}
            {/* Enter in a field confirms */}
            <button type="submit" hidden />
          </form>
        )}
      </ConfirmDialog>
    </div>
  );
}
