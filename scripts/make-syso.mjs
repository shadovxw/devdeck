// Builds cmd/devdeck/rsrc_windows_amd64.syso, the icon and manifest linked into the Windows exe,
// from build/windows. Run it after the icon changes (make-icons.mjs does):
//   node scripts/make-syso.mjs
// Wails loads the window's icon as resource 3, and the icon of its window class (the large one) as
// IDI_APPLICATION. rsrc picks its own numbers, so the icon goes in twice and is renumbered here.
// Under other numbers the taskbar preview and Alt+Tab show no logo.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = "cmd/devdeck/rsrc_windows_amd64.syso";
execFileSync(
  "go",
  ["run", "github.com/akavel/rsrc", "-arch", "amd64", "-manifest", "build/windows/devdeck.manifest", "-ico", "build/windows/icon.ico,build/windows/icon.ico", "-o", out],
  { cwd: root, stdio: "inherit" },
);

const GROUP_ICON = 14;
const ICON_IDS = [3, 32512]; // Wails' AppIconID, then IDI_APPLICATION; ascending, as the format wants
const file = new URL(`../${out}`, import.meta.url);
const b = readFileSync(file);
// The COFF section headers follow the 20-byte file header; find .rsrc, then walk its directory.
const header = Array.from({ length: b.readUInt16LE(2) }, (_, i) => 20 + i * 40).find((h) => b.toString("latin1", h, h + 5) === ".rsrc");
const base = b.readUInt32LE(header + 20);
const entries = (off) => {
  const count = b.readUInt16LE(base + off + 12) + b.readUInt16LE(base + off + 14);
  return Array.from({ length: count }, (_, i) => base + off + 16 + i * 8);
};
const type = entries(0).find((e) => b.readUInt32LE(e) === GROUP_ICON);
entries(b.readUInt32LE(type + 4) & 0x7fffffff).forEach((icon, i) => b.writeUInt32LE(ICON_IDS[i], icon));
writeFileSync(file, b);
console.log(`wrote ${out}`);
