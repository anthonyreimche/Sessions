// The session controller against the fake API: what it publishes, what the
// grid hides, moving photos between the session folders, emptying the Trash,
// and making a session.

import { afterEach, describe, expect, it } from "vitest";
import { initRuntime } from "../src/rt";
import { createSessions, FILTER_ID, VARIABLE, type Sessions } from "../src/session";
import { addCopy, fakeApi, fakeDir, type Rig } from "./support/fake-api";

const FOLDERS = ["Capture", "Selects", "Output", "Trash"];
const SESSION = { capture: "Capture", selects: "Selects", output: "Output", trash: "Trash" };

let sessions: Sessions | null = null;
afterEach(() => {
  sessions?.dispose();
  sessions = null;
});

function setup(): { rig: Rig; s: Sessions } {
  const rig = fakeApi();
  initRuntime(rig.api);
  const s = createSessions(rig.api);
  sessions = s;
  return { rig, s };
}

const idOf = (rig: Rig, relPath: string) => {
  const p = rig.catalog.getState().photos.find((q) => q.relPath === relPath && !q.copyOf);
  if (!p) throw new Error(`no photo at ${relPath}`);
  return p.id;
};
const folderOf = (rig: Rig, id: string) => rig.photo(id).folder;

describe("the sessions.folders variable", () => {
  it("names the open session's folders, and is null otherwise", () => {
    const { rig, s } = setup();
    expect(rig.variables.get(VARIABLE)).toBeNull();
    rig.openProject(FOLDERS);
    expect(rig.variables.get(VARIABLE)).toEqual(SESSION);
    expect(s.folders()).toEqual(SESSION);
    rig.openProject(["2026", "Raw"]);
    expect(rig.variables.get(VARIABLE)).toBeNull();
    rig.openProject(FOLDERS);
    rig.closeProject();
    expect(rig.variables.get(VARIABLE)).toBeNull();
  });

  it("goes back to null when the extension stops", () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS);
    s.dispose();
    sessions = null;
    expect(rig.variables.get(VARIABLE)).toBeNull();
  });
});

describe("the grid filter", () => {
  it("keeps Trash and Output out of the grid until one is shown", () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF", "Selects/b.NEF", "Trash/c.NEF", "Output/Web/d.jpg", "notes/e.jpg"]);
    const [a, b, c, d, e] = ["Capture/a.NEF", "Selects/b.NEF", "Trash/c.NEF", "Output/Web/d.jpg", "notes/e.jpg"].map((p) => idOf(rig, p));
    expect(rig.filters.get(FILTER_ID)?.reads).toEqual(["folder"]);
    expect(rig.visible()).toEqual([a, b, e]);
    s.showFolder("trash");
    expect(rig.ui.getState().activeFolder).toBe("Trash");
    expect(rig.visible()).toContain(c);
    s.showFolder("output");
    expect(rig.visible()).toContain(d);
    expect(rig.visible()).not.toContain(c);
  });

  it("passes every photo outside a session", () => {
    const { rig } = setup();
    rig.openProject(["Trash", "Output"], ["Trash/c.NEF", "Output/d.jpg"]);
    expect(rig.visible()).toHaveLength(2);
  });
});

describe("showFolder", () => {
  it("shows a session folder, and the whole project when it is clicked again", () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS);
    s.showFolder("selects");
    expect(rig.ui.getState().activeFolder).toBe("Selects");
    s.showFolder("selects");
    expect(rig.ui.getState().activeFolder).toBeNull();
  });
});

