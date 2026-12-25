// 在学院页面的隔离环境中执行，查询和打开回放都沿用「我的直播」的登录会话。
export async function requestReplayData(action, params) {
	try {
		if (location.origin !== "https://nfu.edu-xl.com") return { error: "学院页面已离开" };
		const path = "/DirectBroadcastStuCJ/DirectBroadcastStu/";
		const response = await fetch(path + action, {
			method: "POST",
			credentials: "same-origin",
			headers: { "X-Requested-With": "XMLHttpRequest" },
			body: new URLSearchParams(params),
			cache: "no-store",
			signal: AbortSignal.timeout(15000)
		});
		if (!response.ok) throw new Error();
		const data = await response.json();
		if (data.state === false) return { error: String(data.msg || "平台未能处理请求") };
		if (action === "GetDirectPlayString") {
			if (!data.state || !data.msg) return { error: "平台未返回回放地址" };
			return { url: new URL(data.msg, location.href).href };
		}
		if (!Array.isArray(data.rows) || !Number.isInteger(Number(data.total)) || data.total == null || data.total === "") {
			return { error: "直播列表格式已变化，请在平台重新查询" };
		}
		// 只向后台返回排队所需字段。
		return { total: Number(data.total), rows: data.rows.map(row => ({
			id: row.DetailID, student: row.Student_id, title: row.DBName, date: String(row.DBTime).slice(0, 10),
			time: row.DBTime, count: row.PlayLearnCount,
			canPlay: row.DBStatus === 2 && !row.PlayMessage,
			watched: row.PlayLearnTime, required: row.DBTotalTime
		})) };
	} catch {
		return { error: "无法读取平台数据，请检查网络和学院登录状态" };
	}
}

export function validRange(range) {
	const validDay = value => {
		if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
		const day = new Date(value + "T00:00:00Z");
		return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value);
	};
	return validDay(range?.start) && validDay(range.end) && range.start <= range.end;
}

