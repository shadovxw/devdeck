import { Plus, Save, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { IssueList } from "@/components/ui/issue-list";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "../lib/api";
import { freeName, rowsOf, rowsOk, stackYaml, type Rows } from "../lib/found";
import { NAME_PATTERN } from "../lib/new-project";
import { useCreateStack, useFoundIn, useStackFile, useUpdateStack, useValidateStack } from "../lib/queries";
import { useDebounced } from "../lib/use-debounced";
import { StackForm } from "./project/StackForm";

/** The server refuses bigger bodies; say so here instead of after the upload. */
const maxBytes = 512 * 1024;

/** A starting point for a new stack: one Go service with a health check. */
export function stackTemplate(repoId = "my-repo"): string {
  return `version: 1
name: my-run-mode
description: What it runs.

services:
  - id: api
    repo: ${repoId}
    kind: go
    cmd: ./cmd/server
    port: 8080
    ready:
      http: http://127.0.0.1:8080/health
      timeout: 30s
`;
}

type Props = {
  workspace: string;
  /** Set to edit that stack; left out to add a new one. */
  stack?: string;
  /** What a new stack's YAML starts with when the form has nothing to put there. */
  template: string;
  /** The names a new stack can't have: the project's other stacks. */
  taken?: string[];
  onClose: () => void;
};

/**
 * Add a stack or edit an existing one, in the drawer. Adding starts on a form of what devdeck found
 * in the project's repos (dev-plans/2026-12-30-next-level §3.3), with the YAML as the second tab. The
 * YAML follows the form until it is changed by hand or uploaded; from then on it is what gets saved,
 * and the form says so. Editing is the YAML alone. The text is checked as it changes, against the
 * workspace's repos, and nothing is saved while it has errors.
 */
export function StackEditor({ workspace, stack, template, taken = [], onClose }: Props) {
  const editing = stack !== undefined;
  const file = useStackFile(workspace, stack);
  const create = useCreateStack(workspace);
  const update = useUpdateStack(workspace, stack ?? "");
  const save = editing ? update : create;

  const [tab, setTab] = useState<"form" | "yaml">("form");
  const found = useFoundIn(workspace, !editing);
  const [edited, setEdited] = useState<Rows | undefined>();
  const [name, setName] = useState(() => freeName(taken));
  const repos = found.data ?? [];
  const repoIds = new Set(repos.map((f) => f.repo));
  const rows = edited ?? rowsOf(repos);
  const formYaml = editing ? "" : stackYaml(rows, repoIds, name);

  // The draft is what the person typed or uploaded; until then, the file (or what the form makes).
  const [draft, setDraft] = useState<string | undefined>();
  const [uploadError, setUploadError] = useState<string | undefined>();
  const picker = useRef<HTMLInputElement>(null);
  const original = file.data?.yaml;
  const base = editing ? (original ?? "") : formYaml || template;
  const text = draft ?? base;
  const onForm = !editing && tab === "form";
  const byHand = draft !== undefined;
  const formOk = formYaml !== "" && NAME_PATTERN.test(name) && !taken.includes(name) && rowsOk(rows, repoIds);

  const shown = useDebounced(text, 400);
  const checked = useValidateStack(workspace, shown);
  const settled = text === shown && !checked.isFetching;
  const issues = checked.data?.issues ?? [];
  const saveIssues = save.error instanceof ApiError ? save.error.issues : [];

  const blocked =
    !text.trim() || !settled || checked.data?.valid === false || save.isPending || (editing && (file.isPending || text === original)) || (onForm && !byHand && !formOk);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still fires
    if (!picked) return;
    if (picked.size > maxBytes) {
      setUploadError(`That file is too large (the limit is ${maxBytes / 1024} KB).`);
      return;
    }
    setUploadError(undefined);
    setDraft(await picked.text());
    save.reset();
  }

  const yamlPane = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={picker} type="file" accept=".yaml,.yml,text/yaml" onChange={upload} className="sr-only" aria-label="Run mode file" tabIndex={-1} />
        <Button variant="secondary" onClick={() => picker.current?.click()}>
          <Upload size={17} aria-hidden />
          {editing ? "Replace from a file…" : "Upload a .yaml file…"}
        </Button>
        {uploadError && (
          <p role="alert" className="m-0 text-base text-critical">
            {uploadError}
          </p>
        )}
      </div>

      {editing && file.isError && (
        <p role="alert" className="m-0 text-base text-critical">
          Could not load this run mode’s file.
        </p>
      )}

      <label className="flex flex-col gap-1.5 text-sm text-ink-3">
        Run mode file
        <Textarea
          value={text}
          onChange={(e) => {
            // Back to what the form makes is not a change by hand.
            setDraft(!editing && e.target.value === base ? undefined : e.target.value);
            save.reset();
          }}
          disabled={editing && file.isPending}
          rows={Math.min(24, Math.max(10, text.split("\n").length + 1))}
          spellCheck={false}
          className="py-3 font-mono leading-5"
        />
      </label>
    </div>
  );

  const formPane = byHand ? (
    <div className="flex flex-col items-start gap-3">
      <p className="m-0 text-base text-ink-2">The YAML was changed by hand, so that is what will be saved.</p>
      <Button
        variant="secondary"
        onClick={() => {
          setDraft(undefined);
          save.reset();
        }}
      >
        Discard it and use the form
      </Button>
    </div>
  ) : found.isPending ? (
    <p role="status" className="m-0 text-base text-ink-3">
      Looking at the repos…
    </p>
  ) : found.isError ? (
    <p role="alert" className="m-0 text-base text-critical">
      The repos couldn’t be looked at. You can still write the run mode in the YAML tab.
    </p>
  ) : (
    <StackForm
      found={repos}
      rows={rows}
      onRows={(r) => {
        setEdited(r);
        save.reset();
      }}
      name={name}
      onName={(n) => {
        setName(n);
        save.reset();
      }}
      taken={taken.includes(name)}
    />
  );
  const shownIssues = saveIssues.length > 0 ? saveIssues : issues;

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto border-0 bg-surface-2 sm:max-w-2xl">
        <SheetHeader className="pe-12 pt-5">
          <SheetTitle className="text-lg text-ink">{editing ? `Edit ${stack}` : "Add a run mode"}</SheetTitle>
          <SheetDescription className="text-base leading-5 text-ink-3">
            {editing
              ? "Change the file below. It is checked as you type and saved as you see it. The name can’t change here: to rename a run mode, delete it and add it again."
              : "Tick what this run mode runs, or write its file in the YAML tab. Nothing is saved while it has errors."}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-4 px-4 pb-6">
          {editing ? (
            yamlPane
          ) : (
            <Tabs value={tab} onValueChange={setTab} className="flex flex-col gap-4">
              <TabsList aria-label="How to write the run mode">
                <TabsTrigger value="form">Form</TabsTrigger>
                <TabsTrigger value="yaml">YAML</TabsTrigger>
              </TabsList>
              <TabsContent value="form">{formPane}</TabsContent>
              <TabsContent value="yaml">{yamlPane}</TabsContent>
            </Tabs>
          )}

          {/* The form shows what is wrong next to its own fields, so there only a problem is worth a line. */}
          <div aria-live="polite">{(!onForm || ((byHand || formYaml !== "") && shownIssues.length > 0)) && <IssueList issues={shownIssues} />}</div>
          {save.error && saveIssues.length === 0 && (
            <p role="alert" className="m-0 text-base text-critical">
              {save.error.message}
            </p>
          )}

          <div className="flex items-center gap-3">
            <Button onClick={() => save.mutate(text, { onSuccess: onClose })}
              disabled={blocked}
            >
              {editing ? <Save size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
              {save.isPending ? "Saving…" : editing ? "Save changes" : "Add run mode"}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
