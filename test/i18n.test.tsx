// Sessions in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel and its messages read it through api.i18n,
// and what it registers (the panel's title, the grid menu items and
// shortcuts) Safelight translates under the same keys. The session's folders
// keep their names in every language: they are folders on disk. Every locale
// file translates every key the extension shows.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { fakeApi, fakeDir, type Rig } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const FOLDERS = ["Capture", "Selects", "Output", "Trash"];

afterEach(() => {
  cleanup();
  deactivate();
});

async function flush() {
  for (let i = 0; i < 10; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
}

function setup(rig: Rig, open?: { folders: string[]; photos?: string[] }) {
  if (open) rig.openProject(open.folders, open.photos);
  activate(rig.api);
  const panel = rig.panels.find((p) => p.id === PANEL_ID)!;
  render(React.createElement(panel.component));
  return rig;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const idOf = (rig: Rig, relPath: string) => rig.catalog.getState().photos.find((p) => p.relPath === relPath)!.id;

async function newSession(name: string) {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
  fireEvent.click(button("New session…"));
  await flush();
}

/** Every key Sessions shows: what it registers, the panel with no project, a
 *  plain project and a session (a folder shown, and not), and every message
 *  making a session or moving photos can end with. */
async function shownKeys(): Promise<Set<string>> {
  const keys = new Set<string>([manifest.name]);
  const add = (rig: Rig) => rig.asked.forEach((k) => keys.add(k));

  const empty = setup(fakeApi());
  for (const p of empty.panels) keys.add(p.title);
  for (const m of empty.menu) if (typeof m.label === "string") keys.add(m.label);
  for (const k of empty.keys) keys.add(k.label);
  await newSession("");
  await newSession("a:b");
  const parent = fakeDir("Shoots", "studio");
  empty.pick.directory = parent;
  await newSession("Studio");
  parent.handle.getDirectoryHandle = async () => {
    throw new Error("denied");
  };
  await newSession("Other");
  add(empty);
  cleanup();
  deactivate();

  add(setup(fakeApi(), { folders: ["Raw"] }));
  cleanup();
  deactivate();

  // Empty Trash's tooltip names Windows' Recycle Bin there, the Trash elsewhere.
  Object.defineProperty(navigator, "platform", { value: "Win32", configurable: true });
  try {
    add(setup(fakeApi(), { folders: FOLDERS }));
  } finally {
    Reflect.deleteProperty(navigator, "platform");
  }
  cleanup();
  deactivate();

  const session = setup(fakeApi(), { folders: FOLDERS, photos: ["Capture/a.NEF", "Capture/b.NEF", "Selects/a.NEF", "Selects/b.NEF"] });
  fireEvent.click(button(/^Selects/));
  const sessions = session.menu.find((m) => m.id.endsWith("move-selects"))!;
  sessions.onClick([idOf(session, "Capture/a.NEF")]);
  await flush();
  sessions.onClick([idOf(session, "Capture/a.NEF"), idOf(session, "Capture/b.NEF")]);
  await flush();
  add(session);
  return keys;
}

describe("Sessions in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("draws the panel in the language in use, keeping the folders' names", () => {
    const fr = locale("fr");
    setup(fakeApi({ language: "fr", messages: fr }), { folders: FOLDERS });
    expect(screen.getByRole("button", { name: fr["Empty Trash"] })).toBeTruthy();
    expect(screen.getByRole("button", { name: fr["New session…"] })).toBeTruthy();
    expect((screen.getByLabelText(fr.Name) as HTMLInputElement).value).toMatch(/^Séance \d{4}-\d{2}-\d{2}$/);
    expect(screen.getByRole("list", { name: fr["Session folders"] }).textContent).toContain("Selects");
    expect(screen.queryByText("New session")).toBeNull();
  });

  it("says why a name can't be used in the language in use", async () => {
    const de = locale("de");
    setup(fakeApi({ language: "de", messages: de }));
    fireEvent.change(screen.getByLabelText(de.Name), { target: { value: "a:b" } });
    fireEvent.click(button(de["New session…"]));
    await flush();
    expect(screen.getByText(de["A folder can't be named that."])).toBeTruthy();
  });
});
