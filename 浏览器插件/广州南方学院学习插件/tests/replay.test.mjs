import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { monitorReplayVideo, readReplayCourses, validRange, requestReplayData } from "../replayPlatform.js";

const range = { start: "2026-09-01", end: "2027-01-17" };
const portal = "https://nfu.edu-xl.com/StudentSiteNew/StudentSiteIndexNew/IndexNew";
const row = (id, watched, required, date = range.start, canPlay = true) => ({
	id, title: "课程 " + id, date, watched, required, canPlay
});

const viewScript = readFileSync(new URL("../replayProgress.js", import.meta.url), "utf8");

test("本地记录显示分段与计时，可手动完成、撤销并查找没有存档的课程", async () => {
	let open, items, find;
	const elements = {
		replayHistory: { open: true, addEventListener(type, fn) { open = fn; } },
		historyList: { replaceChildren(...children) { items = children; } },
		findReplayCourses: { addEventListener(type, fn) { find = fn; } },
		historyMessage: { textContent: "仅本地" },
		replayForm: { addEventListener() {}, reportValidity: () => true },
		replayPosition: {}
	};
	const saved = {
		replayRange: range,
		"replayHistory:1": { title: "甲", segment: 1, position: 12, updatedAt: 1, playedSeconds: 12, baseSeconds: 0, requiredSeconds: 100 },
		"replayHistory:2": { title: "乙", segment: 2, position: 45, updatedAt: 2, playedSeconds: 7245, baseSeconds: 555, requiredSeconds: 7800 }
	};
	runInNewContext(viewScript, {
		location: { protocol: "chrome-extension:" },
		document: {
			hidden: true, getElementById: id => elements[id], addEventListener() {},
			createElement: () => ({
				children: [], append(node) { this.children.push(node); },
				addEventListener(type, fn) { this[type] = fn; }, setAttribute() {}
			})
		},
		chrome: {
			storage: { local: { get: async () => saved }, onChanged: { addListener() {} } },
			tabs: { query: async () => [{ id: 1 }] }
		},
		replayForm: elements.replayForm, getRange: () => range,
		async command(message) {
			if (message.replay === "listCourses") return [{ ...row(3, 10, 130), key: "replayHistory:3" }];
			saved.replayManualCompleted = message.completed ? { [message.key]: { title: message.course.title || saved[message.key].title } } : {};
		},
		clearTimeout() {}
	});
	await open();
	assert.equal(items.length, 2);
	assert.match(items[0].children[0].textContent, /乙\n第 2 段 00:45.*2:00:45\n已达标/);
	assert.match(items[1].children[0].textContent, /甲\n第 1 段 00:12/);
	await items[1].children[1].click();
	assert.equal(items[1].children[1].textContent, "撤销标记");
	await items[1].children[1].click();
	assert.equal(items[1].children[1].textContent, "标记已完成");
	await find();
	assert.match(items[0].children[0].textContent, /课程 3\n平台回看 10\/130/);
	await items[0].children[1].click();
	await find();
	assert.ok(items.some(item => item.children[0].textContent === "课程 3\n已手动完成"));
});

test("弹窗每秒取实际读数，隐藏、重开、切课时丢弃过期结果", async () => {
	let timer, visibility, changed, late;
	const label = {};
	const snapshot = { status: "播放中", position: 1169.8, duration: 7200, segment: 1, total: 2 };
	let response = { position: snapshot };
	const context = {
		location: { protocol: "chrome-extension:" },
		document: {
			getElementById: id => id === "replayPosition" ? label : { addEventListener() {} },
			addEventListener(type, fn) { visibility = fn; }
		},
		chrome: {
			runtime: { async sendMessage() { return response; } },
			storage: { onChanged: { addListener(fn) { changed = fn; } } }
		},
		setTimeout(fn, delay) { assert.equal(delay, 1000); timer = fn; return 1; },
		clearTimeout() { timer = null; }
	};
	runInNewContext(viewScript, context);
	await new Promise(resolve => setImmediate(resolve));
	assert.match(label.textContent, /第 1\/2 段.*19:29 \/ 2:00:00/);
	snapshot.position++;
	await timer();
	assert.match(label.textContent, /19:30/);
	context.document.hidden = true;
	await visibility();
	assert.equal(timer, null);
	context.document.hidden = false;
	snapshot.status = "已暂停";
	await visibility();
	assert.match(label.textContent, /已暂停.*19:30/);
	response = new Promise(resolve => { late = resolve; });
	const previous = timer();
	response = null;
	changed({ replayQueue: {} }, "session");
	late({ position: snapshot });
	await previous;
	assert.equal(label.hidden, true);
	assert.equal(timer, null);
});

