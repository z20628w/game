import { monitorReplayVideo, readReplayCourses, requestReplayData, validRange } from "./replayPlatform.js";

const PORTAL = "https://nfu.edu-xl.com/StudentSiteNew/StudentSiteIndexNew/IndexNew";
const ALARM = "nfuReplayPoll";
const LIST_URL = "https://nfu.edu-xl.com/DirectBroadcastStuCJ/DirectBroadcastStu/DirectBroadcastStuIndex";
const MANUAL_KEY = "replayManualCompleted";
const store = chrome.storage.session;
const save = replayQueue => store.set({ replayQueue });
const load = async () => (await store.get("replayQueue")).replayQueue;
let pending = Promise.resolve();

function historyKey(course) {
	return "replayHistory:" + JSON.stringify([String(course.student ?? ""), String(course.id)]);
}

function localSeconds(record) {
	return record ? record.baseSeconds + record.playedSeconds : 0;
}

function reachedTarget(course, record) {
	return course.required > 0 && Math.max(course.watched * 60, localSeconds(record)) >= course.required * 60;
}

async function saveProgress(state, progress, finished = false) {
	if (!progress || progress.restoring || !state.record) return;
	if (!Number.isFinite(progress.playedSeconds) || progress.playedSeconds < state.record.playedSeconds) return;
	if (!Number.isFinite(progress.position) || progress.position < 0) return;
	const record = {
		...state.record, playedSeconds: progress.playedSeconds, position: progress.position,
		segment: progress.segment || 1, duration: progress.duration, finished, updatedAt: Date.now()
	};
	state.record = record;
	try {
		await chrome.storage.local.set({ [historyKey(state.course)]: record });
		state.historyError = false;
	} catch {
		// 本地存储暂时不可写时仍保留本轮进度，防止重新选到同一节。
		state.historyError = true;
	}
}

// 闹钟、弹窗和标签页事件可同时到达。串行更新，避免同一课程打开两次。
function serialize(work) {
	const result = pending.then(work);
	pending = result.catch(error => console.warn("回放队列", error.message));
	return result;
}

