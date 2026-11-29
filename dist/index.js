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
function u(e) {
	let t = e.trim();
	return t ? /[<>:"/\\|?*\u0000-\u001f]/.test(t) || t.endsWith(".") || l.test(t) ? "A folder can't be named that." : null : "Give the session a name.";
}
//#endregion
//#region src/rt.ts
var d, f;
function p(e) {
	f = e, d = e.react;
}
//#endregion
//#region src/Panel.tsx
function m() {
	let e = /* @__PURE__ */ new Date(), t = (e) => String(e).padStart(2, "0");
	return `Session ${e.getFullYear()}-${t(e.getMonth() + 1)}-${t(e.getDate())}`;
}
var h = () => /^win/i.test(navigator.platform) ? "Recycle Bin" : "Trash";
function g({ sessions: t }) {
	let { Button: n, TextInput: r, Field: a, Section: s, Stack: c, tokens: l } = f.ui, { useCatalogStore: u, useProjectStore: p, useUIStore: g } = f.stores, _ = p((e) => e.tree), v = p((e) => e.root !== null), y = u((e) => e.photos), b = g((e) => e.activeFolder), [x, S] = d.useState(m), [C, w] = d.useState(null), [T, E] = d.useState(!1), D = i(_), O = (e) => y.filter((t) => o(t.folder, e)).length, k = async (e) => {
		E(!0), w(null);
		try {
			w(await e() ?? null);
		} finally {
			E(!1);
		}
	}, A = D ? O(D.trash) : 0;
	return /* @__PURE__ */ d.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ d.createElement(c, { gap: 12 }, D && /* @__PURE__ */ d.createElement(s, {
		title: "Session",
		right: /* @__PURE__ */ d.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: T || A === 0 || !f.project.canTrashPhotos(),
			onClick: () => void k(() => t.emptyTrash()),
			title: `Send the photos in ${D.trash} to the ${h()}`
		}, "Empty Trash")
	}, /* @__PURE__ */ d.createElement(c, { gap: 4 }, e.map((e) => {
		let r = D[e];
		return /* @__PURE__ */ d.createElement(n, {
			key: e,
			variant: "ghost",
			size: "sm",
			full: !0,
			active: b === r,
			onClick: () => t.showFolder(e),
			title: b === r ? "Show the whole session" : `Show only ${r} in the grid`,
			style: { justifyContent: "space-between" }
		}, /* @__PURE__ */ d.createElement("span", null, r), /* @__PURE__ */ d.createElement("span", { style: { color: l.textMuted } }, O(r).toLocaleString()));
	}))), v && !D && /* @__PURE__ */ d.createElement(s, { title: "This project" }, /* @__PURE__ */ d.createElement(n, {
		size: "sm",
		full: !0,
		disabled: T,
		onClick: () => void k(() => t.makeSession()),
		title: "Adds Capture, Selects, Output and Trash folders to this project. Nothing is moved."
	}, "Make this a session")), /* @__PURE__ */ d.createElement(s, { title: "New session" }, /* @__PURE__ */ d.createElement(c, { gap: 6 }, /* @__PURE__ */ d.createElement(a, { label: "Name" }, /* @__PURE__ */ d.createElement(r, {
		value: x,
		onChange: S,
		"aria-label": "Name",
		spellCheck: !1
	})), /* @__PURE__ */ d.createElement(n, {
		size: "sm",
		full: !0,
		disabled: T,
		onClick: () => void k(() => t.create(x)),
		title: "Choose the folder to make the session in. It opens once it's made."
	}, "New session…"), C && /* @__PURE__ */ d.createElement("div", { style: {
		color: l.textSecondary,
		fontSize: 11
	} }, C)))));
}
//#endregion
//#region src/session.ts
var _ = "sessions", v = "sessions.folders", y = "sessions.hide-trash-output", b = "sessions.parent", x = "The open session's Capture, Selects, Output and Trash folders, as paths relative to the project root; null when the open project isn't a session.", S = (e) => `${e} photo${e === 1 ? "" : "s"}`;
function C(n) {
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
	}, C = [s.subscribe(m), l.subscribe(m)];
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
			let u = l.length === 1 ? `1 photo stayed where it was: ${s} already has a photo named ${l[0].filename}.` : `${S(l.length)} stayed where they were: ${s} already has photos of the same names.`;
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
			let i = u(r);
			if (i) return i;
			let a = r.trim(), o = await n.project.pickDirectory(b);
			if (!o) return null;
			try {
				for await (let e of o.keys()) if (e.toLowerCase() === a.toLowerCase()) return `${o.name} already has a folder named ${e}.`;
				let n = await o.getDirectoryHandle(a, { create: !0 });
				for (let r of e) await n.getDirectoryHandle(t[r], { create: !0 });
				return await s.getState().openProject(n), null;
			} catch (e) {
				return console.error("[sessions] couldn't make the session folder:", e), `Couldn't make ${a} in ${o.name}.`;
			}
		},
		async makeSession() {
			for (let e of a(s.getState().tree)) await n.project.createFolder("", e);
		},
		dispose() {
			for (let e of C) e();
			f !== "null" && n.variables.update(v, () => null);
		}
	};
}
//#endregion
//#region src/index.tsx
var w = `${_}.panel`, T = [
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
], E = null;
function D(e) {
	p(e);
	let t = C(e);
	E = t, e.registerPanel({
		id: w,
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
	for (let [n, r] of T.entries()) {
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
function O() {
	E?.dispose(), E = null;
}
//#endregion
export { w as PANEL_ID, D as activate, O as deactivate };

//# sourceMappingURL=index.js.map