// Sessions, a Safelight extension (GPL-3.0-or-later).
//
// The entry point: Safelight imports dist/index.js and calls activate() once
// with the API, scoped to this extension.

import type { Role } from "./folders";
import { SessionPanel } from "./Panel";
import { initRuntime, React } from "./rt";
import type { SafelightAPI } from "./safelight";
import { EXTENSION_ID, createSessions, type Sessions } from "./session";

export const PANEL_ID = `${EXTENSION_ID}.panel`;

const MOVES: readonly { role: Role; label: string; combo: string }[] = [
  { role: "selects", label: "Move to Selects", combo: "Ctrl+J" },
  { role: "trash", label: "Move to session Trash", combo: "Ctrl+Delete" },
  { role: "capture", label: "Move to Capture", combo: "" },
];

let sessions: Sessions | null = null;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  const current = createSessions(host);
  sessions = current;
  host.registerPanel({
    id: PANEL_ID,
    title: "Session",
    component: () => <SessionPanel sessions={current} />,
    defaultDock: { module: "library", direction: "left", order: 4, width: 260, height: 320 },
    modules: ["library"],
  });
  for (const [i, move] of MOVES.entries()) {
    const id = `${EXTENSION_ID}.move-${move.role}`;
    host.registerGridMenuItem({
      id,
      label: move.label,
      order: 40 + i,
      enabled: (ids) => current.canMove(ids, move.role),
      onClick: (ids) => void current.move(ids, move.role),
    });
    host.registerKeybinding({
      id,
      label: move.label,
      category: "Library",
      defaultCombo: move.combo,
      handler: () => void current.move(host.catalog.targetIds(), move.role),
    });
  }
}

export function deactivate(): void {
  sessions?.dispose();
  sessions = null;
}
