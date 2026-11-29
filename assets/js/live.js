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
		var d = { updated: typeof raw.updated === 'string' ? raw.updated : null, note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : '', course: typeof raw.course === 'string' ? raw.course.trim().slice(0, 60) : '', pars: [], holes: [] };
		for (var i = 0; i < 18; i++) {
			var h = (raw.holes && raw.holes[i]) || {}, s = h.s || {};
			d.pars.push(int(raw.pars && raw.pars[i], 3, 6));
			d.holes.push({
				r: (h.r === 'hgc' || h.r === 'wamp' || h.r === 'halved') ? h.r : null,
				n: typeof h.n === 'string' ? h.n.trim().slice(0, 600) : '',   // story line written on the scoring page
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
		var i, k, total = 0, where = d.course ? 'Hartford Golf Club, ' + esc(d.course) : '';
		for (i = 0; i < 18; i++) total = (total === null || d.pars[i] === null) ? null : total + d.pars[i];
		if (total !== null) where += (where ? ' · ' : '') + 'Par ' + total;
		var s = '<div class="live-h"><span>Scorecard</span>' + (where ? '<span class="live-legend"><span>' + where + '</span></span>' : '') + '</div><div class="card-wrap"><table class="card"><thead><tr><th class="rowh" scope="col">Hole</th>';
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

	// ── Match story: one entry per hole. The sentence comes from the scoring page's story writer when it
	//    supplied one (h.n), otherwise from the built-in commentary below. Scorer notes are never published. ──

	function esc(str) {
		return String(str).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
	}
	function scoreName(v, par) {
		if (par === null || v === null) return null;
		var diff = v - par;
		return diff <= -3 ? 'albatross' : diff === -2 ? 'eagle' : diff === -1 ? 'birdie' : diff === 0 ? 'par' :
			diff === 1 ? 'bogey' : diff === 2 ? 'double bogey' : diff === 3 ? 'triple bogey' : null;
	}
	function numArticle(v) { return (v === 8 || v === 11) ? 'an ' : 'a '; }
	function withArticle(word) { return (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word; }
	function joinNames(ids) { return ids.map(function (id) { return PLAYERS[id].last; }).join(' and '); }
	var pickCount = {};
	// Rotates through phrasings per call site, so the same line never repeats back to back.
	function pick(key, list) { var n = pickCount[key] || 0; pickCount[key] = n + 1; return list[n % list.length]; }
	var NUM_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

	function buildStory(d) {
		pickCount = {};
		var entries = [], lead = 0, pts = { hgc: 0, wamp: 0 }, played = 0, halved = 0;
		var anyWinner = false, clinched = false, streakTeam = null, streak = 0;
		var total = 0, i;
		for (i = 0; i < 18; i++) if (d.holes[i].r) total++;

		for (i = 0; i < 18; i++) {
			var h = d.holes[i], par = d.pars[i];
			if (!h.r) {
				if (h.n) entries.push({ hole: i + 1, r: null, headline: 'From the course', text: h.n, tag: '' });
				continue;
			}
			var prev = lead;
			played++;
			if (h.r === 'hgc') { pts.hgc++; lead++; } else if (h.r === 'wamp') { pts.wamp++; lead--; } else halved++;
			if (h.r === 'halved') { streakTeam = null; streak = 0; }
			else if (streakTeam === h.r) streak++;
			else { streakTeam = h.r; streak = 1; }

			var remaining = 18 - played;
			var isLast = played === 18;
			var a = best(h, 'hgc'), b = best(h, 'wamp');
			var T = h.r === 'halved' ? null : TEAMS[h.r].short;
			var leader = lead > 0 ? 'HGC' : 'WAMP', trailer = lead > 0 ? 'WAMP' : 'HGC';
			var hi = Math.max(pts.hgc, pts.wamp), lo = Math.min(pts.hgc, pts.wamp), n = Math.abs(lead);
			var text, tag = '';

			// What happened on the hole
			if (h.r !== 'halved') {
				var w = h.r === 'hgc' ? a : b, l = h.r === 'hgc' ? b : a, other = h.r === 'hgc' ? 'WAMP' : 'HGC';
				if (w.v !== null && l.v !== null && w.v < l.v) {
					var nm = scoreName(w.v, par), many = w.who.length > 1, N = joinNames(w.who);
					var numW = numArticle(w.v) + w.v, numL = numArticle(l.v) + l.v;
					if (nm === 'birdie' || nm === 'eagle' || nm === 'albatross') {
						var A = withArticle(nm), cap = A.charAt(0).toUpperCase() + A.slice(1);
						text = pick('p1', [
							N + (many ? ' both pour in ' : ' pours in ') + A + ' and ' + other + '’s ' + l.v + ' is not enough.',
							cap + ' from ' + N + '! ' + other + ' can only answer with ' + numL + '.',
							N + (many ? ' both make ' : ' makes ') + A + ' to take the hole from ' + other + ', who post ' + numL + '.'
						]);
						tag = nm;
					} else if (nm === 'par') {
						text = pick('p2', [
							'A steady par from ' + N + ' is enough as ' + other + ' slip to ' + numL + '.',
							N + (many ? ' both make' : ' makes') + ' par and ' + other + ' cannot match it, carding ' + numL + '.',
							'Par wins the hole for ' + N + '. ' + other + ' can do no better than ' + numL + '.'
						]);
					} else if (nm) {
						text = pick('p3', [
							'Not pretty, but it counts. ' + N + '’s ' + nm + ' beats ' + other + '’s ' + l.v + '.',
							N + (many ? ' win' : ' wins') + ' a scrappy hole with ' + withArticle(nm) + ' as ' + other + ' take ' + l.v + '.'
						]);
					} else {
						text = pick('p4', [
							N + (many ? ' both card ' : ' cards ') + numW + ' to beat ' + other + '’s best of ' + l.v + '.',
							N + '’s ' + w.v + ' takes the hole. ' + other + ' can do no better than ' + numL + '.'
						]);
					}
				} else {
					text = pick('p5', [T + ' take the hole.', 'The hole goes to ' + T + '.']);
				}
			} else if (a.v !== null && b.v !== null && a.v === b.v) {
				var hn = scoreName(a.v, par);
				if (hn === 'par') text = pick('p6', ['Pars all round. Nobody gives an inch.', 'Par meets par and the standoff continues.', 'Two pars, no damage done.']);
				else if (hn === 'birdie' || hn === 'eagle') {
					text = pick('p7', [hn.charAt(0).toUpperCase() + hn.slice(1) + ' answers ' + hn + '! The hole is halved.', 'Both sides make ' + hn + ' and the hole is still halved.']);
					tag = hn + 's';
				}
				else if (hn) text = pick('p8', ['Matching ' + (hn === 'bogey' ? 'bogeys' : hn + 's') + '. Both sides will want that one back.', 'A scrappy half in ' + (hn === 'bogey' ? 'bogeys' : hn + 's') + '.']);
				else text = 'Both sides post ' + numArticle(a.v) + a.v + ' and the hole is halved.';
			} else {
				text = pick('p9', ['The hole is halved.', 'Honors even on this one.']);
			}

			// Where the match stands
			var toPlay = remaining > 0 ? ' with ' + remaining + ' to play' : '';
			if (isLast) {
				text += lead === 0 ? ' The match finishes level at ' + hi + '–' + lo + '.' :
					' ' + leader + ' win it ' + hi + '–' + lo + ', and the chalices go to ' + TEAMS[lead > 0 ? 'hgc' : 'wamp'].name + '.';
			} else {
				text += lead === 0 ? ' All square at ' + hi + '–' + lo + toPlay + '.' : ' ' + leader + ' lead ' + hi + '–' + lo + toPlay + '.';
				if (remaining <= 3 && n <= remaining) {
					text += lead === 0 ? pick('p10', [' This one is going to the wire.', ' It could not be tighter.'])  :
						n === remaining ? ' ' + trailer + ' must win every hole left just to tie.' :
						pick('p11', [' ' + trailer + ' are running out of holes.', ' The chalices are still up for grabs.']);
				}
			}

			// Headline
			var headline, justClinched = !clinched && !isLast && n > remaining;
			if (justClinched) clinched = true;
			if (isLast) headline = lead === 0 ? 'Honors even after 18' : leader + ' win the Hartpanoag Classic';
			else if (justClinched) headline = pick('p12', [leader + ' cannot be caught', 'Out of reach: ' + leader + ' clinch it']);
			else if (h.r === 'halved') {
				headline = lead === 0 ? pick('p13', ['Nothing between them', 'Still deadlocked', 'Neither side blinks'])  :
					pick('p14', [leader + ' hold firm', 'No change: ' + leader + ' stay ' + n + ' UP', trailer + ' cannot find a way through']);
			}
			else if (streak >= 3) headline = pick('p15', [(NUM_WORDS[streak] || streak) + ' in a row for ' + T, T + ' are on a run: ' + streak + ' straight']);
			else if (prev === 0 && !anyWinner) headline = pick('p16', [T + ' draw first blood', 'First strike to ' + T]);
			else if (prev === 0) headline = pick('p17', [T + ' take the lead', T + ' edge in front', T + ' nose ahead']);
			else if (lead === 0) headline = pick('p18', ['All square!', T + ' level the match', 'Back to all square']);
			else if (n > Math.abs(prev)) headline = pick('p19', [T + ' go ' + n + ' UP', T + ' stretch the lead', 'The gap grows to ' + n]);
			else headline = pick('p20', [T + ' claw one back', T + ' chip away at the lead', 'The lead is cut to ' + n]);
			if (h.r !== 'halved') anyWinner = true;

			// A line written on the scoring page replaces the built-in sentence; the headline and tag stay rule-based.
			entries.push({ hole: i + 1, r: h.r, headline: headline, text: h.n || text, tag: tag });
		}

		// Opening paragraph
		var lede = '';
		if (played > 0) {
			var top = Math.max(pts.hgc, pts.wamp), bot = Math.min(pts.hgc, pts.wamp), who = lead > 0 ? 'HGC' : 'WAMP';
			var halvedTxt = halved === 0 ? '' : ' ' + (NUM_WORDS[halved] || halved) + (halved === 1 ? ' hole has' : ' holes have') + ' been halved.';
			if (played === 18) {
				lede = (lead === 0 ? 'The Hartpanoag Classic finishes level at ' + top + '–' + bot + '.' : who + ' win the Hartpanoag Classic, ' + top + '–' + bot + '.') +
					(halved ? ' ' + (NUM_WORDS[halved] || halved) + (halved === 1 ? ' hole was' : ' holes were') + ' halved.' : '');
			} else {
				lede = 'Through ' + played + (played === 1 ? ' hole' : ' holes') + ', ' +
					(lead === 0 ? 'the match is all square at ' + top + '–' + bot + '.' : who + ' lead ' + top + '–' + bot + '.') + halvedTxt +
					(streak >= 2 ? ' ' + TEAMS[streakTeam].short + ' have won the last ' + streak + ' holes.' : '') +
					(clinched ? ' ' + who + ' can no longer be caught.' : ' ' + (NUM_WORDS[18 - played] || (18 - played)) + (18 - played === 1 ? ' hole remains.' : ' holes remain.'));
			}
		}
		entries.reverse();   // newest first
		return { lede: lede, entries: entries };
	}

	var storyOpen = false, STORY_SHOWN = 4;

	function storyBlock(d) {
		var st = buildStory(d);
		if (!st.entries.length) return '';
		var s = '<div class="live-h"><span>Match Story</span><span class="live-legend"><span>Newest first</span></span></div>';
		if (st.lede) s += '<p class="story-lede">' + esc(st.lede) + '</p>';
		s += '<div class="story">';
		for (var i = 0; i < st.entries.length; i++) {
			var e = st.entries[i];
			s += '<div class="story-item"' + (!storyOpen && i >= STORY_SHOWN ? ' hidden' : '') + '>' +
				'<div class="story-badge ' + (e.r || 'none') + '" aria-hidden="true">' + e.hole + '</div><div class="story-main">' +
				'<p class="story-head"><span class="story-hole">Hole ' + e.hole + '</span>' + esc(e.headline) +
				(e.tag ? '<span class="story-tag">' + esc(e.tag) + '</span>' : '') + '</p>' +
				(e.text ? '<p class="story-text">' + esc(e.text) + '</p>' : '') +
				'</div></div>';
		}
		s += '</div>';
		if (st.entries.length > STORY_SHOWN) {
			s += '<button type="button" class="story-more" id="story-more">' +
				(storyOpen ? 'Show fewer updates' : 'Show all ' + st.entries.length + ' updates') + '</button>';
		}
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
			scoreboard(sum) + strip(d, sum) + storyBlock(d) + flowChart(sum, width) + scorecard(d, sum) +
			'<p class="live-note" id="live-note" hidden></p><p class="live-foot" id="live-foot"></p>';
		body.innerHTML = html;
		tipEl = null;
		document.getElementById('live-pill-text').textContent = pillText(sum);
		if (d.note) { var n = document.getElementById('live-note'); n.textContent = d.note; n.hidden = false; }
		var foot = sum.state === 'final' ? 'Final result.' : 'This board refreshes on its own.';
		if (d.updated && sum.state !== 'pre') {
			var t = new Date(d.updated);
			if (!isNaN(t)) foot = 'Last update ' + t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '. ' + foot;
		}
		document.getElementById('live-foot').textContent = foot;
		var more = document.getElementById('story-more');
		if (more) more.addEventListener('click', function () { storyOpen = !storyOpen; render(); });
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
