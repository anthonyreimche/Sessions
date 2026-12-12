// Sessions, a Safelight extension (GPL-3.0-or-later).
//
// The session controller: follows the open project, tells other extensions
// where its folders are (sessions.folders), keeps Trash and Output out of the
// grid, and moves photos between the folders.

import {
  DEFAULT_NAMES,
  ROLES,
  hiddenInGrid,
  missingFolders,
  sessionFolders,
  sessionNameProblem,
  within,
  type Role,
  type SessionFolders,
} from "./folders";
import type { CatalogPhoto, SafelightAPI } from "./safelight";

export const EXTENSION_ID = "sessions";
export const VARIABLE = "sessions.folders";
export const FILTER_ID = "sessions.hide-trash-output";
const PICKER_ID = "sessions.parent";

const VARIABLE_DESCRIPTION =
  "The open session's Capture, Selects, Output and Trash folders, as paths relative to the project root; null when the open project isn't a session.";

export interface Sessions {
  folders(): SessionFolders | null;
  canMove(ids: string[], role: Role): boolean;
  move(ids: string[], role: Role): Promise<void>;
  showFolder(role: Role): void;
  trashCount(): number;
  emptyTrash(): Promise<void>;
  /** Make a session folder where the person picks and open it. Resolves with
   *  why it couldn't, or null (made, or the picker was cancelled). */
  create(name: string): Promise<string | null>;
  makeSession(): Promise<void>;
  dispose(): void;
}

export function createSessions(api: SafelightAPI): Sessions {
  const { useCatalogStore, useProjectStore, useUIStore } = api.stores;
  const folders = () => sessionFolders(useProjectStore.getState().tree);

  api.variables.register<SessionFolders | null>(VARIABLE, { initial: null, description: VARIABLE_DESCRIPTION });
  let published = "null";
  let filterKey = "";

  const sync = () => {
    const current = folders();
    const json = JSON.stringify(current);
    if (json !== published) {
      published = json;
      api.variables.update<SessionFolders | null>(VARIABLE, () => current);
    }
    const active = current ? useUIStore.getState().activeFolder : null;
    const key = JSON.stringify([current, active]);
    if (key === filterKey) return;
    filterKey = key;
    api.registerGridFilter({
      id: FILTER_ID,
      reads: ["folder"],
      test: (photo) => !hiddenInGrid(photo.folder, current, active),
    });
  };

  /** The photos `ids` move as: a virtual copy moves with its original. */
  const originals = (ids: string[]): CatalogPhoto[] => {
    const all = useCatalogStore.getState().photos;
    const byId = new Map(all.map((p) => [p.id, p]));
    const wanted = new Set(ids.map((id) => byId.get(id)?.copyOf ?? id));
    return all.filter((p) => wanted.has(p.id) && !p.copyOf);
  };

  const toMove = (ids: string[], role: Role): CatalogPhoto[] => {
    const current = folders();
    if (!current) return [];
    return originals(ids).filter((p) => !within(p.folder, current[role]));
  };

  const inTrash = (): CatalogPhoto[] => {
    const current = folders();
    if (!current) return [];
    return useCatalogStore.getState().photos.filter((p) => within(p.folder, current.trash));
  };

  const unsubscribe = [useProjectStore.subscribe(sync), useUIStore.subscribe(sync)];
  sync();

  return {
    folders,
    canMove: (ids, role) => toMove(ids, role).length > 0,

    async move(ids, role) {
      const current = folders();
      const moving = toMove(ids, role);
      if (!current || moving.length === 0) return;
      const dest = current[role];
      await api.project.movePhotos(
        moving.map((p) => p.id),
        dest,
      );
      const now = new Map(useCatalogStore.getState().photos.map((p) => [p.id, p]));
      const stayed = moving.filter((p) => {
        const after = now.get(p.id);
        return after !== undefined && !within(after.folder, dest);
      });
      if (stayed.length === 0) return;
      const message =
        stayed.length === 1
          ? api.i18n.t("1 photo stayed where it was: {folder} already has a photo named {name}.", {
              folder: dest,
              name: stayed[0].filename,
            })
          : api.i18n.t("{count} photos stayed where they were: {folder} already has photos of the same names.", {
              count: stayed.length,
              folder: dest,
            });
      api.ui.notify({ message, tone: "warning" });
    },

    showFolder(role) {
      const current = folders();
      if (!current) return;
      const { activeFolder, setActiveFolder } = useUIStore.getState();
      setActiveFolder(activeFolder === current[role] ? null : current[role]);
    },

    trashCount: () => inTrash().length,

    async emptyTrash() {
      const ids = inTrash()
        .filter((p) => !p.copyOf)
        .map((p) => p.id);
      if (ids.length > 0) await api.project.trashPhotos(ids);
    },

    async create(name) {
      const problem = sessionNameProblem(name, (key) => api.i18n.t(key));
      if (problem) return problem;
      const clean = name.trim();
      const parent = await api.project.pickDirectory(PICKER_ID);
      if (!parent) return null;
      try {
        for await (const key of parent.keys()) {
          if (key.toLowerCase() === clean.toLowerCase()) return api.i18n.t("{parent} already has a folder named {name}.", { parent: parent.name, name: key });
        }
        const dir = await parent.getDirectoryHandle(clean, { create: true });
        for (const role of ROLES) await dir.getDirectoryHandle(DEFAULT_NAMES[role], { create: true });
        await useProjectStore.getState().openProject(dir);
        return null;
      } catch (e) {
        console.error("[sessions] couldn't make the session folder:", e);
        return api.i18n.t("Couldn't make {name} in {parent}.", { name: clean, parent: parent.name });
      }
    },

    async makeSession() {
      for (const name of missingFolders(useProjectStore.getState().tree)) await api.project.createFolder("", name);
    },

    dispose() {
      for (const off of unsubscribe) off();
      if (published !== "null") api.variables.update<SessionFolders | null>(VARIABLE, () => null);
    },
  };
}
