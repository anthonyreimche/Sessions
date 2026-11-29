// Sessions, a Safelight extension (GPL-3.0-or-later).
//
// The Session panel: the session's folders and their photos, emptying the
// Trash, and making a session.

import { ROLES, sessionFolders, within } from "./folders";
import { api, React } from "./rt";
import type { Sessions } from "./session";

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Session ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const binName = () => (/^win/i.test(navigator.platform) ? "Recycle Bin" : "Trash");

export function SessionPanel({ sessions }: { sessions: Sessions }) {
  const { Button, TextInput, Field, Section, Stack, tokens } = api.ui;
  const { useCatalogStore, useProjectStore, useUIStore } = api.stores;
  const tree = useProjectStore((s) => s.tree);
  const open = useProjectStore((s) => s.root !== null);
  const photos = useCatalogStore((s) => s.photos);
  const active = useUIStore((s) => s.activeFolder);
  const [name, setName] = React.useState(today);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const folders = sessionFolders(tree);
  const count = (rel: string) => photos.filter((p) => within(p.folder, rel)).length;

  const run = async (task: () => Promise<string | null | void>) => {
    setBusy(true);
    setProblem(null);
    try {
      setProblem((await task()) ?? null);
    } finally {
      setBusy(false);
    }
  };

  const trashCount = folders ? count(folders.trash) : 0;

  return (
    <div style={{ padding: 12 }}>
      <Stack gap={12}>
        {folders && (
          <Section
            title="Session"
            right={
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || trashCount === 0 || !api.project.canTrashPhotos()}
                onClick={() => void run(() => sessions.emptyTrash())}
                title={`Send the photos in ${folders.trash} to the ${binName()}`}
              >
                Empty Trash
              </Button>
            }
          >
            <Stack gap={4}>
              {ROLES.map((role) => {
                const rel = folders[role];
                return (
                  <Button
                    key={role}
                    variant="ghost"
                    size="sm"
                    full
                    active={active === rel}
                    onClick={() => sessions.showFolder(role)}
                    title={active === rel ? "Show the whole session" : `Show only ${rel} in the grid`}
                    style={{ justifyContent: "space-between" }}
                  >
                    <span>{rel}</span>
                    <span style={{ color: tokens.textMuted }}>{count(rel).toLocaleString()}</span>
                  </Button>
                );
              })}
            </Stack>
          </Section>
        )}
        {open && !folders && (
          <Section title="This project">
            <Button
              size="sm"
              full
              disabled={busy}
              onClick={() => void run(() => sessions.makeSession())}
              title="Adds Capture, Selects, Output and Trash folders to this project. Nothing is moved."
            >
              Make this a session
            </Button>
          </Section>
        )}
        <Section title="New session">
          <Stack gap={6}>
            <Field label="Name">
              <TextInput value={name} onChange={setName} aria-label="Name" spellCheck={false} />
            </Field>
            <Button
              size="sm"
              full
              disabled={busy}
              onClick={() => void run(() => sessions.create(name))}
              title="Choose the folder to make the session in. It opens once it's made."
            >
              New session…
            </Button>
            {problem && <div style={{ color: tokens.textSecondary, fontSize: 11 }}>{problem}</div>}
          </Stack>
        </Section>
      </Stack>
    </div>
  );
}
