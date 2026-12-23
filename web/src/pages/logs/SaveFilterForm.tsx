import { useState, type FormEvent } from "react";

import { useSaveFilter } from "../../lib/log-api";
import { filterId, type LogQuery, type SavedLogFilter } from "../../lib/log-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  workspace: string;
  stack: string;
  /** The filters to keep. */
  query: LogQuery;
  /** Called after the filter is saved, and when the person gives up. */
  onDone: () => void;
};

/** The filter a name and the current query make. Only a relative time range can be reused; a dragged-out stretch is not saved. */
function filterOf(name: string, stack: string, query: LogQuery): SavedLogFilter {
  const relative = query.since && /^\d+[smhd]$/.test(query.since);
  return {
    id: filterId(name),
    name: name.trim(),
    stack,
    services: query.services?.length ? query.services : undefined,
    levels: query.levels?.length ? query.levels : undefined,
    regex: query.regex,
    fields: query.fields?.length ? query.fields : undefined,
    since: relative ? query.since : undefined,
  };
}

/** Keeps the current filters with the workspace under a name. */
export function SaveFilterForm({ workspace, stack, query, onDone }: Readonly<Props>) {
  const save = useSaveFilter(workspace);
  const [name, setName] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(filterOf(name, stack, query), { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="filter-name">
        Name of the filter
      </label>
      <Input
        id="filter-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name, e.g. API errors"
        maxLength={60}
        autoComplete="off"
        className="w-64 max-w-full"
      />
      <Button variant="secondary" size="sm" type="submit" disabled={!name.trim() || save.isPending}>
        Save
      </Button>
      <Button variant="secondary" size="sm" onClick={onDone}>
        Cancel
      </Button>
      {save.error && (
        <span role="alert" className="text-base text-critical">
          {save.error.message}
        </span>
      )}
    </form>
  );
}
