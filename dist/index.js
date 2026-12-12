//#region src/folders.ts
var e = [
	"capture",
	"selects",
	"output",
	"trash"
], t = {
	capture: "Capture",
	selects: "Selects",
	output: "Output",
	trash: "Trash"
}, n = ["output", "trash"];
function r(e) {
	return new Map((e?.children ?? []).map((e) => [e.name.toLowerCase(), e.name]));
}
function i(n) {
	let i = r(n);
	if (!i.has("capture") || !i.has("selects")) return null;
	let a = {};
	for (let n of e) a[n] = i.get(t[n].toLowerCase()) ?? t[n];
	return a;
}
function a(n) {
	let i = r(n);
	return e.map((e) => t[e]).filter((e) => !i.has(e.toLowerCase()));
}
function o(e, t) {
	return e === t || e.startsWith(`${t}/`);
}
function s(t, n) {
	return e.find((e) => o(t, n[e])) ?? null;
}
function c(e, t, r) {
	if (!t) return !1;
	let i = s(e, t);
	return !i || !n.includes(i) ? !1 : r === null || !o(r, t[i]);
}
var l = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
function u(e, t = (e) => e) {
	let n = e.trim();
	return n ? /[<>:"/\\|?*\u0000-\u001f]/.test(n) || n.endsWith(".") || l.test(n) ? t("A folder can't be named that.") : null : t("Give the session a name.");
}
//#endregion
//#region src/rt.ts
var d, f;
function p(e) {
	f = e, d = e.react;
}
//#endregion
//#region src/Panel.tsx
function m(e) {
	let t = /* @__PURE__ */ new Date(), n = (e) => String(e).padStart(2, "0");
	return e("Session {date}", { date: `${t.getFullYear()}-${n(t.getMonth() + 1)}-${n(t.getDate())}` });
}
var h = (e, t) => /^win/i.test(navigator.platform) ? t("Send the photos in {folder} to the Recycle Bin", { folder: e }) : t("Send the photos in {folder} to the Trash", { folder: e });
function g({ sessions: t }) {
	let { Button: n, TextInput: r, Field: a, Section: s, Stack: c, List: l, ListRow: u, Text: p } = f.ui, { useCatalogStore: g, useProjectStore: _, useUIStore: v } = f.stores, y = _((e) => e.tree), b = _((e) => e.root !== null), x = g((e) => e.photos), S = v((e) => e.activeFolder), C = f.i18n.useT(), [w, T] = d.useState(() => m(C)), [E, D] = d.useState(null), [O, k] = d.useState(!1), A = i(y), j = (e) => x.filter((t) => o(t.folder, e)).length, M = async (e) => {
		k(!0), D(null);
		try {
			D(await e() ?? null);
		} finally {
			k(!1);
		}
	}, N = A ? j(A.trash) : 0;
	return /* @__PURE__ */ d.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ d.createElement(c, { gap: 12 }, A && /* @__PURE__ */ d.createElement(s, {
		title: C("Session"),
		right: /* @__PURE__ */ d.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: O || N === 0 || !f.project.canTrashPhotos(),
			onClick: () => void M(() => t.emptyTrash()),
			title: h(A.trash, C)
		}, C("Empty Trash"))
	}, /* @__PURE__ */ d.createElement(l, { ariaLabel: C("Session folders") }, e.map((e) => {
		let n = A[e];
		return /* @__PURE__ */ d.createElement(u, {
			key: e,
			label: n,
			detail: j(n).toLocaleString(),
			selected: S === n,
			onClick: () => t.showFolder(e),
			title: S === n ? C("Show the whole session") : C("Show only {folder} in the grid", { folder: n })
		});
	}))), b && !A && /* @__PURE__ */ d.createElement(s, { title: C("This project") }, /* @__PURE__ */ d.createElement(n, {
		size: "sm",
		full: !0,
		disabled: O,
		onClick: () => void M(() => t.makeSession()),
		title: C("Adds Capture, Selects, Output and Trash folders to this project. Nothing is moved.")
	}, C("Make this a session"))), /* @__PURE__ */ d.createElement(s, { title: C("New session") }, /* @__PURE__ */ d.createElement(c, { gap: 6 }, /* @__PURE__ */ d.createElement(a, { label: C("Name") }, /* @__PURE__ */ d.createElement(r, {
		value: w,
		onChange: T,
		"aria-label": C("Name"),
		spellCheck: !1
	})), /* @__PURE__ */ d.createElement(n, {
		size: "sm",
		full: !0,
		disabled: O,
		onClick: () => void M(() => t.create(w)),
		title: C("Choose the folder to make the session in. It opens once it's made.")
	}, C("New session…")), E && /* @__PURE__ */ d.createElement(p, { tone: "secondary" }, E)))));
}
//#endregion
//#region src/session.ts
var _ = "sessions", v = "sessions.folders", y = "sessions.hide-trash-output", b = "sessions.parent", x = "The open session's Capture, Selects, Output and Trash folders, as paths relative to the project root; null when the open project isn't a session.";
function S(n) {
	let { useCatalogStore: r, useProjectStore: s, useUIStore: l } = n.stores, d = () => i(s.getState().tree);
	n.variables.register(v, {
		initial: null,
		description: x
	});
	let f = "null", p = "", m = () => {
		let e = d(), t = JSON.stringify(e);
		t !== f && (f = t, n.variables.update(v, () => e));
		let r = e ? l.getState().activeFolder : null, i = JSON.stringify([e, r]);
		i !== p && (p = i, n.registerGridFilter({
			id: y,
			reads: ["folder"],
			test: (t) => !c(t.folder, e, r)
		}));
	}, h = (e) => {
		let t = r.getState().photos, n = new Map(t.map((e) => [e.id, e])), i = new Set(e.map((e) => n.get(e)?.copyOf ?? e));
		return t.filter((e) => i.has(e.id) && !e.copyOf);
	}, g = (e, t) => {
		let n = d();
		return n ? h(e).filter((e) => !o(e.folder, n[t])) : [];
	}, _ = () => {
		let e = d();
		return e ? r.getState().photos.filter((t) => o(t.folder, e.trash)) : [];
	}, S = [s.subscribe(m), l.subscribe(m)];
	return m(), {
		folders: d,
		canMove: (e, t) => g(e, t).length > 0,
		async move(e, t) {
			let i = d(), a = g(e, t);
			if (!i || a.length === 0) return;
			let s = i[t];
			await n.project.movePhotos(a.map((e) => e.id), s);
			let c = new Map(r.getState().photos.map((e) => [e.id, e])), l = a.filter((e) => {
				let t = c.get(e.id);
				return t !== void 0 && !o(t.folder, s);
			});
			if (l.length === 0) return;
			let u = l.length === 1 ? n.i18n.t("1 photo stayed where it was: {folder} already has a photo named {name}.", {
				folder: s,
				name: l[0].filename
			}) : n.i18n.t("{count} photos stayed where they were: {folder} already has photos of the same names.", {
				count: l.length,
				folder: s
			});
			n.ui.notify({
				message: u,
				tone: "warning"
			});
		},
		showFolder(e) {
			let t = d();
			if (!t) return;
			let { activeFolder: n, setActiveFolder: r } = l.getState();
			r(n === t[e] ? null : t[e]);
		},
		trashCount: () => _().length,
		async emptyTrash() {
			let e = _().filter((e) => !e.copyOf).map((e) => e.id);
			e.length > 0 && await n.project.trashPhotos(e);
		},
		async create(r) {
			let i = u(r, (e) => n.i18n.t(e));
			if (i) return i;
			let a = r.trim(), o = await n.project.pickDirectory(b);
			if (!o) return null;
			try {
				for await (let e of o.keys()) if (e.toLowerCase() === a.toLowerCase()) return n.i18n.t("{parent} already has a folder named {name}.", {
					parent: o.name,
					name: e
				});
				let r = await o.getDirectoryHandle(a, { create: !0 });
				for (let n of e) await r.getDirectoryHandle(t[n], { create: !0 });
				return await s.getState().openProject(r), null;
			} catch (e) {
				return console.error("[sessions] couldn't make the session folder:", e), n.i18n.t("Couldn't make {name} in {parent}.", {
					name: a,
					parent: o.name
				});
			}
		},
		async makeSession() {
			for (let e of a(s.getState().tree)) await n.project.createFolder("", e);
		},
		dispose() {
			for (let e of S) e();
			f !== "null" && n.variables.update(v, () => null);
		}
	};
}
//#endregion
//#region src/index.tsx
var C = `${_}.panel`, w = [
	{
		role: "selects",
		label: "Move to Selects",
		combo: "Ctrl+J"
	},
	{
		role: "trash",
		label: "Move to session Trash",
		combo: "Ctrl+Delete"
	},
	{
		role: "capture",
		label: "Move to Capture",
		combo: ""
	}
], T = null;
function E(e) {
	p(e);
	let t = S(e);
	T = t, e.registerPanel({
		id: C,
		title: "Session",
		component: () => /* @__PURE__ */ d.createElement(g, { sessions: t }),
		defaultDock: {
			module: "library",
			direction: "left",
			order: 4,
			width: 260,
			height: 320
		},
		modules: ["library"]
	});
	for (let [n, r] of w.entries()) {
		let i = `${_}.move-${r.role}`;
		e.registerGridMenuItem({
			id: i,
			label: r.label,
			order: 40 + n,
			enabled: (e) => t.canMove(e, r.role),
			onClick: (e) => void t.move(e, r.role)
		}), e.registerKeybinding({
			id: i,
			label: r.label,
			category: "Library",
			defaultCombo: r.combo,
			handler: () => void t.move(e.catalog.targetIds(), r.role)
		});
	}
}
function D() {
	T?.dispose(), T = null;
}
//#endregion
export { C as PANEL_ID, E as activate, D as deactivate };

//# sourceMappingURL=index.js.map