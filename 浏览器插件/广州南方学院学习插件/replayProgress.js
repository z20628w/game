// 弹窗和「我的直播」共用同一份播放器读数。只有界面可见时才向播放页取值。
(() => {
	const popup = location.protocol === "chrome-extension:";
	const position = popup ? document.getElementById("replayPosition") : document.createElement("span");
	let timer;
	let revision = 0;
	let playingCard;
	let playingKey;
	const updatedFields = new Map();

	function formatTime(value) {
		if (!Number.isFinite(value) || value < 0) return "--:--";
		const seconds = Math.floor(value);
		const hours = Math.floor(seconds / 3600);
		const pad = n => String(n).padStart(2, "0");
		return (hours ? hours + ":" : "") + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
	}

	function formatPosition(data) {
		if (data.restoring) return "正在恢复上次播放位置";
		const part = data.total > 1 ? "第 " + data.segment + "/" + data.total + " 段　" : "";
		let text = data.status + "　" + part + formatTime(data.position) + " / " + formatTime(data.duration);
		if (popup && Number.isFinite(data.remainingSeconds)) {
			text += "\n本地累计播放 " + formatTime(data.playedSeconds) + "　还需 " + formatTime(Math.ceil(data.remainingSeconds));
		}
		return text;
	}

	function setupHistory() {
		const details = document.getElementById("replayHistory");
		const list = document.getElementById("historyList");
		const findButton = document.getElementById("findReplayCourses");
		const message = document.getElementById("historyMessage");
		const hint = message.textContent;
		let courses = null;
		let busy = false;
		let renderId = 0;

		async function changeMark(key, course, completed) {
			if (busy) return;
			busy = true;
			try {
				await command({ replay: "markComplete", key, course, completed });
				message.textContent = completed ? "已在本地标记完成，连续回放会跳过此课。" : "已撤销标记，将按实际观看记录排队。";
			} catch (error) {
				message.textContent = error.message;
			} finally {
				busy = false;
				await renderHistory();
			}
		}

		async function renderHistory() {
			if (!details.open) return;
			const id = ++renderId;
			try {
				const saved = await chrome.storage.local.get(null);
				if (id !== renderId) return;
				const manual = saved.replayManualCompleted || {};
				const keys = new Set([...Object.keys(saved).filter(key => key.startsWith("replayHistory:")), ...Object.keys(manual)]);
				const recent = key => saved[key]?.updatedAt ?? manual[key]?.updatedAt ?? 0;
				const entries = courses ?? [...keys].sort((a, b) => recent(b) - recent(a)).map(key => ({ key }));
				const items = entries.map(course => {
					const key = course.key;
					const record = saved[key];
					const marked = Boolean(manual[key]);
					const done = (record && record.baseSeconds + record.playedSeconds >= record.requiredSeconds)
						|| (course.required > 0 && course.watched >= course.required);
					const item = document.createElement("li");
					const info = document.createElement("span");
					const lines = [course.title || record?.title || manual[key].title];
					if (record) {
						lines.push("第 " + record.segment + " 段 " + formatTime(record.position) + "　累计播放 " + formatTime(record.playedSeconds));
					} else if (courses) {
						lines.push("平台回看 " + course.watched + "/" + course.required + " 分钟");
					}
					if (marked) lines.push("已手动完成");
					else if (done) lines.push("已达标");
					info.textContent = lines.join("\n");
					item.append(info);
					if (marked || !done) {
						const button = document.createElement("button");
						button.type = "button";
						button.disabled = busy;
						button.textContent = marked ? "撤销标记" : "标记已完成";
						button.setAttribute("aria-label", button.textContent + " " + lines[0]);
						button.addEventListener("click", () => {
							if (busy) return;
							button.disabled = true;
							return changeMark(key, course, !marked);
						});
						item.append(button);
					}
					return item;
				});
				list.replaceChildren(...items);
				if (!items.length) list.textContent = courses ? "所选日期内没有可回放的课程" : "暂无本地回放记录";
			} catch {
				list.textContent = "读取本地回放记录失败";
			}
		}
		function showLocal() {
			courses = null;
			findButton.textContent = "查找所选日期内的回放";
			message.textContent = hint;
			renderHistory();
		}
		findButton.addEventListener("click", async () => {
			if (courses) return showLocal();
			if (!replayForm.reportValidity()) return;
			const range = getRange();
			findButton.disabled = true;
			message.textContent = "正在查询学院回放列表…";
			try {
				const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
				const data = await command({ replay: "listCourses", range, tabId: tab?.id });
				const current = getRange();
				if (current.start !== range.start || current.end !== range.end) return showLocal();
				courses = data;
				findButton.textContent = "返回本地记录";
				message.textContent = hint;
				await renderHistory();
			} catch (error) {
				message.textContent = error.message;
			} finally {
				findButton.disabled = false;
			}
		});
		document.getElementById("replayForm").addEventListener("input", showLocal);
		details.addEventListener("toggle", renderHistory);
		chrome.storage.onChanged.addListener((changes, area) => {
			if (area === "local" && Object.keys(changes).some(key => key.startsWith("replayHistory:") || key === "replayManualCompleted")) {
				renderHistory();
			}
		});
	}

	function courseKey(title, time) {
		return JSON.stringify([title?.trim(), time?.trim()]);
	}

	function cardKey(card) {
		const title = card.querySelector(".liveBroadcast-item-name")?.textContent;
		const time = card.querySelector(".liveBroadcast-time-text")?.textContent;
		return title && time ? courseKey(title, time) : null;
	}

	function findCards() {
		const cards = new Map();
		for (const card of document.querySelectorAll(".app-liveBroadcast-list > li")) {
			const key = cardKey(card);
			if (!key) continue;
			cards.set(key, cards.has(key) ? null : card);
		}
		return cards;
	}

	// 学院按行号复用节点。翻页时仅还原插件写入且仍原样保留的文字。
	function clearReusedCards() {
		for (const [field, entry] of updatedFields) {
			if (!field.isConnected || field.firstChild !== entry.node || field.textContent !== entry.value) {
				updatedFields.delete(field);
			} else if (cardKey(entry.card) !== entry.key) {
				field.textContent = entry.original;
				updatedFields.delete(field);
			}
		}
		if (playingCard && (!playingCard.isConnected || cardKey(playingCard) !== playingKey)) {
			playingCard = null;
			position.remove();
		}
	}

	function updateField(card, field, value) {
		if (field.textContent === value) return;
		const original = updatedFields.get(field)?.original ?? field.textContent;
		field.textContent = value;
		updatedFields.set(field, { card, key: cardKey(card), original, value, node: field.firstChild });
	}

	function syncRecords(records) {
		const cards = findCards();
		for (const record of records) {
			const card = cards.get(courseKey(record.title, record.time));
			if (!card || !Number.isFinite(record.watched) || !(record.required > 0)) continue;
			for (const label of card.querySelectorAll(".liveBroadcast-duration-label")) {
				const field = label.nextElementSibling;
				if (!field?.matches(".liveBroadcast-duration-num")) continue;
				const name = label.textContent.replace(/[\s：:]/g, "");
				if (name === "回看时长") updateField(card, field, record.watched + "/" + record.required);
				if (name === "回看次数" && record.count != null) updateField(card, field, String(record.count));
			}
		}
	}

	function show(data) {
		position.hidden = !data?.position;
		if (!popup) {
			const key = data?.title && courseKey(data.title, data.time);
			if (!playingCard || key !== playingKey) {
				playingKey = key;
				playingCard = key && findCards().get(key);
			}
			const row = playingCard?.querySelector(".liveBroadcast-left-top");
			if (!row || !data.position) {
				position.remove();
				return;
			}
			if (position.parentElement !== row) row.append(position);
		}
		if (data?.position) position.textContent = formatPosition(data.position);
	}

	async function refresh() {
		const current = ++revision;
		clearTimeout(timer);
		if (document.hidden) return;
		const data = await chrome.runtime.sendMessage({ replay: "progress" }).catch(() => null);
		if (revision !== current) return;
		show(data);
		if (data) timer = setTimeout(refresh, 1000);
	}

	if (popup) {
		setupHistory();
		chrome.storage.onChanged.addListener((changes, area) => {
			if (area === "session" && changes.replayQueue) refresh();
		});
	} else {
		position.style.cssText = "margin-left:12px;color:#1858bc;font-size:13px;font-variant-numeric:tabular-nums";
		const observer = new MutationObserver(clearReusedCards);
		observer.observe(document.body, { childList: true, characterData: true, subtree: true });
		window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
		chrome.runtime.onMessage.addListener((message, sender) => {
			if (sender.id !== chrome.runtime.id || message.replay !== "records") return;
			syncRecords(message.records);
			refresh();
		});
	}
	document.addEventListener("visibilitychange", refresh);
	refresh();
})();