test("学院列表只用平台记录刷新回看字段，翻页后清除原课程读数", async () => {
	let receive, onMutation;
	const position = { remove() { this.parentElement = null; } };
	const header = { append(node) { node.parentElement = this; } };
	let title = "数据库原理(2026-11-30 18:45)";
	const time = "2026-11-30 18:45:00 - 20:55:00";
	const labels = ["直播时长：", "回看时长：", "回看次数："].map(textContent => ({
		textContent, nextElementSibling: { isConnected: true, matches: () => true, textContent: "0" }
	}));
	const card = {
		isConnected: true,
		querySelector(selector) {
			if (selector === ".liveBroadcast-item-name") return { textContent: title };
			if (selector === ".liveBroadcast-time-text") return { textContent: time };
			if (selector === ".liveBroadcast-left-top") return header;
		},
		querySelectorAll: () => labels
	};
	const context = {
		location: { protocol: "https:" },
		MutationObserver: class {
			constructor(fn) { onMutation = fn; }
			observe() {}
		},
		window: { addEventListener() {} },
		document: {
			createElement: () => Object.assign(position, { style: {} }),
			querySelectorAll: () => [card], addEventListener() {}
		},
		chrome: { runtime: {
			id: "extension",
			onMessage: { addListener(fn) { receive = fn; } },
			async sendMessage() { return { title, time, position: { status: "播放中", position: 1189, duration: 7200 } }; }
		} },
		setTimeout() {}, clearTimeout() {}
	};
	runInNewContext(viewScript, context);
	const record = { title, time, watched: 3.15, required: 130, count: 3 };
	receive({ replay: "records", records: [record, { ...record, time: "其他场次", watched: 88 }] }, { id: "extension" });
	await new Promise(resolve => setImmediate(resolve));
	assert.deepEqual(labels.map(label => label.nextElementSibling.textContent), ["0", "3.15/130", "3"]);
	assert.equal(position.parentElement, header);
	assert.match(position.textContent, /19:49/);
	title = "数据库原理(2026-11-23 18:45)";
	labels[2].nextElementSibling.textContent = "9";
	onMutation();
	assert.equal(position.parentElement, null);
	assert.deepEqual(labels.map(label => label.nextElementSibling.textContent), ["0", "0", "9"]);
});

test("ClassIn 有声起播受限时静音重试，并用同一个视频元素连续播放两段", async () => {
	const events = [];
	let inspect, afterEnded, onHide, readPosition;
	let attempts = 0, clicks = 0;
	const second = { matches: selector => selector === ".segment", click() { active = second; } };
	const first = { nextElementSibling: second };
	first.parentElement = second.parentElement = { querySelectorAll: () => [first, second] };
	let active = first;
	const button = { getClientRects: () => [1], click() { clicks++; } };
	const video = Object.assign(new EventTarget(), {
		paused: true, muted: false, ended: false, readyState: 4, isConnected: true,
		currentTime: 0, duration: 7200,
		getBoundingClientRect: () => ({ width: 640 }),
		closest: () => ({ querySelector: () => button }),
		async play() {
			attempts++;
			if (!this.muted) throw new DOMException("需要用户交互", "NotAllowedError");
			this.paused = false;
			this.dispatchEvent(new Event("playing"));
		}
	});
	const context = {
		location: { hostname: "live.eeo.cn" },
		performance: { now: () => 0 },
		document: { querySelector: () => active, querySelectorAll: () => [video] },
		chrome: { runtime: {
			id: "extension",
			async sendMessage(message) { events.push(message.event); },
			onMessage: {
				addListener(fn) { readPosition = fn; },
				removeListener(fn) { if (readPosition === fn) readPosition = null; }
			}
		} },
		setTimeout(fn) { afterEnded = fn; return 1; }, clearTimeout() { afterEnded = null; },
		setInterval(fn) { inspect = fn; return 1; }, clearInterval() { inspect = null; },
		window: { addEventListener(type, fn) { if (type === "pagehide") onHide = fn; } }
	};
	runInNewContext("(" + monitorReplayVideo.toString() + ")()", context);
	assert.equal(clicks, 1);
	inspect();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(attempts, 2);
	assert.deepEqual(events, ["playingMuted"]);
	const position = () => {
		let result;
		readPosition({ replay: "readPosition" }, { id: "extension" }, data => { result = data; });
		return result;
	};
	video.currentTime = 1169.5;
	assert.equal(position().position, 1169.5);
	assert.equal(position().status, "静音播放中");
	assert.equal(position().segment, 1);
	video.paused = true;
	assert.equal(position().status, "已暂停");
	video.paused = false;
	video.readyState = 2;
	assert.equal(position().status, "缓冲中");
	video.readyState = 4;
	video.paused = video.ended = true;
	video.dispatchEvent(new Event("ended"));
	afterEnded();
	assert.equal(active, second);
	inspect();
	assert.deepEqual(events, ["playingMuted"]);
	video.ended = false;
	video.dispatchEvent(new Event("loadedmetadata"));
	inspect();
	inspect();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(video.paused, false);
	assert.equal(position().segment, 2);
	video.ended = video.paused = true;
	video.dispatchEvent(new Event("ended"));
	afterEnded();
	inspect();
	assert.deepEqual(events, ["playingMuted", "playingMuted", "ended"]);
	onHide();
	assert.equal(inspect, null);
	assert.equal(readPosition, null);
});

