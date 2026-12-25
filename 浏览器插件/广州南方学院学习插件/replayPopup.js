const replayForm = document.querySelector("#replayForm");
const startDate = document.querySelector("#replayStart");
const endDate = document.querySelector("#replayEnd");
const startButton = document.querySelector("#startReplay");
const stopButton = document.querySelector("#stopReplay");
const allowButton = document.querySelector("#allowPlayer");
const statusText = document.querySelector("#replayStatus");
let playerPermission;
let renderVersion = 0;

function getRange() {
	return { start: startDate.value, end: endDate.value };
}

async function showReplay(state) {
	const version = ++renderVersion;
	const active = Boolean(state?.active);
	startButton.disabled = active;
	stopButton.disabled = !active;
	startDate.disabled = endDate.disabled = active;
	allowButton.hidden = true;
	if (active) {
		startDate.value = state.range.start;
		endDate.value = state.range.end;
	}
	const course = state?.course;
	const parts = [];
	if (course && active) {
		parts.push(course.title);
		const checked = state.checkedAt ? new Date(state.checkedAt).toLocaleTimeString("zh-CN", { hour12: false }) : "";
		parts.push("平台回看 " + course.watched + "/" + course.required + " 分钟" + (checked ? "　查询于 " + checked : ""));
	}
	parts.push(state?.message || "日期包含起止当天。启动后请保留学院页和回放页。");
	if (active && state.playerStatus) parts.push(state.playerStatus);
	if (state?.historyError) parts.push("本地保存失败，下次可能需要手动定位播放位置");
	if (state) parts.push("本次已完成 " + state.completed + " 节" + (active ? "，待达标 " + state.remaining + " 节" : ""));
	if (active && state.manualCount) parts.push("已跳过手动标记的 " + state.manualCount + " 节回放");
	if (state?.awaitingSync) parts.push("上次查询时有 " + state.awaitingSync + " 节本地已达标，待平台确认");
	statusText.textContent = parts.join("\n");
	if (!active || !state.origin || state.playerTab == null) return;
	const permission = { origins: [state.origin + "/*"] };
	if (!await chrome.permissions.contains(permission) && version === renderVersion) {
		playerPermission = permission;
		allowButton.textContent = "启用 " + new URL(state.origin).hostname + " 的自动播放";
		allowButton.hidden = false;
	}
}

async function command(message) {
	const result = await chrome.runtime.sendMessage(message);
	if (result?.error || !result?.ok) throw new Error(result?.error || "回放队列未响应");
	return result.data;
}

function checkDates() {
	endDate.setCustomValidity(startDate.value > endDate.value ? "结束日期不能早于开始日期" : "");
}

replayForm.addEventListener("input", checkDates);
replayForm.addEventListener("change", async () => {
	checkDates();
	if (replayForm.checkValidity()) {
		try {
			await chrome.storage.local.set({ replayRange: getRange() });
		} catch {
			statusText.textContent = "日期设置保存失败，请重试";
		}
	}
});

replayForm.addEventListener("submit", async event => {
	event.preventDefault();
	startButton.disabled = true;
	try {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		await chrome.storage.local.set({ replayRange: getRange() });
		await command({ replay: "start", tabId: tab.id, range: getRange() });
	} catch (error) {
		startButton.disabled = false;
		statusText.textContent = error.message;
	}
});

stopButton.addEventListener("click", async () => {
	stopButton.disabled = true;
	try {
		await command({ replay: "stop" });
	} catch (error) {
		stopButton.disabled = false;
		statusText.textContent = error.message;
	}
});

allowButton.addEventListener("click", async () => {
	try {
		if (await chrome.permissions.request(playerPermission)) {
			await command({ replay: "attach" });
		} else {
			statusText.textContent = "可在回放页手动点击播放，队列会继续检查平台时长";
		}
	} catch (error) {
		statusText.textContent = error.message;
	}
});

chrome.storage.onChanged.addListener((changes, area) => {
	if (area === "session" && changes.replayQueue) showReplay(changes.replayQueue.newValue);
});

(async () => {
	const { replayRange } = await chrome.storage.local.get("replayRange");
	if (replayRange) {
		startDate.value = replayRange.start;
		endDate.value = replayRange.end;
	}
	await showReplay((await chrome.storage.session.get("replayQueue")).replayQueue);
})().catch(() => { statusText.textContent = "无法读取回放设置，请重新打开插件"; });