function isPortal(url) {
	return url?.split(/[?#]/)[0].replace(/\/$/, "") === PORTAL;
}

async function request(state, action, params) {
	const tab = await chrome.tabs.get(state.listTab).catch(() => null);
	if (!isPortal(tab?.url)) throw new Error("请在学院学生首页打开「我的直播」后重试");
	const [{ result }] = await chrome.scripting.executeScript({
		target: { tabId: state.listTab }, func: requestReplayData, args: [action, params]
	});
	if (!result || result.error) throw new Error(result?.error || "学院页面未响应");
	return result;
}

async function releasePlayer(state) {
	if (state.playerTab != null) {
		const tab = await chrome.tabs.get(state.playerTab).catch(() => null);
		// 用户已经把播放页用于其他网站时，保留该标签页。
		const url = tab?.pendingUrl || tab?.url;
		if (url && new URL(url).origin === state.origin) {
			await chrome.tabs.remove(tab.id);
		}
	}
	state.playerTab = null;
	state.origin = null;
}

async function finish(state, message) {
	await releasePlayer(state);
	state.active = false;
	state.message = message;
	await save(state);
	await chrome.alarms.clear(ALARM);
}

async function openCourse(state, course, previous) {
	const { url } = await request(state, "GetDirectPlayString", { DetailID: course.id });
	const player = new URL(url);
	if (player.protocol !== "https:") throw new Error("平台返回了不支持的回放地址");
	const tab = await chrome.tabs.create({ url, active: true, openerTabId: state.listTab, windowId: state.windowId });
	state.course = course;
	const playedSeconds = previous?.playedSeconds || 0;
	// 固定开播时的基准。平台中途补记的分钟数可能已包含本轮播放，不能反复相加。
	state.record = {
		...previous, title: course.title, time: course.time, requiredSeconds: course.required * 60,
		baseSeconds: Math.max(previous?.baseSeconds || 0, course.watched * 60 - playedSeconds),
		playedSeconds
	};
	state.playerTab = tab.id;
	state.origin = player.origin;
	state.redirecting = true;
	state.playerStatus = "";
	state.message = "实际播放或平台回看达标后自动切课";
	await save(state);
}

async function advance(state) {
	const courses = await readReplayCourses((action, params) => request(state, action, params), state.range);
	const history = await chrome.storage.local.get([MANUAL_KEY, ...courses.map(historyKey)]);
	const manual = history[MANUAL_KEY] || {};
	if (state.record) history[historyKey(state.course)] = state.record;
	state.checkedAt = Date.now();
	// 保持网页现有筛选和分页，只同步平台刚返回的记录。
	const records = courses.map(({ title, time, watched, required, count }) => ({ title, time, watched, required, count }));
	chrome.tabs.sendMessage(state.listTab, { replay: "records", records }).catch(() => {});
	const completed = new Set(state.completedKeys || []);
	const eligible = courses.filter(row => {
		const key = historyKey(row);
		return row.canPlay && row.required > 0 && !manual[key] && !completed.has(key) && !reachedTarget(row, history[key]);
	});
	state.awaitingSync = courses.filter(row => !manual[historyKey(row)] && row.watched < row.required
		&& reachedTarget(row, history[historyKey(row)])).length;
	state.manualCount = courses.filter(row => manual[historyKey(row)]).length;
	state.remaining = eligible.length;
	if (state.course) {
		const current = courses.find(row => historyKey(row) === historyKey(state.course));
		if (!current) throw new Error("当前课程已从列表中消失，请检查日期范围和登录账号");
		if (manual[historyKey(current)]) {
			await releasePlayer(state);
		} else if (reachedTarget(current, state.record)) {
			await releasePlayer(state);
			completed.add(historyKey(current));
			state.completedKeys = [...completed];
			state.completed = completed.size;
		} else if (current.canPlay && current.required > 0) {
			state.course = current;
			if (state.playerTab != null) {
				state.message = "实际播放或平台回看达标后自动切课";
				return save(state);
			}
			// 视频结束并退出后再读一次，给平台留出结算时间。
			if (Date.now() - state.endedAt < 30000) return save(state);
			if (state.repeats >= 2) return finish(state, "补播两次后时长仍不足，请检查播放器");
			state.repeats++;
			return openCourse(state, current, state.record);
		} else {
			await releasePlayer(state);
		}
		state.course = null;
		state.record = null;
		state.repeats = 0;
	}
	const next = eligible[0];
	if (next) return openCourse(state, next, history[historyKey(next)]);
	if (state.manualCount) return finish(state, "已跳过手动标记的课程，队列已结束");
	if (state.awaitingSync) return finish(state, "本地播放已达标，队列已结束");
	return finish(state, state.completed ? "范围内可回放的课程均已达标" : "所选日期内没有需要补看的回放");
}

async function capturePosition(state) {
	if (state.playerTab == null) return;
	const progress = await chrome.tabs.sendMessage(state.playerTab, { replay: "readPosition" }).catch(() => null);
	await saveProgress(state, progress);
}

// 手动标记独立于播放存档，撤销时原有分段、位置和计时仍然可用。
async function changeManualCompletion(state, message) {
	const { key, course, completed } = message;
	if (typeof key !== "string" || !key.startsWith("replayHistory:") || typeof completed !== "boolean") {
		throw new Error("无法识别课程，请重新打开记录");
	}
	const saved = await chrome.storage.local.get([MANUAL_KEY, key]);
	const manual = saved[MANUAL_KEY] || {};
	if (Boolean(manual[key]) === completed) return;
	if (completed) {
		const source = saved[key] || course;
		if (!source?.title || (!saved[key] && historyKey(course) !== key)) throw new Error("课程已变化，请重新查询");
		manual[key] = { title: source.title, time: source.time, updatedAt: Date.now() };
	} else {
		delete manual[key];
	}
	await chrome.storage.local.set({ [MANUAL_KEY]: manual });
	if (!state?.active) return;
	if (completed && state.course && historyKey(state.course) === key) {
		await capturePosition(state);
		await releasePlayer(state);
		state.course = null;
		state.record = null;
		state.repeats = 0;
		state.playerStatus = "";
		state.message = "已手动标记完成，正在查找下一节";
		await save(state);
	}
	await tick(state);
}

async function tick(state) {
	try {
		await advance(state);
		if (state.failures) {
			state.failures = 0;
			await save(state);
		}
	} catch (error) {
		state.failures++;
		if (state.failures >= 3 || !state.playerTab) {
			await finish(state, "队列已停止。" + error.message);
		} else {
			state.message = "读取失败，将在下次检查时重试。" + error.message;
			await save(state);
		}
	}
}

async function attachPlayer(state) {
	const tab = await chrome.tabs.get(state.playerTab).catch(() => null);
	if (!tab?.url?.startsWith("https://")) return;
	const origin = new URL(tab.url).origin;
	if (!state.redirecting && state.origin !== origin) {
		state.playerTab = null;
		return finish(state, "播放页已离开回放网站，队列已停止");
	}
	state.origin = origin;
	state.redirecting = false;
	await save(state);
	const args = [state.record, state.course.required * 60 - state.record.baseSeconds];
	try {
		await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: monitorReplayVideo, args });
	} catch {
		// 外部播放器可能尚未授权，平台列表仍可提供时长。
		try {
			await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: monitorReplayVideo, args });
		} catch {
			state.playerStatus = "无法连接播放器，请在插件中检查回放网站授权";
			await save(state);
		}
	}
}

