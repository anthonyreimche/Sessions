// Sessions, a Safelight extension (GPL-3.0-or-later).
//
// The folder rules. A project is a session when its root holds a Capture and a
// Selects folder; Output and Trash are made when first used.

import type { FolderNode } from "./safelight";

export type Role = "capture" | "selects" | "output" | "trash";

export const ROLES: readonly Role[] = ["capture", "selects", "output", "trash"];

export const DEFAULT_NAMES: Readonly<Record<Role, string>> = {
  capture: "Capture",
  selects: "Selects",
  output: "Output",
  trash: "Trash",
};

/** Each session folder's path, relative to the project root. */
export type SessionFolders = Record<Role, string>;

const HIDDEN_ROLES: readonly Role[] = ["output", "trash"];

function rootNames(tree: FolderNode | null): Map<string, string> {
  return new Map((tree?.children ?? []).map((c) => [c.name.toLowerCase(), c.name]));
}

export function sessionFolders(tree: FolderNode | null): SessionFolders | null {
  const names = rootNames(tree);
  if (!names.has("capture") || !names.has("selects")) return null;
  const folders = {} as SessionFolders;
  for (const role of ROLES) folders[role] = names.get(DEFAULT_NAMES[role].toLowerCase()) ?? DEFAULT_NAMES[role];
  return folders;
}

export function missingFolders(tree: FolderNode | null): string[] {
  const names = rootNames(tree);
  return ROLES.map((r) => DEFAULT_NAMES[r]).filter((name) => !names.has(name.toLowerCase()));
}

export function within(folder: string, rel: string): boolean {
  return folder === rel || folder.startsWith(`${rel}/`);
}

export function roleOf(folder: string, folders: SessionFolders): Role | null {
  return ROLES.find((role) => within(folder, folders[role])) ?? null;
}

/** Trash and Output stay out of the grid until one of them is the folder shown. */
export function hiddenInGrid(folder: string, folders: SessionFolders | null, active: string | null): boolean {
  if (!folders) return false;
  const role = roleOf(folder, folders);
  if (!role || !HIDDEN_ROLES.includes(role)) return false;
  return active === null || !within(active, folders[role]);
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

/** Why `name` can't name a session, in the words `t` gives (English without
 *  one), or null when it can. */
export function sessionNameProblem(name: string, t: (key: string) => string = (key) => key): string | null {
  const trimmed = name.trim();
  if (!trimmed) return t("Give the session a name.");
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(trimmed) || trimmed.endsWith(".") || RESERVED.test(trimmed)) {
    return t("A folder can't be named that.");
  }
  return null;
}