test("恢复第二段存档，暂停、缓冲、拖动和倍速均不额外计时，达标立即通知", () => {
	const messages = [];
	let inspect, now = 0;
	const parts = [{}, { click() { selected = parts[1]; } }];
	for (const part of parts) part.parentElement = { querySelectorAll: () => parts };
	let selected = parts[0];
	const video = Object.assign(new EventTarget(), {
		paused: false, ended: false, currentTime: 0, duration: 7200, readyState: 4,
		getBoundingClientRect: () => ({ width: 640 })
	});
	const emit = type => video.dispatchEvent(new Event(type));
	const advance = (wall, media) => {
		now += wall * 1000;
		video.currentTime += media;
		emit("timeupdate");
	};
	const context = {
		location: { hostname: "live.eeo.cn" },
		performance: { now: () => now },
		document: {
			querySelector: () => selected,
			querySelectorAll: selector => selector === "video" ? [video] : parts
		},
		chrome: { runtime: {
			async sendMessage(message) { messages.push(message); },
			onMessage: { addListener() {} }
		} },
		clearTimeout() {}, setInterval(fn) { inspect = fn; }, window: { addEventListener() {} },
		record: { playedSeconds: 7200, segment: 2, position: 45 }
	};
	runInNewContext("(" + monitorReplayVideo.toString() + ")(record, 7211)", context);
	assert.equal(selected, parts[1]);
	assert.equal(video.currentTime, 0);
	video.duration = 600;
	emit("loadedmetadata");
	inspect();
	assert.equal(video.currentTime, 45);
	advance(5, 5);
	assert.equal(messages.at(-1).progress.playedSeconds, 7205);
	assert.equal(messages.at(-1).progress.segment, 2);
	video.paused = true;
	emit("pause");
	advance(60, 0);
	video.paused = false;
	emit("playing");
	advance(2, 2);
	emit("waiting");
	advance(60, 0);
	emit("playing");
	video.seeking = true;
	video.currentTime = 400;
	emit("seeking");
	video.seeking = false;
	emit("playing");
	advance(2, 4);
	emit("pause");
	assert.equal(messages.at(-1).progress.playedSeconds, 7209);
	emit("playing");
	advance(2, 2);
	assert.equal(messages.at(-1).event, "checkpoint");
	assert.equal(messages.at(-1).progress.playedSeconds, 7211);
	assert.equal(messages.at(-1).progress.position, 406);
});

test("日期校验、跨页读取和含首尾日的范围", async () => {
	assert.equal(validRange(range), true);
	assert.equal(validRange({ start: "2026-02-30", end: range.end }), false);
	assert.equal(validRange({ start: range.end, end: range.start }), false);
	const rows = [row(1, 0, 130, "2026-08-31"), row(2, "0", "130"), row(3, "129.99", "130", range.end)];
	const courses = await readReplayCourses(async (action, params) => {
		assert.equal(action, "GetDirectDetailList");
		assert.equal(params.startDate, range.start + " 00:00");
		assert.equal(params.endDate, range.end + " 23:59");
		return { rows: rows.slice(params.pageIndex - 1, params.pageIndex), total: rows.length };
	}, range);
	assert.deepEqual(courses.map(c => [c.id, c.watched]), [[2, 0], [3, 129.99]]);
	await assert.rejects(readReplayCourses(async () => ({ total: 1, rows: [] }), range), /分页/);
	await assert.rejects(readReplayCourses(async () => ({ total: 1, rows: [row(2, "", 130)] }), range), /时长/);
});