export async function readReplayCourses(request, range) {
	const courses = new Map();
	let offset = 0;
	for (let page = 1; ; page++) {
		const { total, rows } = await request("GetDirectDetailList", {
			dbCourseName: "", selectType: 0, pageSize: 500, pageIndex: page,
			startDate: range.start + " 00:00", endDate: range.end + " 23:59"
		});
		if (total < 0 || (!rows.length && offset < total)) throw new Error("直播列表分页不完整，请重新查询");
		for (const row of rows) {
			if (row.id == null || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error("平台课程标识或日期无法识别");
			if (courses.has(String(row.id))) throw new Error("直播列表在翻页时发生变化，请重新查询");
			const watched = Number(row.watched);
			const required = Number(row.required);
			if (row.canPlay && [row.watched, row.required].some(n => n == null || String(n).trim() === "" || !Number.isFinite(Number(n)) || Number(n) < 0)) {
				throw new Error("平台回看时长无法识别，请查看直播列表");
			}
			courses.set(String(row.id), { ...row, watched, required });
		}
		offset += rows.length;
		if (offset >= total) break;
	}
	return [...courses.values()].filter(row => row.date >= range.start && row.date <= range.end);
}

// 注入回放页，ClassIn 的一节课程可以包含多个 Video.js 分段。
export function monitorReplayVideo(record = {}, targetSeconds = Infinity) {
	if (globalThis.__nfuReplayMonitor) return;
	globalThis.__nfuReplayMonitor = true;
	const classIn = location.hostname === "live.eeo.cn";
	let video;
	let segment;
	let started = false;
	let attempting = false;
	let triedButton = false;
	let failures = 0;
	let endedTimer;
	let terminal = false;
	let generation = 0;
	const selected = () => classIn ? document.querySelector(".segment-list .segment-active") : null;
	let playedSeconds = record.playedSeconds || 0;
	let savedSeconds = playedSeconds;
	let intervalStart;
	let resume = !record.finished && (record.position > 0 || record.segment > 1) ? record : null;
	let switchingSource = false;
	let resumeAttempts = 0;

	function checkpoint() {
		const part = segment?.parentElement ? [...segment.parentElement.querySelectorAll(".segment")].indexOf(segment) + 1 : 1;
		return {
			playedSeconds, segment: Math.max(1, part),
			position: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : null
		};
	}

	function report(event) {
		const progress = resume ? null : checkpoint();
		if (progress) savedSeconds = playedSeconds;
		chrome.runtime.sendMessage({ replay: "media", event, progress }).catch(() => {});
	}

	// 每次连续播放取媒体进度与实际经过时间的较小值，跳转、暂停和换源都重新取起点。
	function sample() {
		if (!intervalStart || video.seeking || resume) return;
		const media = video.currentTime - intervalStart.position;
		const elapsed = (performance.now() - intervalStart.time) / 1000;
		if (media < 0 || !Number.isFinite(media)) return;
		playedSeconds = Math.max(playedSeconds, intervalStart.previous + Math.min(media, elapsed));
		if (playedSeconds - savedSeconds >= 5 || (savedSeconds < targetSeconds && playedSeconds >= targetSeconds)) {
			report("checkpoint");
		}
	}

	function interrupt(event) {
		if (event.type !== "seeking") sample();
		intervalStart = null;
		if (!resume && !video.ended && !video.seeking && video.readyState) report("checkpoint");
	}

	function restorePosition() {
		if (!resume) return false;
		if (++resumeAttempts > 20) {
			resume = null;
			report("resumeFailed");
			return false;
		}
		if (classIn && (resume.segment > 1 || selected())) {
			const parts = document.querySelectorAll(".segment-list .segment");
			const target = parts[resume.segment - 1];
			if (!target || switchingSource) return true;
			if (selected() !== target) {
				switchingSource = true;
				target.click();
				return true;
			}
		}
		if (!video.readyState || !Number.isFinite(video.duration) || video.duration <= 0) return true;
		const position = Math.min(resume.position, Math.max(0, video.duration - 0.1));
		if (position > 0) {
			try {
				video.currentTime = position;
			} catch {
				return true;
			}
		}
		segment = selected();
		resume = null;
		return false;
	}
	// 只有弹窗或学院列表可见时才按需采样，暂停和缓冲期间直接读取视频位置。
	const readPosition = (message, sender, reply) => {
		if (message.replay !== "readPosition" || sender.id !== chrome.runtime.id || !video?.isConnected) return;
		sample();
		const active = selected();
		const segments = active ? [...active.parentElement.querySelectorAll(".segment")] : [];
		let status = video.muted ? "静音播放中" : "播放中";
		if (video.error) status = "播放出错";
		else if (video.ended) status = "本段已结束";
		else if (video.seeking || video.readyState < 3) status = "缓冲中";
		else if (video.paused) status = "已暂停";
		reply({
			...checkpoint(), restoring: Boolean(resume),
			segment: segments.indexOf(active) + 1, total: segments.length, status
		});
	};
	chrome.runtime.onMessage.addListener(readPosition);
	const playing = () => {
		if (resume || video.seeking) return;
		segment = selected();
		if (!intervalStart) {
			intervalStart = { previous: playedSeconds, position: video.currentTime, time: performance.now() };
		}
		if (!started) report(video.muted ? "playingMuted" : "playing");
		started = true;
	};
	const ended = () => {
		if (terminal || endedTimer || !video.ended) return;
		sample();
		intervalStart = null;
		const finishedSegment = segment;
		// 平台可能自行切段，给它一次先行切换的机会，避免重复点击。
		endedTimer = setTimeout(() => {
			endedTimer = null;
			if (!video.ended || selected() !== finishedSegment) return;
			const next = finishedSegment?.nextElementSibling;
			if (next?.matches(".segment")) {
				if (playedSeconds > savedSeconds) report("checkpoint");
				next.click();
				if (selected() === finishedSegment) report("segmentPending");
				return;
			}
			terminal = true;
			report("ended");
		}, 800);
	};
	const play = async () => {
		if (!video || started || attempting || video.ended || !video.paused || failures >= 3) return;
		const target = video;
		const attempt = generation;
		attempting = true;
		try {
			const button = classIn && target.closest(".video-js")?.querySelector(".vjs-big-play-button");
			if (!triedButton && button?.getClientRects().length) {
				triedButton = true;
				button.click();
				return;
			}
			await target.play();
		} catch (error) {
			if (attempt !== generation) return;
			if (error.name === "NotAllowedError" && !target.muted) {
				target.muted = true;
				try {
					await target.play();
					return;
				} catch { /* 后续检查允许就绪稍晚的播放器重试。 */ }
			}
			if (attempt === generation && ++failures === 3) report("blocked");
		} finally {
			if (attempt === generation) attempting = false;
		}
	};
	const reset = () => {
		generation++;
		intervalStart = null;
		clearTimeout(endedTimer);
		endedTimer = null;
		started = attempting = triedButton = terminal = false;
		failures = 0;
	};
	const metadata = () => {
		reset();
		switchingSource = false;
	};
	const listeners = {
		playing, ended, loadedmetadata: metadata, timeupdate: sample,
		seeking: interrupt, waiting: interrupt, pause: interrupt, emptied: reset
	};
	const detach = () => {
		for (const [type, handler] of Object.entries(listeners)) video?.removeEventListener(type, handler);
	};
	const inspect = () => {
		const main = [...document.querySelectorAll("video")].filter(node =>
			!node.srcObject && node.getBoundingClientRect().width > 0
		).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
		if (!main) return;
		const active = selected();
		if (main !== video) {
			detach();
			reset();
			video = main;
			segment = active;
			video.playbackRate = 1;
			if (video.readyState) switchingSource = false;
			for (const [type, handler] of Object.entries(listeners)) video.addEventListener(type, handler);
		} else if (active !== segment) {
			// 目录先变、视频源后变时，旧段的 ended 不能结束新段。
			if (video.ended) return;
			reset();
			segment = active;
		}
		if (restorePosition()) return;
		if (video.ended) {
			ended();
		} else if (video.paused) {
			void play();
		} else if (video.readyState >= 3) {
			playing();
		}
	};
	inspect();
	const timer = setInterval(inspect, 1500);
	window.addEventListener("pagehide", () => {
		if (video && !resume && !terminal && !video.seeking && video.readyState) {
			sample();
			report("checkpoint");
		}
		clearInterval(timer);
		chrome.runtime.onMessage.removeListener(readPosition);
		detach();
		reset();
		delete globalThis.__nfuReplayMonitor;
	}, { once: true });
}
