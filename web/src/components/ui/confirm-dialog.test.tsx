import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "./confirm-dialog";

afterEach(cleanup);

const show = (over: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) => {
  const onClose = vi.fn();
  const onConfirm = vi.fn();
  render(<ConfirmDialog open onClose={onClose} onConfirm={onConfirm} title="Remove demo?" description="It goes." confirmLabel="Remove" {...over} />);
  return { onClose, onConfirm };
};

describe("ConfirmDialog", () => {
  it("leaves closing to the caller after a confirm", () => {
    const { onClose, onConfirm } = show();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("closes on Cancel and on Escape", () => {
    const { onClose, onConfirm } = show();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("can't be closed or confirmed while busy, and shows a refusal", () => {
    const { onClose } = show({ busy: true, error: "no permission" });
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Remove" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toBe("no permission");
  });
});
