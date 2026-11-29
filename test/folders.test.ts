// The folder rules: what makes a project a session, which folder a photo is
// in, what the grid hides, and which names a new session can take.

import { describe, expect, it } from "vitest";
import { hiddenInGrid, missingFolders, roleOf, sessionFolders, sessionNameProblem, within } from "../src/folders";
import type { FolderNode } from "../src/safelight";

function tree(...names: string[]): FolderNode {
  return {
    name: "Shoot",
    path: "",
    count: 0,
    children: names.map((name) => ({ name, path: name, count: 0, children: [] })),
  };
}

const SESSION = { capture: "Capture", selects: "Selects", output: "Output", trash: "Trash" };

describe("sessionFolders", () => {
  it("is null without a project, or without Capture and Selects at the root", () => {
    expect(sessionFolders(null)).toBeNull();
    expect(sessionFolders(tree())).toBeNull();
    expect(sessionFolders(tree("Capture", "Output", "Trash"))).toBeNull();
    expect(sessionFolders(tree("Selects"))).toBeNull();
  });

  it("names the four folders of a session", () => {
    expect(sessionFolders(tree("Capture", "Selects", "Output", "Trash"))).toEqual(SESSION);
  });

  it("uses the names as they are on disk, in any case", () => {
    expect(sessionFolders(tree("capture", "SELECTS", "output", "trash"))).toEqual({
      capture: "capture",
      selects: "SELECTS",
      output: "output",
      trash: "trash",
    });
  });

  it("gives the usual name for an Output or Trash not made yet", () => {
    expect(sessionFolders(tree("Capture", "Selects"))).toEqual(SESSION);
  });

  it("looks only at the root", () => {
    const nested: FolderNode = {
      name: "Shoot",
      path: "",
      count: 0,
      children: [{ name: "Day 1", path: "Day 1", count: 0, children: tree("Capture", "Selects").children }],
    };
    expect(sessionFolders(nested)).toBeNull();
  });
});

describe("missingFolders", () => {
  it("lists the session folders a project lacks, in order", () => {
    expect(missingFolders(null)).toEqual(["Capture", "Selects", "Output", "Trash"]);
    expect(missingFolders(tree("selects", "Raw"))).toEqual(["Capture", "Output", "Trash"]);
    expect(missingFolders(tree("Capture", "Selects", "Output", "Trash"))).toEqual([]);
  });
});

describe("within and roleOf", () => {
  it("counts a folder and the folders inside it", () => {
    expect(within("Capture", "Capture")).toBe(true);
    expect(within("Capture/2026-06-30", "Capture")).toBe(true);
    expect(within("Capture old", "Capture")).toBe(false);
    expect(within("", "Capture")).toBe(false);
  });

  it("says which session folder a photo's folder is in", () => {
    expect(roleOf("Capture/2026-06-30", SESSION)).toBe("capture");
    expect(roleOf("Selects", SESSION)).toBe("selects");
    expect(roleOf("Trash", SESSION)).toBe("trash");
    expect(roleOf("", SESSION)).toBeNull();
    expect(roleOf("Notes", SESSION)).toBeNull();
  });
});

describe("hiddenInGrid", () => {
  it("hides nothing outside a session", () => {
    expect(hiddenInGrid("Trash", null, null)).toBe(false);
  });

  it("hides Trash and Output, and what is inside them, until one is opened", () => {
    for (const active of [null, "", "Capture"]) {
      expect(hiddenInGrid("Trash", SESSION, active)).toBe(true);
      expect(hiddenInGrid("Output/Web", SESSION, active)).toBe(true);
      expect(hiddenInGrid("Capture", SESSION, active)).toBe(false);
      expect(hiddenInGrid("Selects", SESSION, active)).toBe(false);
      expect(hiddenInGrid("", SESSION, active)).toBe(false);
    }
    expect(hiddenInGrid("Trash", SESSION, "Trash")).toBe(false);
    expect(hiddenInGrid("Output/Web", SESSION, "Output")).toBe(false);
    expect(hiddenInGrid("Output/Web", SESSION, "Output/Web")).toBe(false);
    expect(hiddenInGrid("Output", SESSION, "Trash")).toBe(true);
  });
});

describe("sessionNameProblem", () => {
  it("takes a plain folder name", () => {
    expect(sessionNameProblem("2026-06-30 Studio")).toBeNull();
  });

  it("refuses an empty name, separators, and what Windows can't name a folder", () => {
    expect(sessionNameProblem("   ")).toBe("Give the session a name.");
    for (const bad of ["a/b", "a\\b", "..", ".", "a:b", "a*b", "a?b", 'a"b', "a<b", "a>b", "a|b", "name.", "CON", "lpt1"]) {
      expect(sessionNameProblem(bad), bad).toBe("A folder can't be named that.");
    }
  });
});
