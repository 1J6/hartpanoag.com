/*
	Live Scoring — homepage scoreboard.
	Reads live/scores.json (published from the /scoring/ page) and redraws when it changes.
*/
(function () {
	'use strict';

	var root = document.getElementById('live');
	var body = document.getElementById('live-body');
	if (!root || !body) return;

	var SRC = 'live/scores.json';
	var POLL_MS = 20000;
	var TEAMS = {
		hgc:  { short: 'HGC',  name: 'Hartford Golf Club',     players: ['kf', 'jr'], color: '#1f4f9e' },
		wamp: { short: 'WAMP', name: 'Wampanoag Country Club', players: ['jl', 'sm'], color: '#268a3e' }
	};
	var PLAYERS = {
		kf: { full: 'Kevin Froeb', last: 'Froeb', team: 'hgc' },
		jr: { full: 'James Regan', last: 'Regan', team: 'hgc' },
		jl: { full: 'Jon Lis',     last: 'Lis',   team: 'wamp' },
		sm: { full: 'Steve Morse', last: 'Morse', team: 'wamp' }
	};
	var ORDER = ['kf', 'jr', 'jl', 'sm'];
	var HALVED = '#9a968c';

	var current = null, currentKey = '', tipEl = null;

	// ── Data ────────────────────────────────────────────────

	function int(v, lo, hi) {
		return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi) ? v : null;
	}

	function normalize(raw) {
		raw = raw && typeof raw === 'object' ? raw : {};
		var d = { updated: typeof raw.updated === 'string' ? raw.updated : null, note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : '', pars: [], holes: [] };
		for (var i = 0; i < 18; i++) {
			var h = (raw.holes && raw.holes[i]) || {}, s = h.s || {};
			d.pars.push(int(raw.pars && raw.pars[i], 3, 6));
			d.holes.push({
				r: (h.r === 'hgc' || h.r === 'wamp' || h.r === 'halved') ? h.r : null,
				s: { kf: int(s.kf, 1, 15), jr: int(s.jr, 1, 15), jl: int(s.jl, 1, 15), sm: int(s.sm, 1, 15) }
			});
		}
		return d;
	}

	function summarize(d) {
		var pts = { hgc: 0, wamp: 0 }, lead = 0, flow = [], next = null, anyScore = false, anyPar = false;
		for (var i = 0; i < 18; i++) {
			var h = d.holes[i];
			if (d.pars[i] !== null) anyPar = true;
			for (var k = 0; k < ORDER.length; k++) if (h.s[ORDER[k]] !== null) anyScore = true;
			if (!h.r) { if (next === null) next = i + 1; continue; }
			if (h.r === 'hgc') { pts.hgc++; lead++; }
			else if (h.r === 'wamp') { pts.wamp++; lead--; }
			flow.push({ hole: i + 1, lead: lead, hgc: pts.hgc, wamp: pts.wamp, r: h.r });
		}
		var thru = flow.length;
		return {
			pts: pts, lead: lead, flow: flow, thru: thru, next: next, anyScore: anyScore, anyPar: anyPar,
			state: thru === 0 ? 'pre' : (thru === 18 ? 'final' : 'live'),
			clinched: thru < 18 && Math.abs(lead) > (18 - thru)
		};
	}

	function best(h, team) {
		var ids = TEAMS[team].players, v = null, who = [];
		for (var i = 0; i < ids.length; i++) {
			var s = h.s[ids[i]];
			if (s === null) continue;
			if (v === null || s < v) { v = s; who = [ids[i]]; }
			else if (s === v) who.push(ids[i]);
		}
		return { v: v, who: who };
	}

	function leadText(lead) {
		if (lead === 0) return 'All Square';
		return (lead > 0 ? 'HGC ' : 'WAMP ') + Math.abs(lead) + ' UP';
	}
	function leadCode(lead) { return lead === 0 ? 'AS' : (lead > 0 ? 'H' : 'W') + Math.abs(lead); }
	function leadColor(lead) { return lead === 0 ? HALVED : (lead > 0 ? TEAMS.hgc.color : TEAMS.wamp.color); }

	// ── Rendering ───────────────────────────────────────────

	function teamBlock(team, pts) {
		var t = TEAMS[team];
		return '<div class="sb-team ' + team + '">' +
			'<div><p class="sb-name">' + t.name + '</p>' +
			'<p class="sb-players">' + PLAYERS[t.players[0]].full + ' &middot; ' + PLAYERS[t.players[1]].full + '</p></div>' +
			'<div class="sb-pts" aria-label="' + t.short + ' points: ' + pts + '">' + pts + '</div></div>';
	}

	function scoreboard(sum) {
		var status, sub;
		if (sum.state === 'pre') { status = 'Pre-Match'; sub = 'Sun &middot; Nov 29 &middot; 11 AM'; }
		else if (sum.state === 'final') {
			status = sum.lead === 0 ? 'Match Tied' : (sum.lead > 0 ? 'HGC Wins' : 'WAMP Wins');
			sub = 'Final';
		} else { status = leadText(sum.lead); sub = 'Thru ' + sum.thru; }
		return '<div class="sb">' + teamBlock('hgc', sum.pts.hgc) +
			'<div class="sb-mid"><div class="sb-status">' + status + '</div><div class="sb-sub">' + sub + '</div></div>' +
			teamBlock('wamp', sum.pts.wamp) + '</div>';
	}

	function strip(d, sum) {
		var out = '<div class="live-h"><span>Hole by Hole</span><span class="live-legend">' +
			'<span><i class="sw hgc"></i>HGC won hole</span><span><i class="sw wamp"></i>WAMP won hole</span><span><i class="sw halved"></i>Halved</span></span></div>' +
			'<div class="strip" id="live-strip">';
		var i, r;
		out += '<div class="strip-label">HGC</div>';
		for (i = 0; i < 18; i++) { r = d.holes[i].r; out += '<div class="strip-cell' + (r === 'hgc' ? ' won hgc' : '') + '" data-h="' + i + '"></div>'; }
		out += '<div class="strip-label blank" aria-hidden="true"></div>';
		for (i = 0; i < 18; i++) {
			r = d.holes[i].r;
			out += '<div class="strip-num' + (r ? ' played' : '') + (r === 'halved' ? ' halved' : '') + (sum.state === 'live' && sum.next === i + 1 ? ' next' : '') +
				'" data-h="' + i + '" tabindex="0" role="img" aria-label="' + holeLabel(d, i) + '">' + (i + 1) + '</div>';
		}
		out += '<div class="strip-label">WAMP</div>';
		for (i = 0; i < 18; i++) { r = d.holes[i].r; out += '<div class="strip-cell' + (r === 'wamp' ? ' won wamp' : '') + '" data-h="' + i + '"></div>'; }
		return out + '</div>';
	}

	function resultText(r) {
		return r === 'hgc' ? 'HGC won the hole' : r === 'wamp' ? 'WAMP won the hole' : r === 'halved' ? 'Halved' : 'Not yet played';
	}
	function holeLabel(d, i) { return 'Hole ' + (i + 1) + ': ' + resultText(d.holes[i].r); }

	function holeTip(d, i) {
		var h = d.holes[i], par = d.pars[i], a = best(h, 'hgc'), b = best(h, 'wamp');
		var html = '<b>Hole ' + (i + 1) + (par !== null ? ' &middot; Par ' + par : '') + '</b>' + resultText(h.r);
		if (a.v !== null || b.v !== null) {
			html += '<br>HGC ' + (a.v !== null ? a.v + ' (' + names(a.who) + ')' : '&ndash;') +
				' &middot; WAMP ' + (b.v !== null ? b.v + ' (' + names(b.who) + ')' : '&ndash;');
		}
		return html;
	}
	function names(ids) { return ids.map(function (id) { return PLAYERS[id].last; }).join(', '); }

	function flowChart(sum, width) {
		if (!sum.flow.length) return '';
		var W = Math.max(280, Math.round(width)), H = 210, L = 44, R = 12, T = 14, B = 26;
		var max = 2, i;
		for (i = 0; i < sum.flow.length; i++) max = Math.max(max, Math.abs(sum.flow[i].lead));
		var x = function (hole) { return L + (W - L - R) * hole / 18; };
		var y = function (lead) { return T + (H - T - B) * (max - lead) / (2 * max); };
		var step = max > 4 ? 2 : 1, every = W < 520 ? 3 : 1;
		var s = '<div class="live-h"><span>Match Flow</span><span class="live-legend"><span>Lead after each hole</span></span></div>' +
			'<div class="flow"><svg id="live-flow" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lead after each hole. Currently ' + leadText(sum.lead) + ' through ' + sum.thru + ' holes.">';
		for (var v = -max; v <= max; v += step) {
			s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + (v === 0 ? '#8a857b' : '#ebe6dc') + '" stroke-width="1"/>' +
				'<text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v === 0 ? 'AS' : Math.abs(v) + ' UP') + '</text>';
		}
		s += '<text class="zone" x="' + (L + 8) + '" y="' + (T + 12) + '" fill="#6b665d">HGC AHEAD</text>' +
			'<text class="zone" x="' + (L + 8) + '" y="' + (H - B - 6) + '" fill="#6b665d">WAMP AHEAD</text>';
		for (i = 1; i <= 18; i++) {
			if (i !== 1 && i % every !== 0) continue;
			s += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + i + '</text>';
		}
		var pts = x(0) + ',' + y(0);
		for (i = 0; i < sum.flow.length; i++) pts += ' ' + x(sum.flow[i].hole) + ',' + y(sum.flow[i].lead);
		s += '<polyline points="' + pts + '" fill="none" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
		for (i = 0; i < sum.flow.length; i++) {
			var f = sum.flow[i];
			s += '<circle class="pt" cx="' + x(f.hole) + '" cy="' + y(f.lead) + '" r="5" fill="' + leadColor(f.lead) + '" stroke="#fff" stroke-width="2"/>';
		}
		var colW = (W - L - R) / 18;
		for (i = 0; i < sum.flow.length; i++) {
			s += '<rect class="hit" data-f="' + i + '" x="' + (x(sum.flow[i].hole) - colW / 2) + '" y="' + T + '" width="' + colW + '" height="' + (H - T - B) + '"/>';
		}
		return s + '</svg></div>';
	}

	function flowTip(sum, i) {
		var f = sum.flow[i];
		return '<b>After hole ' + f.hole + '</b>' + leadText(f.lead) + '<br>HGC ' + f.hgc + ' &middot; WAMP ' + f.wamp;
	}

	function scorecard(d, sum) {
		if (!sum.anyScore) return '';
		var i, k, s = '<div class="live-h"><span>Scorecard</span></div><div class="card-wrap"><table class="card"><thead><tr><th class="rowh" scope="col">Hole</th>';
		for (i = 1; i <= 18; i++) s += '<th scope="col">' + i + '</th>';
		s += '</tr></thead><tbody>';
		if (sum.anyPar) {
			s += '<tr class="meta"><th class="rowh" scope="row">Par</th>';
			for (i = 0; i < 18; i++) s += '<td>' + (d.pars[i] !== null ? d.pars[i] : '') + '</td>';
			s += '</tr>';
		}
		for (k = 0; k < ORDER.length; k++) {
			var id = ORDER[k], team = PLAYERS[id].team;
			s += '<tr' + (k === 2 ? ' class="teamgap"' : '') + '><th class="rowh" scope="row"><i class="sw ' + team + '"></i>' + PLAYERS[id].last + '</th>';
			for (i = 0; i < 18; i++) {
				var h = d.holes[i], v = h.s[id];
				if (v === null) { s += '<td></td>'; continue; }
				var counts = best(h, team).v === v, under = d.pars[i] !== null && v < d.pars[i];
				s += '<td' + (counts ? ' class="count ' + team + '"' : '') + '>' + (under ? '<span class="under">' + v + '</span>' : v) + '</td>';
			}
			s += '</tr>';
		}
		s += '<tr class="meta teamgap"><th class="rowh" scope="row">Match</th>';
		var lead = 0, byHole = {};
		for (i = 0; i < sum.flow.length; i++) byHole[sum.flow[i].hole] = sum.flow[i].lead;
		for (i = 1; i <= 18; i++) s += '<td>' + (byHole[i] !== undefined ? leadCode(byHole[i]) : '') + '</td>';
		s += '</tr></tbody></table></div>' +
			'<p class="live-foot" style="text-align:left;margin-top:0.6rem;">Underlined scores are each team’s counting ball' + (sum.anyPar ? '; circled scores are under par' : '') +
			'. Match row: H2 means HGC 2 up, W1 means WAMP 1 up, AS means all square.</p>';
		return s;
	}

	function pillText(sum) {
		if (sum.state === 'pre') return 'Scoring begins Sunday, November 29 at 11:00 AM EST';
		if (sum.state === 'final') return 'Final';
		return 'Live · Thru ' + sum.thru + (sum.clinched ? ' · ' + (sum.lead > 0 ? 'HGC' : 'WAMP') + ' cannot be caught' : '');
	}

	function render() {
		if (!current) return;
		var d = current, sum = summarize(d);
		root.setAttribute('data-state', sum.state);
		var width = body.clientWidth || 600;
		var html = '<div class="live-pill" role="status"><i class="live-dot"></i><span id="live-pill-text"></span></div>' +
			scoreboard(sum) + strip(d, sum) + flowChart(sum, width) + scorecard(d, sum) +
			'<p class="live-note" id="live-note" hidden></p><p class="live-foot" id="live-foot"></p>';
		body.innerHTML = html;
		tipEl = null;
		document.getElementById('live-pill-text').textContent = pillText(sum);
		if (d.note) { var n = document.getElementById('live-note'); n.textContent = d.note; n.hidden = false; }
		var foot = 'This board refreshes on its own.';
		if (d.updated && sum.state !== 'pre') {
			var t = new Date(d.updated);
			if (!isNaN(t)) foot = 'Last update ' + t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '. ' + foot;
		}
		document.getElementById('live-foot').textContent = foot;
		bindTips(d, sum);
	}

	// ── Tooltips ────────────────────────────────────────────

	function showTip(html, target) {
		if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'live-tip'; tipEl.setAttribute('role', 'tooltip'); body.appendChild(tipEl); }
		tipEl.innerHTML = html;
		tipEl.hidden = false;
		var b = body.getBoundingClientRect(), r = target.getBoundingClientRect();
		var left = r.left - b.left + r.width / 2 - tipEl.offsetWidth / 2;
		left = Math.max(0, Math.min(left, b.width - tipEl.offsetWidth));
		var top = r.top - b.top - tipEl.offsetHeight - 8;
		if (top < 0) top = r.bottom - b.top + 8;
		tipEl.style.left = left + 'px';
		tipEl.style.top = top + 'px';
	}
	function hideTip() { if (tipEl) tipEl.hidden = true; }

	function bindTips(d, sum) {
		var stripEl = document.getElementById('live-strip');
		if (stripEl) {
			var over = function (e) {
				var c = e.target.closest ? e.target.closest('[data-h]') : null;
				if (!c) return;
				var i = +c.getAttribute('data-h');
				showTip(holeTip(d, i), stripEl.querySelector('.strip-num[data-h="' + i + '"]'));
			};
			stripEl.addEventListener('mouseover', over);
			stripEl.addEventListener('focusin', over);
			stripEl.addEventListener('click', over);
			stripEl.addEventListener('mouseleave', hideTip);
			stripEl.addEventListener('focusout', hideTip);
		}
		var flowEl = document.getElementById('live-flow');
		if (flowEl) {
			var fover = function (e) {
				var i = e.target.getAttribute && e.target.getAttribute('data-f');
				if (i === null || i === undefined) return;
				showTip(flowTip(sum, +i), flowEl.querySelectorAll('.pt')[+i]);
			};
			flowEl.addEventListener('mouseover', fover);
			flowEl.addEventListener('click', fover);
			flowEl.addEventListener('mouseleave', hideTip);
		}
	}

	// ── Loading and polling ─────────────────────────────────

	function apply(raw) {
		var d = normalize(raw), key = JSON.stringify(d);
		if (key === currentKey) return;
		current = d; currentKey = key;
		render();
	}

	function load() {
		fetch(SRC + '?t=' + Date.now(), { cache: 'no-store' })
			.then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
			.then(apply)
			.catch(function () { if (!current) apply({}); });
	}

	var resizeTimer = null;
	window.addEventListener('resize', function () {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(render, 150);
	});
	document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
	setInterval(function () { if (!document.hidden) load(); }, POLL_MS);

	// Preview hook: lets the scoring page (or a test) draw sample data without publishing it.
	window.__hartpanoagLive = { apply: apply };

	load();
})();