test("列表使用平台的回放按钮条件和回看字段", async t => {
	t.mock.method(globalThis, "fetch", async (url, init) => {
		assert.match(url, /GetDirectDetailList$/);
		assert.equal(init.credentials, "same-origin");
		return Response.json({ total: 3, rows: [
			{ DBStatus: 2, PlayMessage: "", DBLearnTime: 150, PlayLearnTime: 0, DBTotalTime: 130 },
			{ DBStatus: 2, PlayMessage: "不在回放时间内" }, { DBStatus: 1 }
		] });
	});
	globalThis.location = new URL(portal);
	t.after(() => { delete globalThis.location; });
	const { rows } = await requestReplayData("GetDirectDetailList", {});
	assert.deepEqual(rows.map(r => r.canPlay), [true, false, false]);
	assert.deepEqual([rows[0].watched, rows[0].required], [0, 130]);
});

test("启动、平台计时、切课、结束、手动停止和关闭播放页", async t => {
	const events = {};
	const listen = name => ({ addListener(fn) { events[name] = fn; } });
	let state;
	let nextTab = 2;
	const tabs = new Map([[1, { id: 1, url: portal, windowId: 1 }]]);
	const opened = [];
	const updates = [];
	const history = {};
	const rows = [row(1, 209.27, 130), row(2, 0, 130, range.start, false),
		row(3, 0, 0), row(4, 129.5, 130), row(5, 0, 40, range.end)];
	globalThis.chrome = {
		storage: {
			session: {
				get: async () => ({ replayQueue: structuredClone(state) }),
				set: async data => { state = structuredClone(data.replayQueue); }
			},
			local: {
				get: async () => structuredClone(history),
				set: async data => { Object.assign(history, structuredClone(data)); }
			}
		},
		runtime: { id: "extension", getURL: path => "chrome-extension://extension/" + path, onMessage: listen("message") },
		alarms: { create: async () => {}, clear: async () => {}, onAlarm: listen("alarm") },
		tabs: {
			sendMessage: async (id, message) => {
				if (message.replay === "records") updates.push(message.records);
				if (message.replay === "readPosition") return { position: 7200, duration: 7200 };
			},
			get: async id => { if (!tabs.has(id)) throw Error(); return tabs.get(id); },
			create: async options => {
				const tab = { ...options, id: nextTab++ };
				tabs.set(tab.id, tab);
				opened.push(tab.url);
				return tab;
			},
			remove: async id => { tabs.delete(id); events.removed(id); },
			onUpdated: listen("updated"), onRemoved: listen("removed")
		},
		scripting: { executeScript: async ({ args }) => {
			const [action, params] = args;
			const result = action === "GetDirectDetailList" ? { rows, total: rows.length }
				: { url: "https://player.example/" + params.DetailID };
			return [{ result }];
		} }
	};
	t.after(() => { delete globalThis.chrome; });
	await import("../replayQueue.js");
	const popup = { id: "extension", url: chrome.runtime.getURL("popup.html") };
	const send = (message, sender = popup) => new Promise(resolve => events.message(message, sender, resolve));
	// 让已排队的标签页和闹钟事件执行完毕，再读取平台状态。
	const drain = () => send({ replay: "status" });
	const poll = () => { events.alarm({ name: "nfuReplayPoll" }); return drain(); };
	const start = () => send({ replay: "start", tabId: 1, range });
	await start();
	assert.equal(state.course.id, 4);
	assert.equal(state.remaining, 2);
	assert.ok(state.checkedAt);
	const progress = await send({ replay: "progress" });
	assert.equal(progress.position.position, 7200);
	assert.equal(state.course.watched, 129.5);
	assert.equal(await send({ replay: "progress" }, { id: "extension", tab: { id: 5 } }), null);
	assert.match((await start()).error, /正在运行/);
	await poll();
	assert.equal(opened.length, 1);
	rows[3].watched = 130;
	await poll();
	assert.equal(state.course.id, 5);
	assert.equal(state.completed, 1);
	assert.equal(updates.at(-1)[3].watched, 130);
	assert.equal(tabs.size, 2);
	rows[4].watched = 40.1;
	await poll();
	assert.equal(state.completed, 2);
	assert.equal(state.active, false);
	assert.equal(await send({ replay: "progress" }), null);
	assert.equal(tabs.size, 1);
	await start();
	assert.match(state.message, /没有需要补看/);
	rows[3].watched = 90;
	await start();
	const sender = { id: "extension", tab: { id: state.playerTab } };
	await send({ replay: "media", event: "ended" }, sender);
	assert.equal(state.completed, 0);
	assert.equal(state.playerTab, null);
	state.endedAt -= 60000;
	await poll();
	assert.equal(state.course.id, 4);
	assert.equal(state.repeats, 1);
	await send({ replay: "stop" });
	assert.equal(state.active, false);
	await start();
	await chrome.tabs.remove(state.playerTab);
	await drain();
	assert.equal(state.active, false);
	assert.equal(tabs.size, 1);

	// 平台延迟时，补记的 30 分钟和本地 60 分钟有重叠，不能直接相加。
	rows[3].watched = 30;
	rows[4].watched = 0;
	await start();
	const report = (playedSeconds, position, segment = 1) => send({
		replay: "media", event: "checkpoint", progress: { playedSeconds, position, segment }
	}, { id: "extension", tab: { id: state.playerTab } });
	await report(3600, 3600);
	rows[3].watched = 60;
	await poll();
	assert.equal(state.record.baseSeconds, 1800);
	await report(4300, 300, 2);
	await send({ replay: "stop" });
	await start();
	assert.equal(state.record.segment, 2);
	assert.equal(state.record.position, 300);
	assert.equal(state.record.playedSeconds, 4300);
	await report(5999, 1999, 2);
	assert.equal(state.course.id, 4);
	await report(6000, 2000, 2);
	assert.equal(state.course.id, 5);
	assert.equal(state.remaining, 1);
	assert.equal(state.awaitingSync, 1);
	await poll();
	assert.equal(state.course.id, 5);
	await report(2400, 2400);
	assert.equal(state.active, false);
	assert.equal(state.awaitingSync, 2);
	const beforeRestart = opened.length;
	await start();
	assert.equal(opened.length, beforeRestart);
	assert.equal(state.active, false);
	rows[3].student = "another-student";
	await start();
	assert.equal(state.course.id, 4);
	assert.equal(state.record.playedSeconds, 0);
	await send({ replay: "stop" });

	const lookup = () => send({ replay: "listCourses", range, tabId: 1 });
	const mark = (course, completed) => send({ replay: "markComplete", key: course.key, course, completed });
	const countBeforeLookup = opened.length;
	const { data: courses } = await lookup();
	assert.deepEqual(courses.map(course => course.id), [1, 4, 5]);
	assert.equal(opened.length, countBeforeLookup);
	const target = courses.find(course => course.id === 4);
	await mark(target, true);
	assert.equal(history[target.key], undefined);
	await start();
	assert.equal(state.active, false);
	assert.equal(state.manualCount, 1);
	assert.equal(state.awaitingSync, 1);
	assert.equal(opened.length, countBeforeLookup);
	await mark(target, false);
	rows[4].student = "another-student";
	await start();
	assert.equal(state.course.id, 4);
	const oldPlayer = state.playerTab;
	await report(75, 28, 2);
	const savedProgress = structuredClone(history[target.key]);
	await mark(target, true);
	assert.equal(state.course.id, 5);
	assert.equal(tabs.has(oldPlayer), false);
	assert.equal(state.remaining, 1);
	assert.equal(state.awaitingSync, 0);
	assert.equal(state.completed, 0);
	await send({ replay: "media", event: "checkpoint", progress: { position: 50, playedSeconds: 97 } },
		{ id: "extension", tab: { id: oldPlayer } });
	assert.deepEqual(history[target.key], savedProgress);
	await send({ replay: "stop" });
	await start();
	assert.equal(state.course.id, 5);
	await mark(target, false);
	assert.equal(state.remaining, 2);
	await send({ replay: "stop" });
	await start();
	assert.equal(state.course.id, 4);
	assert.equal(state.record.position, 28);
	assert.equal(state.record.segment, 2);
	assert.equal(state.record.playedSeconds, 75);
	await mark(target, true);
	await send({ replay: "stop" });
	rows[3].student = "third-student";
	await start();
	assert.equal(state.course.id, 4);
	assert.equal(state.manualCount, 0);
	await send({ replay: "stop" });
});
