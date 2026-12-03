// The Session panel and what activate() registers, against the fake API.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { SessionPanel } from "../src/Panel";
import { initRuntime } from "../src/rt";
import { createSessions } from "../src/session";
import { fakeApi, fakeDir, type Rig } from "./support/fake-api";

const FOLDERS = ["Capture", "Selects", "Output", "Trash"];

afterEach(() => {
  cleanup();
  deactivate();
});

async function flush() {
  for (let i = 0; i < 10; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
}

function setup(open?: { folders: string[]; photos?: string[] }) {
  const rig = fakeApi();
  if (open) rig.openProject(open.folders, open.photos);
  activate(rig.api);
  const panel = rig.panels.find((p) => p.id === PANEL_ID)!;
  render(React.createElement(panel.component));
  return rig;
}

const idOf = (rig: Rig, relPath: string) => rig.catalog.getState().photos.find((p) => p.relPath === relPath)!.id;
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const row = (folder: string) => {
  const found = button(new RegExp(`^${folder}`)).closest<HTMLElement>("[data-kit='ListRow']");
  if (!found) throw new Error(`no ${folder} list row`);
  return found;
};

describe("SessionPanel", () => {
  it("offers a new session, named for today, with no project open", () => {
    setup();
    const name = screen.getByLabelText("Name") as HTMLInputElement;
    expect(name.value).toMatch(/^Session \d{4}-\d{2}-\d{2}$/);
    expect(button("New session…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make this a session" })).toBeNull();
  });

  it("says why a name can't be used", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "a:b" } });
    fireEvent.click(button("New session…"));
    await flush();
    expect(screen.getByText("A folder can't be named that.")).toBeTruthy();
  });

  it("says the problem in the kit's secondary text, so Larger text reaches it", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "a:b" } });
    fireEvent.click(button("New session…"));
    await flush();
    const line = screen.getByText("A folder can't be named that.");
    expect(line.getAttribute("data-kit")).toBe("Text");
    expect(line.getAttribute("data-tone")).toBe("secondary");
    expect(line.getAttribute("style")).toBeNull();
  });

  it("makes and opens a session in the folder picked", async () => {
    const rig = setup();
    const parent = fakeDir("Shoots");
    rig.pick.directory = parent;
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Studio" } });
    fireEvent.click(button("New session…"));
    await flush();
    expect(rig.opened).toEqual([parent.children.get("Studio")!.handle]);
  });

  it("turns the open project into a session", async () => {
    const rig = setup({ folders: ["Raw"], photos: ["Raw/a.NEF"] });
    fireEvent.click(button("Make this a session"));
    await flush();
    expect(rig.api.stores.useProjectStore.getState().tree?.children.map((c) => c.name)).toEqual(["Raw", ...FOLDERS]);
    expect(button(/^Capture/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make this a session" })).toBeNull();
  });

  it("lists the session's folders with their photo counts, and shows one in the grid", async () => {
    const rig = setup({ folders: FOLDERS, photos: ["Capture/a.NEF", "Capture/day 2/b.NEF", "Selects/c.NEF"] });
    expect(button(/^Capture/).textContent).toBe("Capture2");
    expect(button(/^Selects/).textContent).toBe("Selects1");
    expect(button(/^Trash/).textContent).toBe("Trash0");
    fireEvent.click(button(/^Selects/));
    expect(rig.ui.getState().activeFolder).toBe("Selects");
    expect(row("Selects").dataset.selected).toBe("true");
    expect(row("Capture").dataset.selected).toBe("false");
    fireEvent.click(button(/^Selects/));
    expect(rig.ui.getState().activeFolder).toBeNull();
    expect(row("Selects").dataset.selected).toBe("false");
  });

  it("draws the folders as core list rows, the folder as the label and its count as the detail", () => {
    setup({ folders: FOLDERS, photos: ["Capture/a.NEF"] });
    const list = screen.getByRole("list", { name: "Session folders" });
    expect(list.dataset.kit).toBe("List");
    const rows = [...list.querySelectorAll<HTMLElement>("[data-kit='ListRow']")];
    expect(rows.map((r) => r.querySelector("[data-part='label']")?.textContent)).toEqual(FOLDERS);
    expect(rows.map((r) => r.querySelector("[data-part='detail']")?.textContent)).toEqual(["1", "0", "0", "0"]);
    expect(list.querySelector("[data-variant]")).toBeNull();
  });

  it("empties the Trash once it holds photos", async () => {
    const rig = setup({ folders: FOLDERS, photos: ["Capture/a.NEF"] });
    expect(button("Empty Trash").disabled).toBe(true);
    const a = idOf(rig, "Capture/a.NEF");
    await act(() => rig.api.project.movePhotos([a], "Trash"));
    expect(button(/^Trash/).textContent).toBe("Trash1");
    fireEvent.click(button("Empty Trash"));
    await flush();
    expect(rig.trashed).toEqual([[a]]);
    expect(button("Empty Trash").disabled).toBe(true);
  });

  it("can't empty the Trash where files can't be trashed", () => {
    const rig = fakeApi();
    rig.trashAnswer.available = false;
    rig.openProject(FOLDERS, ["Trash/a.NEF"]);
    initRuntime(rig.api);
    render(<SessionPanel sessions={createSessions(rig.api)} />);
    expect(button("Empty Trash").disabled).toBe(true);
  });
});

describe("activate", () => {
  it("adds the moves to the grid menu and the shortcuts", async () => {
    const rig = setup({ folders: FOLDERS, photos: ["Capture/a.NEF", "Capture/b.NEF"] });
    expect(rig.keys.map((k) => [k.label, k.defaultCombo, k.category])).toEqual([
      ["Move to Selects", "Ctrl+J", "Library"],
      ["Move to session Trash", "Ctrl+Delete", "Library"],
      ["Move to Capture", "", "Library"],
    ]);
    expect(rig.menu.map((m) => m.label)).toEqual(["Move to Selects", "Move to session Trash", "Move to Capture"]);

    const [a, b] = ["Capture/a.NEF", "Capture/b.NEF"].map((p) => idOf(rig, p));
    const [toSelects, toTrash, toCapture] = rig.menu;
    expect(toSelects.enabled?.([a])).toBe(true);
    expect(toCapture.enabled?.([a])).toBe(false);
    toSelects.onClick([a]);
    await flush();
    expect(rig.photo(a).folder).toBe("Selects");

    rig.select([b]);
    rig.keys[1].handler();
    await flush();
    expect(rig.photo(b).folder).toBe("Trash");
    expect(toTrash.enabled?.([b])).toBe(false);
  });
});
