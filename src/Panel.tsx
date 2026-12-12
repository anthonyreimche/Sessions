// Sessions, a Safelight extension (GPL-3.0-or-later).
//
// The Session panel: the session's folders and their photos, emptying the
// Trash, and making a session.

import { ROLES, sessionFolders, within } from "./folders";
import { api, React } from "./rt";
import type { Sessions } from "./session";

type Translate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

function today(t: Translate): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return t("Session {date}", { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
}

const emptyTrashTitle = (folder: string, t: Translate) =>
  /^win/i.test(navigator.platform)
    ? t("Send the photos in {folder} to the Recycle Bin", { folder })
    : t("Send the photos in {folder} to the Trash", { folder });

export function SessionPanel({ sessions }: { sessions: Sessions }) {
  const { Button, TextInput, Field, Section, Stack, List, ListRow, Text } = api.ui;
  const { useCatalogStore, useProjectStore, useUIStore } = api.stores;
  const tree = useProjectStore((s) => s.tree);
  const open = useProjectStore((s) => s.root !== null);
  const photos = useCatalogStore((s) => s.photos);
  const active = useUIStore((s) => s.activeFolder);
  const t = api.i18n.useT();
  const [name, setName] = React.useState(() => today(t));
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
            title={t("Session")}
            right={
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || trashCount === 0 || !api.project.canTrashPhotos()}
                onClick={() => void run(() => sessions.emptyTrash())}
                title={emptyTrashTitle(folders.trash, t)}
              >
                {t("Empty Trash")}
              </Button>
            }
          >
            <List ariaLabel={t("Session folders")}>
              {ROLES.map((role) => {
                const rel = folders[role];
                return (
                  <ListRow
                    key={role}
                    label={rel}
                    detail={count(rel).toLocaleString()}
                    selected={active === rel}
                    onClick={() => sessions.showFolder(role)}
                    title={active === rel ? t("Show the whole session") : t("Show only {folder} in the grid", { folder: rel })}
                  />
                );
              })}
            </List>
          </Section>
        )}
        {open && !folders && (
          <Section title={t("This project")}>
            <Button
              size="sm"
              full
              disabled={busy}
              onClick={() => void run(() => sessions.makeSession())}
              title={t("Adds Capture, Selects, Output and Trash folders to this project. Nothing is moved.")}
            >
              {t("Make this a session")}
            </Button>
          </Section>
        )}
        <Section title={t("New session")}>
          <Stack gap={6}>
            <Field label={t("Name")}>
              <TextInput value={name} onChange={setName} aria-label={t("Name")} spellCheck={false} />
            </Field>
            <Button
              size="sm"
              full
              disabled={busy}
              onClick={() => void run(() => sessions.create(name))}
              title={t("Choose the folder to make the session in. It opens once it's made.")}
            >
              {t("New session…")}
            </Button>
            {problem && <Text tone="secondary">{problem}</Text>}
          </Stack>
        </Section>
      </Stack>
    </div>
  );
}
