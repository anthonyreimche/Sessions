# Sessions

Lays a Safelight project out as a session, for a studio shoot or a trip. A session is a folder with four folders inside:

- **Capture**: where the photos come in.
- **Selects**: your picks.
- **Output**: what you export.
- **Trash**: rejects, kept until you're sure.

A Safelight project is already a folder with its own catalogue inside it, so a session needs no central catalogue: copy or move the session folder and its ratings and edits go with it.

## Using it

Open the **Sessions** panel in the Library.

- **New session…** asks where to make the session, makes a folder with the name you gave and the four folders inside it, and opens it.
- **Make this a session** adds the four folders to the project that is open. Nothing is moved.

Any project with a Capture and a Selects folder at its top level counts as a session, so a folder you laid out this way yourself works too.

In a session, the panel lists the four folders and how many photos each holds. Click one to show only it in the grid, and click it again to show the whole session.

- **Ctrl+J** or **Move to Selects** in the grid's right-click menu moves the selected photos into Selects.
- **Ctrl+Delete** or **Move to session Trash** moves them into the session's Trash. They stay there, edits and all, until you empty it.
- **Move to Capture** puts photos back at the top of Capture. It has no shortcut until you give it one in Preferences ▸ Shortcuts.
- **Empty Trash** sends every photo in Trash to the Recycle Bin (the Trash on macOS) after asking, and takes them out of the catalogue.

Photos in Trash and Output stay out of the grid until you show that folder, so rejects and exports don't mix with the shoot. A photo whose name is already taken in the folder it is moving to stays where it was, and a notice says so. A virtual copy moves with its original.

**Export** 1.2.0 saves into Output while a session is open, without asking for a folder. **Card Ingest** 1.1.0 copies into Capture.

## For other extensions

The shared variable `sessions.folders` holds the open session's folders, as paths relative to the project root, or null when the open project isn't a session:

```ts
type SessionFolders = { capture: string; selects: string; output: string; trash: string } | null;

// Heard at once if Sessions is running, else once it starts.
const stop = api.variables.subscribe<SessionFolders>("sessions.folders", (s) => {
  outputFolder = s.value?.output ?? null;
});
```

Subscribe without registering, so the variable keeps the description Sessions gives it.

## Languages

From 1.1.0, on Safelight 3.2.11 or newer, the Session panel, its menu items and shortcuts and its messages follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. The session's folders keep their names, Capture, Selects, Output and Trash, in every language, because they are folders on disk.

## Install and develop

```bash
npm install
npm run check    # typecheck, build, then test
```

Needs Safelight 3.2.11 (`api.project.trashPhotos` came in 3.2.9, translations in 3.2.11). Install **Developer Tools** from the Extensions store to load it from this folder; Safelight reads `dist/index.js`.

GPL-3.0-or-later.
