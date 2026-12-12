// A stand-in Safelight API for unit tests, over real React and zustand. It has
// only what this extension uses: reading any other member throws, naming it.
// The project is a set of folders and photos; moving, making folders and
// trashing change them the way core does.

import * as React from "react";
import { create } from "zustand";
import type {
  ButtonProps,
  CatalogPhoto,
  FieldProps,
  FolderNode,
  GridFilterContribution,
  GridMenuItemContribution,
  KeyActionContribution,
  ListProps,
  ListRowProps,
  NoticeOptions,
  PanelContribution,
  RowProps,
  SafelightAPI,
  SectionProps,
  StackProps,
  TextInputProps,
  TextProps,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/session";

export interface Notice {
  message: string;
  tone?: string;
}

/** A folder on disk the pickers can hand out: its subfolders by name. */
export interface FakeDir {
  name: string;
  children: Map<string, FakeDir>;
  handle: FileSystemDirectoryHandle;
}

export function fakeDir(name: string, ...subfolders: string[]): FakeDir {
  const dir: FakeDir = { name, children: new Map(), handle: null as unknown as FileSystemDirectoryHandle };
  dir.handle = {
    kind: "directory",
    name,
    async *keys() {
      yield* dir.children.keys();
    },
    async getDirectoryHandle(child: string, opts?: { create?: boolean }) {
      let found = dir.children.get(child);
      if (!found) {
        if (!opts?.create) throw new DOMException(`${child} not found`, "NotFoundError");
        found = fakeDir(child);
        dir.children.set(child, found);
      }
      return found.handle;
    },
  } as unknown as FileSystemDirectoryHandle;
  for (const s of subfolders) dir.children.set(s, fakeDir(s));
  return dir;
}

export interface Rig {
  api: SafelightAPI;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
  panels: PanelContribution[];
  menu: GridMenuItemContribution[];
  keys: KeyActionContribution[];
  filters: Map<string, GridFilterContribution>;
  notices: Notice[];
  variables: Map<string, unknown>;
  /** Ids handed to trashPhotos, one entry per call. */
  trashed: string[][];
  /** What trashPhotos' confirmation answers. */
  trashAnswer: { confirm: boolean; available: boolean };
  /** What the folder picker answers next. */
  pick: { directory: FakeDir | null };
  opened: FileSystemDirectoryHandle[];
  catalog: SafelightAPI["stores"]["useCatalogStore"];
  ui: SafelightAPI["stores"]["useUIStore"];
  /** Open a project of these root folders and photos ("Capture/a.NEF"). */
  openProject(folders: string[], photos?: string[]): void;
  closeProject(): void;
  select(ids: string[]): void;
  photo(id: string): CatalogPhoto;
  /** The grid as the registered filters leave it: the ids shown. */
  visible(): string[];
}

let nextId = 0;

function photoAt(path: string, copyOf?: string): CatalogPhoto {
  const slash = path.lastIndexOf("/");
  return {
    id: `p${++nextId}`,
    filename: path.slice(slash + 1),
    folder: slash < 0 ? "" : path.slice(0, slash),
    relPath: path,
    ...(copyOf ? { copyOf } : {}),
  } as unknown as CatalogPhoto;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

export function fakeApi({ language = "en", messages = {} as Readonly<Record<string, string>> } = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const panels: PanelContribution[] = [];
  const menu: GridMenuItemContribution[] = [];
  const keys: KeyActionContribution[] = [];
  const filters = new Map<string, GridFilterContribution>();
  const notices: Notice[] = [];
  const variables = new Map<string, unknown>();
  const variableListeners = new Map<string, Set<(s: { value: unknown }) => void>>();
  const trashed: string[][] = [];
  const trashAnswer = { confirm: true, available: true };
  const pick: Rig["pick"] = { directory: null };
  const opened: FileSystemDirectoryHandle[] = [];
  let folderPaths: string[] = [];

  const catalog = create<{ photos: CatalogPhoto[]; selectedIds: Set<string> }>()(() => ({
    photos: [],
    selectedIds: new Set(),
  }));
  const ui = create<{ activeFolder: string | null; setActiveFolder: (path: string | null) => void }>()((set) => ({
    activeFolder: null,
    setActiveFolder: (activeFolder) => set({ activeFolder }),
  }));

  const buildTree = (): FolderNode => {
    const node = (path: string): FolderNode => ({
      name: path.slice(path.lastIndexOf("/") + 1),
      path,
      count: catalog.getState().photos.filter((p) => p.folder === path).length,
      children: folderPaths
        .filter((f) => f.slice(0, Math.max(0, f.lastIndexOf("/"))) === path && f !== path)
        .map(node),
    });
    return { ...node(""), name: "Shoot" };
  };
  const projectStore = create<{
    root: FileSystemDirectoryHandle | null;
    name: string;
    tree: FolderNode | null;
    openProject: (handle: FileSystemDirectoryHandle) => Promise<void>;
  }>()(() => ({
    root: null,
    name: "",
    tree: null,
    openProject: async (handle) => void opened.push(handle),
  }));
  const refreshTree = () => projectStore.setState({ tree: buildTree() });
  const addFolder = (path: string) => {
    if (!folderPaths.includes(path)) folderPaths = [...folderPaths, path];
  };

  const movePhotos = async (ids: string[], destRel: string) => {
    addFolder(destRel);
    const idSet = new Set(ids);
    const photos = catalog.getState().photos;
    const moved = new Map<string, CatalogPhoto>();
    for (const p of photos) {
      if (!idSet.has(p.id) || p.copyOf || p.folder === destRel) continue;
      if (photos.some((q) => q.folder === destRel && q.filename === p.filename && !q.copyOf)) continue;
      moved.set(p.id, { ...p, folder: destRel, relPath: `${destRel}/${p.filename}` });
    }
    catalog.setState({
      photos: photos.map((p) => moved.get(p.id) ?? (p.copyOf && moved.has(p.copyOf) ? { ...p, folder: destRel } : p)),
    });
    refreshTree();
  };

  const trashPhotos = async (ids: string[]) => {
    if (!trashAnswer.available || !trashAnswer.confirm) return null;
    trashed.push(ids);
    const gone = new Set(ids);
    catalog.setState((s) => ({ photos: s.photos.filter((p) => !gone.has(p.id) && !(p.copyOf && gone.has(p.copyOf))) }));
    refreshTree();
    return { deleted: ids.length, skippedCopies: 0, failed: [] };
  };

  const notify = (notice: string | NoticeOptions) => {
    notices.push(typeof notice === "string" ? { message: notice } : notice);
    return { update: () => {}, close: () => {} };
  };

  const el = React.createElement;
  const Button = ({ variant, size: _s, active, full: _f, children, ...rest }: ButtonProps) =>
    el("button", { ...rest, "data-variant": variant, "aria-pressed": active }, children);
  const TextInput = ({ value, onChange, ...rest }: TextInputProps) =>
    el("input", { ...rest, value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) });
  const Field = ({ label, children }: FieldProps) => el("label", null, label, children);
  const Section = ({ title, right, children }: SectionProps) =>
    el("section", { "aria-label": typeof title === "string" ? title : undefined }, el("h3", null, title), right, children);
  const Text = ({ tone = "primary", size = "sm", children }: TextProps) =>
    el("span", { "data-kit": "Text", "data-tone": tone, "data-size": size }, children);
  const Row = ({ children }: RowProps) => el("div", null, children);
  const Stack = ({ children, style }: StackProps) => el("div", { style }, children);
  const List = ({ children, ariaLabel }: ListProps) => el("ol", { "data-kit": "List", "aria-label": ariaLabel }, children);
  const ListRow = ({ label, detail, selected = false, type = "button", ...rest }: ListRowProps) =>
    el(
      "li",
      { "data-kit": "ListRow", "data-selected": String(selected) },
      el("button", { ...rest, type }, el("span", { "data-part": "label" }, label), el("span", { "data-part": "detail" }, detail)),
    );

  const members = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerGridMenuItem: (c: GridMenuItemContribution) => void menu.push(c),
    registerKeybinding: (c: KeyActionContribution) => void keys.push(c),
    registerGridFilter: (c: GridFilterContribution) => void filters.set(c.id, c),
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    stores: { useCatalogStore: catalog, useProjectStore: projectStore, useUIStore: ui },
    catalog: {
      targetIds: () => [...catalog.getState().selectedIds],
    },
    project: {
      movePhotos,
      createFolder: async (parentRel: string, name: string) => {
        const path = parentRel ? `${parentRel}/${name}` : name;
        addFolder(path);
        refreshTree();
        return path;
      },
      pickDirectory: async () => pick.directory?.handle ?? null,
      trashPhotos,
      canTrashPhotos: () => trashAnswer.available,
    },
    variables: {
      register: (name: string, init: { initial: unknown }) => {
        if (!variables.has(name)) variables.set(name, init.initial);
        return { name, value: variables.get(name) };
      },
      update: (name: string, fn: (current: unknown) => unknown) => {
        if (!variables.has(name)) return { ok: false, reason: "unregistered" };
        const value = fn(variables.get(name));
        variables.set(name, value);
        for (const l of variableListeners.get(name) ?? []) l({ value });
        return { ok: true };
      },
      subscribe: (name: string, listener: (s: { value: unknown }) => void) => {
        const set = variableListeners.get(name) ?? new Set();
        variableListeners.set(name, set);
        set.add(listener);
        if (variables.has(name)) listener({ value: variables.get(name) });
        return () => void set.delete(listener);
      },
    },
    ui: {
      notify,
      Button,
      List,
      ListRow,
      TextInput,
      Field,
      Section,
      Row,
      Stack,
      Text,
      tokens: { textMuted: "var(--color-text-muted)", textSecondary: "var(--color-text-secondary)", danger: "var(--color-danger)" },
    },
  };

  const strict = <T extends object>(target: T, path: string): T =>
    new Proxy(target, {
      get(t, key, receiver) {
        if (typeof key === "symbol" || key in t) {
          const value = Reflect.get(t, key, receiver);
          const plain = value && typeof value === "object" && !React.isValidElement(value) && key !== "react" && !Array.isArray(value);
          return plain ? strict(value as object, `${path}.${String(key)}`) : value;
        }
        if (key === "then") return undefined;
        throw new Error(`fake API has no ${path}.${key}`);
      },
    });

  return {
    api: strict(members, "api") as unknown as SafelightAPI,
    asked,
    panels,
    menu,
    keys,
    filters,
    notices,
    variables,
    trashed,
    trashAnswer,
    pick,
    opened,
    catalog: catalog as unknown as Rig["catalog"],
    ui: ui as unknown as Rig["ui"],
    openProject(folders, photos = []) {
      folderPaths = [];
      const made = photos.map((path) => photoAt(path));
      for (const f of folders) addFolder(f);
      for (const p of made) if (p.folder) addFolder(p.folder);
      catalog.setState({ photos: made, selectedIds: new Set() });
      ui.setState({ activeFolder: null });
      projectStore.setState({ root: fakeDir("Shoot").handle, name: "Shoot", tree: buildTree() });
    },
    closeProject() {
      folderPaths = [];
      catalog.setState({ photos: [], selectedIds: new Set() });
      projectStore.setState({ root: null, name: "", tree: null });
    },
    select(ids) {
      catalog.setState({ selectedIds: new Set(ids) });
    },
    photo(id) {
      const p = catalog.getState().photos.find((q) => q.id === id);
      if (!p) throw new Error(`no photo ${id}`);
      return p;
    },
    visible() {
      return catalog
        .getState()
        .photos.filter((p) => [...filters.values()].every((f) => f.test(p)))
        .map((p) => p.id);
    },
  };
}

/** Add a virtual copy of `master` to the open project. */
export function addCopy(rig: Rig, master: string): string {
  const m = rig.photo(master);
  const copy = { ...photoAt(m.relPath, master) };
  rig.catalog.setState((s) => ({ photos: [...s.photos, copy] }));
  return copy.id;
}