async function handle(message, sender) {
	const state = await load();
	if (message.replay === "media") {
		if (!state?.active || sender.tab?.id !== state.playerTab) return;
		await saveProgress(state, message.progress, message.event === "ended");
		if (reachedTarget(state.course, state.record)) {
			await save(state);
			return tick(state);
		}
		if (message.event === "checkpoint") return save(state);
		if (message.event === "ended") {
			await releasePlayer(state);
			state.endedAt = Date.now();
			state.playerStatus = "";
			state.message = "本课最后一段已结束，正在等待平台结算";
			await save(state);
			return tick(state);
		} else {
			const statuses = {
				blocked: "自动起播失败，请在回放页点击播放",
				resumeFailed: "未能定位到上次播放位置，请检查回放分段",
				playing: "",
				playingMuted: "",
				segmentPending: "正在等待播放器切到下一段"
			};
			if (!Object.hasOwn(statuses, message.event)) return;
			state.playerStatus = statuses[message.event];
		}
		return save(state);
	}
	if (sender.url !== chrome.runtime.getURL("popup.html")) return;
	if (message.replay === "listCourses") {
		if (!validRange(message.range)) throw new Error("请检查起止日期");
		const source = { listTab: state?.active ? state.listTab : message.tabId };
		const courses = await readReplayCourses((action, params) => request(source, action, params), message.range);
		return courses.filter(row => row.canPlay && row.required > 0).map(row => ({ ...row, key: historyKey(row) }));
	} else if (message.replay === "markComplete") {
		await changeManualCompletion(state, message);
	} else if (message.replay === "start") {
		if (state?.active) throw new Error("已有回放队列正在运行");
		if (!validRange(message.range)) throw new Error("请检查起止日期");
		const tab = await chrome.tabs.get(message.tabId);
		if (!isPortal(tab.url)) throw new Error("请在学院学生首页的「我的直播」启动回放");
		const next = { listTab: tab.id, windowId: tab.windowId, range: message.range, active: true, completed: 0,
			remaining: 0, failures: 0, repeats: 0, message: "正在查询直播课程" };
		await save(next);
		await chrome.alarms.create(ALARM, { periodInMinutes: 0.5 });
		await tick(next);
	} else if (message.replay === "stop" && state?.active) {
		await capturePosition(state);
		await finish(state, "已停止回放");
	} else if (message.replay === "attach" && state?.active && state.playerTab != null) {
		await attachPlayer(state);
	}
}

// 弹窗和列表直接读取播放器，无需等正在进行的学院查询结束。
async function getProgress(sender) {
	const state = await load();
	if (!state?.active) return null;
	const popup = sender.url === chrome.runtime.getURL("popup.html");
	if (!popup && (sender.tab?.id !== state.listTab || !sender.url?.startsWith(LIST_URL))) return null;
	const position = state.playerTab == null ? null : await chrome.tabs.sendMessage(
		state.playerTab, { replay: "readPosition" }
	).catch(() => null);
	if (position && state.record) {
		position.remainingSeconds = Math.max(0, state.course.required * 60 - state.record.baseSeconds - position.playedSeconds);
	}
	return { title: state.course?.title, time: state.course?.time, position, playerTab: state.playerTab };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
	if (!message.replay || sender.id !== chrome.runtime.id) return;
	if (message.replay === "progress") {
		getProgress(sender).then(respond, () => respond(null));
		return true;
	}
	serialize(() => handle(message, sender)).then(data => respond({ ok: true, data }), error => respond({ error: error.message }));
	return true;
});

chrome.alarms.onAlarm.addListener(alarm => {
	if (alarm.name !== ALARM) return;
	serialize(async () => {
		const state = await load();
		if (state?.active) await tick(state);
		else await chrome.alarms.clear(ALARM);
	});
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
	if (change.status !== "complete") return;
	serialize(async () => {
		const state = await load();
		if (state?.active && tabId === state.playerTab) await attachPlayer(state);
	});
});

chrome.tabs.onRemoved.addListener(tabId => {
	serialize(async () => {
		const state = await load();
		if (!state?.active) return;
		if (tabId === state.playerTab || tabId === state.listTab) {
			await finish(state, "直播列表页或回放页已关闭，队列已停止");
		}
	});
});
