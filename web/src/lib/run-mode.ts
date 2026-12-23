import { create } from "zustand";

/**
 * The run mode picked for each project (the Run icon's menu in the top bar): the Overview canvas draws
 * it, and Run starts it. Not kept: it is only a choice for this visit, the file's default is the start.
 */
type Store = {
  picked: Record<string, string>;
  set: (project: string, mode: string) => void;
};

export const useRunMode = create<Store>((set) => ({
  picked: {},
  set: (project, mode) => set((s) => ({ picked: { ...s.picked, [project]: mode } })),
}));