describe("move", () => {
  it("moves the photos into the folder, leaving those already there", async () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF", "Capture/2026-06-30/b.NEF", "Selects/c.NEF"]);
    const ids = ["Capture/a.NEF", "Capture/2026-06-30/b.NEF", "Selects/c.NEF"].map((p) => idOf(rig, p));
    expect(s.canMove(ids, "selects")).toBe(true);
    await s.move(ids, "selects");
    expect(ids.map((id) => folderOf(rig, id))).toEqual(["Selects", "Selects", "Selects"]);
    expect(s.canMove(ids, "selects")).toBe(false);
    expect(rig.notices).toEqual([]);
  });

  it("moves a virtual copy's original, which takes its copies along", async () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF"]);
    const a = idOf(rig, "Capture/a.NEF");
    const copy = addCopy(rig, a);
    expect(s.canMove([copy], "trash")).toBe(true);
    await s.move([copy], "trash");
    expect(folderOf(rig, a)).toBe("Trash");
    expect(folderOf(rig, copy)).toBe("Trash");
  });

  it("says which photos stayed because their name is taken there", async () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF", "Capture/b.NEF", "Selects/a.NEF"]);
    const [a, b] = ["Capture/a.NEF", "Capture/b.NEF"].map((p) => idOf(rig, p));
    await s.move([a, b], "selects");
    expect(folderOf(rig, a)).toBe("Capture");
    expect(folderOf(rig, b)).toBe("Selects");
    expect(rig.notices).toEqual([
      { message: "1 photo stayed where it was: Selects already has a photo named a.NEF.", tone: "warning" },
    ]);
  });

  it("does nothing outside a session", async () => {
    const { rig, s } = setup();
    rig.openProject(["Raw"], ["Raw/a.NEF"]);
    const a = idOf(rig, "Raw/a.NEF");
    expect(s.canMove([a], "selects")).toBe(false);
    await s.move([a], "selects");
    expect(folderOf(rig, a)).toBe("Raw");
  });
});

describe("emptyTrash", () => {
  it("sends the photos in Trash, and only those, to the Recycle Bin", async () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF", "Trash/b.NEF", "Trash/old/c.NEF"]);
    const [b, c] = ["Trash/b.NEF", "Trash/old/c.NEF"].map((p) => idOf(rig, p));
    addCopy(rig, b);
    expect(s.trashCount()).toBe(3);
    await s.emptyTrash();
    expect(rig.trashed).toEqual([[b, c]]);
    expect(s.trashCount()).toBe(0);
  });

  it("asks nothing when Trash is empty", async () => {
    const { rig, s } = setup();
    rig.openProject(FOLDERS, ["Capture/a.NEF"]);
    await s.emptyTrash();
    expect(rig.trashed).toEqual([]);
  });
});

describe("create", () => {
  it("refuses a bad name before asking for a folder", async () => {
    const { rig, s } = setup();
    rig.pick.directory = fakeDir("Shoots");
    expect(await s.create("a/b")).toBe("A folder can't be named that.");
    expect(rig.opened).toEqual([]);
  });

  it("makes nothing when the folder picker is cancelled", async () => {
    const { rig, s } = setup();
    expect(await s.create("Studio")).toBeNull();
    expect(rig.opened).toEqual([]);
  });

  it("refuses a name already in the chosen folder, in any case", async () => {
    const { rig, s } = setup();
    const parent = fakeDir("Shoots", "studio");
    rig.pick.directory = parent;
    expect(await s.create("Studio")).toBe("Shoots already has a folder named studio.");
    expect([...parent.children.get("studio")!.children.keys()]).toEqual([]);
    expect(rig.opened).toEqual([]);
  });

  it("makes the session folder with its four folders and opens it", async () => {
    const { rig, s } = setup();
    const parent = fakeDir("Shoots");
    rig.pick.directory = parent;
    expect(await s.create("  2026-06-30 Studio ")).toBeNull();
    const made = parent.children.get("2026-06-30 Studio");
    expect([...made!.children.keys()]).toEqual(FOLDERS);
    expect(rig.opened).toEqual([made!.handle]);
  });
});

describe("makeSession", () => {
  it("adds the folders the project lacks, moving nothing", async () => {
    const { rig, s } = setup();
    rig.openProject(["selects", "Raw"], ["Raw/a.NEF"]);
    expect(s.folders()).toBeNull();
    await s.makeSession();
    expect(rig.api.stores.useProjectStore.getState().tree?.children.map((c) => c.name).sort()).toEqual(
      ["Capture", "Output", "Raw", "Trash", "selects"].sort(),
    );
    expect(s.folders()).toEqual({ ...SESSION, selects: "selects" });
    expect(folderOf(rig, idOf(rig, "Raw/a.NEF"))).toBe("Raw");
  });
});
