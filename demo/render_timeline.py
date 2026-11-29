"""Build a standalone synthetic-only OpenPaw expert review page; no network/dependencies."""
from __future__ import annotations

import argparse
import hashlib
from collections import Counter, defaultdict
from datetime import datetime
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "fixtures" / "fictional-week.jsonl"
KIND = {
    "measurement": "Measurement", "observation": "Observation", "context": "Context",
    "trigger": "Trigger", "intervention": "Action", "expert_annotation": "Example question",
}
EPISODE_NAMES = {
    "ep-bike": "Bicycle encounter", "ep-dog-a": "First dog encounter",
    "ep-dog-b": "Second dog encounter",
}


def read_fixture():
    import json
    records = [json.loads(s) for s in FIXTURE.read_text(encoding="utf-8").splitlines() if s]
    ids = [e["event_id"] for e in records]
    if len(ids) != len(set(ids)) or len(records) != 45:
        raise ValueError("Expected 45 unique fictional events")
    if any(e.get("dog_id") != "fictional-dog-001" or
           e.get("provenance") != {"origin": "simulated", "source_id": "openpaw-fictional-week-v0"}
           for e in records):
        raise ValueError("Refusing to render unverified or real health records")
    if any(e["event_type"] not in KIND or e["timestamp"][-1] != "Z" for e in records):
        raise ValueError("Unsupported event or ambiguous timezone")
    return records


def human_label(event):
    payload = event["payload"]
    key = {"measurement": "metric", "observation": "behavior", "context": "label",
           "trigger": "category", "intervention": "action", "expert_annotation": "role"}[event["event_type"]]
    return str(payload.get(key, "Unknown")).replace("_", " ").title()


def event_card(e):
    p = e["payload"]
    name = escape(human_label(e))
    value = f'<b class="measure">{escape(str(p["value"]))} {escape(str(p.get("unit", "")))}</b>' if "value" in p else ""
    note = f'<p class="event-note">{escape(str(p["note"]))}</p>' if p.get("note") else ""
    timestamp = datetime.fromisoformat(e["timestamp"].replace("Z", "+00:00")).strftime("%H:%M")
    ident = escape(e["event_id"])
    kind = escape(e["event_type"])
    role = escape(str(p.get("role", "")))
    episode = f'<span class="episode-tag">{escape(EPISODE_NAMES.get(e.get("episode_id"), ""))}</span>' if e.get("episode_id") else ""
    return f'''<details class="event kind-{kind}" id="ev-{ident}" data-kind="{kind}" data-expert-role="{role}">
      <summary><time datetime="{escape(e['timestamp'])}">{timestamp}</time><span class="dot"></span>
        <span class="event-name"><b>{name}</b><span class="event-type">{escape(KIND[e['event_type']])}</span></span>
        {value}<span class="expand">+</span></summary>
      <div class="event-info">{note}<p class="meta">Source: <code>simulated · openpaw-fictional-week-v0</code></p>
        <p class="meta">Event: <code>{ident}</code>{episode}</p>
        <p class="meta">Recorded: <code>{escape(e['timestamp'])}</code></p>
        <button type="button" class="link-evidence" data-evidence-id="{ident}" aria-pressed="false" aria-label="Link event {ident} to local review note">Link as note evidence</button></div>
    </details>'''


def episode_card(key, records):
    group = [e for e in records if e.get("episode_id") == key]
    trigger = next(e for e in group if e["event_type"] == "trigger")
    samples = [e for e in group if e["event_type"] == "measurement" and e["payload"].get("metric") == "heart_rate"]
    last = samples[-1]
    dt = datetime.fromisoformat(last["timestamp"].replace("Z", "+00:00")) - datetime.fromisoformat(trigger["timestamp"].replace("Z", "+00:00"))
    minutes = int(dt.total_seconds() // 60)
    el = escape
    return f'''<a class="episode-card" href="#ev-{el(trigger['event_id'])}">
      <span class="eyebrow">{el(trigger['timestamp'][:10])} · {el(trigger['timestamp'][11:16])} UTC</span>
      <strong>{el(EPISODE_NAMES[key])}</strong>
      <span class="episode-details">{len(group)} events · {len(samples)} HR samples</span>
      <span class="episode-details">Last HR sample: {el(str(last['payload']['value']))} beats/min, {minutes}m after trigger</span>
      <span class="unknown">Arousal state: not computed</span>
      <span class="open-detail">Trace source events ↗</span>
    </a>'''


def _collar_derive():
    import importlib.util
    import sys
    spec = importlib.util.spec_from_file_location("collar_derive", ROOT / "tools" / "collar_derive.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules.setdefault(spec.name, mod)
    spec.loader.exec_module(mod)
    return mod


def _hms(ts):
    return escape(ts[11:19])


def collar_event_card(e):
    """One collar or Field source event, anchored so a derived figure can link to it."""
    p = e.get("payload") or {}
    value = p.get("value")
    shown = f'{value} {p.get("unit") or ""}'.strip() if value is not None else ""
    prov = e.get("provenance") or {}
    ident = escape(e["event_id"])
    return f'''<details class="collar-event" id="ev-{ident}">
      <summary><time datetime="{escape(e['timestamp'])}">{_hms(e['timestamp'])}</time>
        <span class="event-name"><b>{escape(str(p.get("metric", e.get("event_type", ""))))}</b></span>
        <b class="measure">{escape(shown)}</b><span class="expand">+</span></summary>
      <div class="event-info"><p class="meta">Source: <code>{escape(str(prov.get("origin")))} · {escape(str(prov.get("source_id")))}</code></p>
        <p class="meta">Event: <code>{ident}</code></p><p class="meta">Recorded: <code>{escape(e['timestamp'])}</code></p></div>
    </details>'''


# Schema provenance origins in words a reader can act on ("model" = derived by tools/collar_derive.py).
_ORIGIN_TEXT = {"model": "computed from collar data"}


def _origins(events):
    return sorted({str((e.get("provenance") or {}).get("origin")) for e in events})


def collar_section(events, own=False):
    """Per-episode movement rows from tools/collar_derive.py, each figure linked to its source event.

    own=False (the synthetic page) refuses anything not simulated; own=True is the owner's own export page."""
    if not own and any((e.get("provenance") or {}).get("origin") != "simulated" for e in events):
        raise ValueError("Refusing to render a collar export that is not entirely simulated on this synthetic page")
    label = ("your own export · origins: " + ", ".join(_origins(events))) if own else "simulated"
    derived = _collar_derive().derive(events)
    by_id = {e.get("event_id"): e for e in events}

    def link(eid, text):
        return f'<a href="#ev-{escape(eid)}">{escape(text)}</a>'

    cards, shown = [], []
    for d in derived:
        p = d["payload"]
        b, pk, bb = p["baseline"], p["peak"], p["back_in_band"]
        trig = by_id[d["provenance"]["evidence_event_ids"][0]]
        if b["status"] == "known":
            band = (f'{escape(str(b["median_mg"]))} mg median, upper {escape(str(b["upper_mg"]))} mg · '
                    f'{b["epochs"]} epochs from {link(b["first_event_id"], by_id[b["first_event_id"]]["timestamp"][11:19])} '
                    f'to {link(b["last_event_id"], by_id[b["last_event_id"]]["timestamp"][11:19])}')
        else:
            band = f'unknown: only {b["epochs"]} usable epochs in the 30 min before'
        ex = b["excluded"]
        band += f' · left out {ex["quality"]} flagged clipped/gap, {ex["earlier_episode"]} from an earlier episode'
        if bb["status"] == "observed":
            back = f'{link(bb["event_id"], str(bb["after_trigger_s"]) + " s after the trigger")} ({bb["after_peak_s"]} s after the peak; first {bb["settle_s"]} s run at or under the upper band)'
        elif bb["status"] == "unknown":
            back = "unknown without a band"
        else:
            back = f'not observed in {bb["followed_up_s"]} s of follow-up'
            end = bb.get("ended_by") or {}
            if end.get("reason") == "next episode":
                back = (f'<span class="incomplete">Incomplete</span>: {back}; the '
                        f'{link(end["event_id"], "next episode began " + str(end["after_trigger_s"]) + " s after the trigger")}')
            elif end.get("reason") == "end of data":
                back += " (data ended)"
        cards.append(f'''<article class="collar-episode">
      <span class="eyebrow">{escape(trig['timestamp'][:10])} · {link(trig['event_id'], trig['timestamp'][11:19] + ' UTC trigger mark')} · {escape(str(_ORIGIN_TEXT.get(d['provenance']['origin'], d['provenance']['origin'])))}</span>
      <strong>Episode {escape(str(d['episode_id']))}</strong>
      <dl><dt>Band before</dt><dd>{band}</dd>
        <dt>Peak</dt><dd>{link(pk['event_id'], str(pk['value_mg']) + ' mg')} at +{pk['after_trigger_s']} s</dd>
        <dt>Back in band</dt><dd>{back}</dd></dl>
    </article>''')
        for eid in [trig["event_id"], b["first_event_id"], b["last_event_id"], pk["event_id"], bb["event_id"],
                    (bb.get("ended_by") or {}).get("event_id")]:
            if eid and eid not in shown:
                shown.append(eid)
    sources = "".join(collar_event_card(by_id[i]) for i in sorted(shown, key=lambda i: by_id[i]["timestamp"]))
    body = "".join(cards) or '<p class="empty-day">No episode with a "trigger seen" mark and collar epochs after it.</p>'
    version = escape(getattr(_collar_derive(), "ALGORITHM_VERSION", ""))
    return len(derived), f'''<section id="collar" aria-labelledby="collar-title"><div class="sectionhead"><h2 id="collar-title">Collar episodes</h2><span class="hint">From an app export · {escape(label)} · tools/collar_derive.py {version} · movement (VeDBA) only</span></div>
<p class="side-note">Each band is this dog's own 30 minutes before the trigger. A hypothesis for experts to check, not a finding. Every figure opens the collar event it came from.</p>
<div class="collar-grid">{body}</div><div class="collar-sources"><h3 class="kicker">Source events behind these figures</h3>{sources}</div></section>'''


# app/timeline-css.js holds a copy for the app's "Save as a page" (app/own-page.js); edit both.
CSS = r"""
.collar-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:12px;margin:0 0 18px}.collar-episode{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px;display:flex;flex-direction:column;gap:8px;min-width:0}.collar-episode strong{font-size:17px;letter-spacing:-.02em}.collar-episode dl{margin:4px 0 0;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:13px}.collar-episode dt{color:var(--muted)}.collar-episode dd{margin:0;min-width:0;overflow-wrap:anywhere}.collar-episode .incomplete{font-weight:650;color:var(--fg)}.collar-episode a,.collar-episode .eyebrow a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}.collar-sources h3{margin:18px 0 4px}.collar-event{border-bottom:1px solid var(--line)}.collar-event summary{display:flex;align-items:center;gap:13px;padding:11px 10px 11px 0;cursor:pointer;list-style:none}.collar-event summary::-webkit-details-marker{display:none}.collar-event time{font-variant-numeric:tabular-nums;color:var(--muted);font-size:12px;min-width:58px}.collar-event .event-info{padding-left:71px}#collar{margin-top:46px;scroll-margin-top:22px}.collar-event{scroll-margin-top:18px}@media(max-width:620px){.collar-episode dl{grid-template-columns:1fr}.collar-event .event-info{padding-left:0}}
:root{color-scheme:dark;--bg:#0c0c0a;--panel:#121210;--panel2:#181815;--line:#2a2823;--line2:#3a372f;--fg:#ece8df;--muted:#a39d90;--dim:#8a8477;--accent:#d7b986;--accent-ink:#1b160c;--warm:#e8a35f;--serif:"Fraunces","Iowan Old Style",Georgia,serif;font-family:"Hanken Grotesk",ui-sans-serif,system-ui,sans-serif;font-size:15px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--fg);line-height:1.45}
button,select,textarea{font:inherit}a{color:inherit;text-decoration:none}button{cursor:pointer}
.shell{max-width:1380px;margin:auto;padding:0 32px 70px}.topnotice{background:var(--panel);border-bottom:1px solid var(--line2);color:var(--accent);text-align:center;padding:9px 16px;font-size:12px;letter-spacing:.045em}
header.sitehead{display:flex;justify-content:space-between;align-items:center;padding:24px 0;border-bottom:1px solid var(--line);gap:24px}.brand{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:700;letter-spacing:-.03em}.brandmark{display:grid;place-items:center;width:33px;height:33px;border-radius:11px;background:var(--accent);color:var(--accent-ink);font-weight:900}
.nav{display:flex;gap:22px;color:var(--muted);font-size:13px}.nav a:hover,.nav a:focus-visible{color:var(--accent)}
.hero{padding:62px 0 42px;display:flex;align-items:end;justify-content:space-between;gap:34px}.kicker,.eyebrow{font-size:11px;letter-spacing:.15em;text-transform:uppercase;color:var(--muted);font-weight:650}h1{font-family:"Fraunces","Iowan Old Style",Georgia,serif;font-size:clamp(32px,4vw,59px);letter-spacing:-.02em;font-weight:600;line-height:1.05;max-width:750px;margin:15px 0 19px}.hero p{max-width:650px;margin:0;color:var(--muted);font-size:15px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;min-width:295px}.stat{border-left:1px solid var(--line);padding-left:14px}.stat b{font-size:30px;line-height:1.1;font-weight:570;letter-spacing:-.05em;display:block}.stat span{color:var(--muted);font-size:12px}
.sectionhead{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:15px 0 18px}h2{font-family:var(--serif);font-size:21px;font-weight:600;letter-spacing:-.005em;margin:0}.hint{font-size:12px;color:var(--muted)}
.week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:9px}.daytile{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:15px;min-width:0;transition:border-color .12s}.daytile:hover,.daytile:focus-visible{border-color:var(--accent)}.daytile strong{display:block;font-size:22px;font-weight:620;letter-spacing:-.04em;margin:13px 0 6px}.daytile p{color:var(--muted);font-size:12px;line-height:1.7;margin:0}.daytile .date{color:var(--fg);font-size:13px;font-weight:600}.episode-count{display:inline-block;color:var(--accent);font-size:11px;margin-top:12px}
.workspace{display:grid;grid-template-columns:minmax(240px,330px) minmax(0,1fr);gap:32px;margin:50px 0}.side{display:flex;flex-direction:column;gap:26px}.sidebar-panel{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:22px}.sidebar-panel h2{font-size:18px}.side-note{font-size:12px;color:var(--muted);margin:7px 0 16px}.episode-card{display:flex;flex-direction:column;gap:6px;padding:15px 0;border-bottom:1px solid var(--line)}.episode-card:last-child{border:0;padding-bottom:0}.episode-card:first-of-type{padding-top:0}.episode-card strong{font-size:15px;letter-spacing:-.015em}.episode-card:hover strong{color:var(--accent)}.episode-details{font-size:12px;color:var(--muted)}.unknown{font-size:12px;color:#d9d4bb}.open-detail{font-size:12px;color:var(--accent);margin-top:2px}
.question{padding:12px 0;border-bottom:1px solid var(--line);font-size:13px}.question:last-child{border:0}.question b{font-size:11px;display:block;color:var(--accent);letter-spacing:.06em;text-transform:uppercase;margin-bottom:6px}.question p{margin:0;color:#cdc7ba}
.timeline-panel{min-width:0}.filters{display:flex;gap:5px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}.filters button{border:0;border-radius:7px;background:none;color:var(--muted);padding:7px 11px;font-size:12px}.filters button[aria-pressed=true]{background:var(--panel2);color:var(--accent);font-weight:700}
.daygroup{scroll-margin-top:22px;margin:0 0 28px}.daylabel{display:flex;align-items:center;gap:10px;padding:15px 0;border-bottom:1px solid var(--line)}.daylabel strong{font-size:16px}.daylabel span{font-size:12px;color:var(--muted)}.event{scroll-margin-top:18px;border-bottom:1px solid var(--line)}.event[hidden]{display:none}.event summary{display:flex;align-items:center;gap:13px;padding:15px 10px 15px 0;cursor:pointer;list-style:none;min-height:65px}.event summary::-webkit-details-marker{display:none}.event summary:hover{background:var(--panel2)}.event time{font-variant-numeric:tabular-nums;color:var(--muted);font-size:12px;min-width:42px}.dot{width:8px;height:8px;flex:none;border-radius:50%;background:var(--dim)}.kind-trigger .dot{background:var(--warm)}.kind-intervention .dot{background:#8fb39b}.kind-observation .dot{background:#dbd2a9}.kind-expert_annotation .dot{background:#a6bafa}.event-name{min-width:0;flex:1}.event-name b{display:block;text-transform:none;font-size:14px;font-weight:570}.event-type{font-size:11px;color:var(--muted)}.measure{font-size:13px;white-space:nowrap;font-weight:600}.expand{color:var(--muted);font-size:18px}.event[open] .expand{transform:rotate(45deg)}.event-info{padding:0 16px 18px 67px;color:var(--muted);font-size:12px}.event-info .event-note{color:#ddd8cd;font-size:13px;margin:0 0 12px}.event-info p{margin:6px 0}.meta code{font-size:11px;color:#cdc7ba;overflow-wrap:anywhere}.episode-tag{display:inline-block;margin-left:10px;color:var(--accent)}
.link-evidence{background:transparent;color:var(--accent);border:1px solid var(--line2);border-radius:7px;padding:7px 10px;font-size:12px;cursor:pointer}.link-evidence[aria-pressed=true]{background:var(--accent);color:var(--accent-ink)}.evidence-count{font-size:12px;color:var(--muted);margin:6px 0 11px}.review-caution{font-size:12px;color:var(--warm)}.empty-day{font-size:12px;color:var(--muted);padding:10px 0}.review-section{border:1px solid var(--line);background:var(--panel);border-radius:16px;padding:26px;margin-top:30px}.review-grid{display:grid;grid-template-columns:1fr 1.5fr;gap:30px}.review-intro p{color:var(--muted);font-size:13px;max-width:370px}.form-control{display:block;font-size:12px;color:var(--muted);margin:0 0 6px}.review-section select,.review-section textarea{display:block;width:100%;background:var(--bg);color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:10px}.review-section textarea{min-height:94px;resize:vertical}.review-section select{margin-bottom:13px}.actionrow{display:flex;align-items:center;gap:14px;margin-top:12px}.primary{background:var(--accent);color:var(--accent-ink);border:0;border-radius:8px;padding:10px 14px;font-weight:720;font-size:12px}.primary:hover,.primary:focus-visible{background:#e2c899}.button-quiet{border:1px solid var(--line);border-radius:8px;padding:10px 14px;background:var(--panel);color:var(--fg);font-size:12px}.form-status{font-size:12px;color:var(--muted)}footer{margin-top:45px;border-top:1px solid var(--line);padding:22px 0;color:var(--muted);font-size:12px}footer a{color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}@media(max-width:970px){.hero{display:block}.stats{margin-top:25px;max-width:380px}.week{grid-template-columns:repeat(4,minmax(0,1fr))}.workspace{grid-template-columns:1fr}.side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){.shell{padding:0 17px 40px}.topnotice{font-size:10px}.nav{gap:9px;font-size:12px}.hero{padding:36px 0}.week{grid-template-columns:repeat(2,minmax(0,1fr))}.side{display:flex}.sectionhead{align-items:flex-start;flex-direction:column}.filters{width:100%}.filters button{flex:1}.review-grid{grid-template-columns:1fr}.event summary{gap:8px}.event-info{padding-left:57px}.event-name b{font-size:13px}.measure{font-size:12px}.hero p{font-size:14px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.daytile{transition:none}}
"""
JS = r"""
const roleButtons = document.querySelectorAll('[data-view]');
const events = Array.from(document.querySelectorAll('.event'));
const visible = {
  all: () => true,
  vet: e => ['measurement','context','intervention'].includes(e.dataset.kind) || (e.dataset.kind === 'expert_annotation' && e.dataset.expertRole === 'veterinarian'),
  behavior: e => ['trigger','observation','context','intervention'].includes(e.dataset.kind) || (e.dataset.kind === 'expert_annotation' && e.dataset.expertRole === 'behavior_professional')
};
for (const btn of roleButtons) btn.addEventListener('click', () => {
  const v = btn.dataset.view;
  roleButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  let count=0;
  events.forEach(e => { e.hidden = !visible[v](e); if (!e.hidden) count++; });
  document.querySelectorAll('.daygroup').forEach(day => {
    const noneVisible = !day.querySelector('.event:not([hidden])');
    day.querySelector('.empty-day').hidden = !noneVisible;
  });
  document.getElementById('visible-count').textContent = count + ' of ' + events.length + ' events shown';
});
document.querySelectorAll('.episode-card').forEach(link => link.addEventListener('click', event => {
  const evidence = document.getElementById(link.getAttribute('href').slice(1));
  if (!evidence) return;
  event.preventDefault();
  const all = document.querySelector('button[data-view="all"]');
  if (all.getAttribute('aria-pressed') !== 'true') all.click();
  evidence.open = true;
  history.replaceState(null, '', '#' + evidence.id);
  evidence.scrollIntoView({block: 'start'});
  evidence.querySelector('summary').focus({preventScroll: true});
}));
document.querySelectorAll('#collar a[href^="#ev-"]').forEach(link => link.addEventListener('click', event => {
  const source = document.getElementById(decodeURIComponent(link.getAttribute('href').slice(1)));
  if (!source) return;
  event.preventDefault();
  source.open = true;
  history.replaceState(null, '', '#' + source.id);
  source.scrollIntoView({block: 'start'});
  source.querySelector('summary').focus({preventScroll: true});
}));
function downloadText(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
document.getElementById('export-raw').addEventListener('click', () => {
  downloadText('openpaw-fictional-week.jsonl', document.getElementById('source-data').value, 'application/x-ndjson');
});
// Local-only working set; never modifies the synthetic event stream.
const linkedEvidence = new Set();
const linkButtons = Array.from(document.querySelectorAll('.link-evidence'));
const knownIds = new Set(events.map(e => e.id.slice(3)));
const evidenceLabel = document.getElementById('selected-evidence');
const clearLinks = document.getElementById('clear-evidence');
function evidenceIds() {
  // Stable source chronology rather than click order; no duplicates.
  return events.map(e => e.id.slice(3)).filter(id => linkedEvidence.has(id));
}
function refreshLinks() {
  linkButtons.forEach(btn => btn.setAttribute('aria-pressed', String(linkedEvidence.has(btn.dataset.evidenceId))));
  const ids = evidenceIds();
  evidenceLabel.textContent = ids.length ? ids.length + ' linked source event(s): ' + ids.join(', ') : 'No source event linked. Export requires at least one.';
  clearLinks.disabled = ids.length === 0;
}
linkButtons.forEach(btn => btn.addEventListener('click', () => {
  const id = btn.dataset.evidenceId;
  if (!knownIds.has(id)) return;
  if (linkedEvidence.has(id)) linkedEvidence.delete(id); else linkedEvidence.add(id);
  refreshLinks();
}));
clearLinks.addEventListener('click', () => { linkedEvidence.clear(); refreshLinks(); });
refreshLinks();
document.getElementById('export-note').addEventListener('click', () => {
  const note = document.getElementById('expert-note').value.trim();
  const ids = evidenceIds();
  const status = document.getElementById('note-status');
  if (!note) { status.textContent='Enter a note before export.'; return; }
  if (!ids.length || !ids.every(id => knownIds.has(id))) { status.textContent='Link at least one source event first.'; return; }
  const obj = {
    schema_version: 'openpaw-local-review-v0',
    source: 'openpaw-fictional-week-v0',
    source_fixture_sha256: document.getElementById('review').dataset.fixtureSha256,
    review_type: 'unverified_user_note',
    reviewer_role_self_reported: document.getElementById('note-role').value,
    credential_verified: false,
    episode_id: document.getElementById('note-episode').value,
    evidence_event_ids: ids,
    created_at_utc: new Date().toISOString(),
    timestamp_source: 'local_device_clock_unverified',
    text: note
  };
  downloadText('openpaw-local-review.json', JSON.stringify(obj,null,2)+'\n','application/json');
  status.textContent='Downloaded locally. Not uploaded or anonymized.';
});
"""


def render(records, source, collar=None):
    collar_html = collar_section(collar)[1] if collar is not None else ""
    collar_nav = '<a href="#collar">Collar</a>' if collar is not None else ""
    days = defaultdict(list)
    for e in records:
        days[e["timestamp"][:10]].append(e)
    week = []
    stream = []
    for day, events in days.items():
        first_hr = next((e for e in events if e["payload"].get("metric") == "heart_rate"), None)
        sleep = next((e for e in events if e["payload"].get("metric") == "sleep_minutes"), None)
        trigger_count = sum(e["event_type"] == "trigger" for e in events)
        weekday = datetime.fromisoformat(day).strftime("%a")
        ep_label = f'{trigger_count} reported trigger{"s" if trigger_count != 1 else ""}' if trigger_count else "No recorded triggers"
        week.append(f'''<a class="daytile" href="#day-{day}"><span class="date">{weekday} · {day[-2:]}</span>
            <strong>{len(events)} <span class="hint">events</span></strong>
            <p>Sleep estimate: {sleep['payload']['value'] if sleep else '—'} min</p>
            <p>First HR: {first_hr['payload']['value'] if first_hr else '—'} beats/min</p>
            <span class="episode-count">{escape(ep_label)}</span></a>''')
        stream.append(f'<section class="daygroup" id="day-{day}"><div class="daylabel"><strong>{weekday}, {escape(day)}</strong><span>· {len(events)} source events · UTC</span></div>')
        stream.extend(event_card(e) for e in events)
        stream.append(f'<p class="empty-day" hidden>No events shown in this review filter; {len(events)} source events remain available under All.</p>')
        stream.append('</section>')
    episode_html = "".join(episode_card(k, records) for k in EPISODE_NAMES)
    expert_rows = [e for e in records if e["event_type"] == "expert_annotation"]
    q_html = "".join(f'<div class="question"><b>{escape(human_label(e))} · fictional</b><p>{escape(e["payload"].get("note", ""))}</p></div>' for e in expert_rows)
    options = '<option value="week">Full week</option>' + "".join(f'<option value="{escape(k)}">{escape(n)}</option>' for k,n in EPISODE_NAMES.items())
    source_hash = hashlib.sha256(source.encode("utf-8")).hexdigest()
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; img-src data:; form-action 'none'; base-uri 'none'">
<meta name="description" content="OpenPaw synthetic week for veterinary and behavior expert discovery; no medical claims."><title>OpenPaw · Fictional Week</title><style>{CSS}</style></head>
<body><div class="topnotice">SYNTHETIC RECORDS ONLY · NO DIAGNOSIS · NO CLINICAL VALIDATION</div>
<div class="shell"><header class="sitehead"><div class="brand"><span class="brandmark">P</span> OpenPaw <span class="hint">/ Field notes</span></div><nav class="nav" aria-label="Page navigation"><a href="#week">Week</a>{collar_nav}<a href="#episodes">Episodes</a><a href="#review">Review</a></nav></header>
<section class="hero"><div><div class="kicker">Expert discovery · fictional dog 001 · Oct 5–11, 2026 (UTC)</div><h1>One week, in context.</h1><p>Follow observations from trigger to later samples. Every figure links back to a fictional source event. No arousal inference, veterinary conclusion, or recovery threshold is computed.</p></div>
<div class="stats"><div class="stat"><b>{len(records)}</b><span>Source events</span></div><div class="stat"><b>{len(EPISODE_NAMES)}</b><span>Trigger episodes</span></div><div class="stat"><b>{len(days)}</b><span>Calendar days</span></div></div></section>
<section id="week" aria-labelledby="week-title"><div class="sectionhead"><h2 id="week-title">Week at a glance</h2><span class="hint">First HR = first available sample, not necessarily resting · UTC</span></div><div class="week">{''.join(week)}</div></section>
{collar_html}
<div class="workspace"><aside class="side"><section class="sidebar-panel" id="episodes"><h2>Episode paths</h2><p class="side-note">Elapsed time is not recovery time. Trace samples instead of interpreting a score.</p>{episode_html}</section>
<section class="sidebar-panel"><h2>Questions, not conclusions</h2><p class="side-note">Fictional examples—not actual expert feedback.</p>{q_html}</section></aside>
<main class="timeline-panel" id="timeline" aria-labelledby="timeline-title"><div class="sectionhead"><div><h2 id="timeline-title">Event stream</h2><span id="visible-count" class="hint">{len(records)} of {len(records)} events shown</span></div><div class="filters" role="group" aria-label="Filter events by review role"><button type="button" data-view="all" aria-pressed="true">All</button><button type="button" data-view="vet" aria-pressed="false">Veterinary</button><button type="button" data-view="behavior" aria-pressed="false">Behavior</button></div></div>
{''.join(stream)}</main></div>
<section class="review-section" id="review" data-fixture-sha256="{source_hash}"><div class="review-grid"><div class="review-intro"><div class="kicker">Local review worksheet</div><h2>What would this change?</h2><p>Open an event and select “Link as note evidence” before exporting an interpretation or question. This note stays separate from the 45 fictional records; it is not a verified expert annotation.</p><p class="review-caution">Downloaded notes are not anonymized. Avoid real owner names or sensitive details; review before sharing. Nothing is sent or autosaved.</p><button id="export-raw" type="button" class="button-quiet">Download original JSONL ↗</button></div><div><label class="form-control" for="note-episode">Context (does not limit evidence selection)</label><select id="note-episode">{options}</select>
<label class="form-control" for="note-role">Review perspective (self-reported; not verified)</label><select id="note-role"><option value="unspecified">Unspecified</option><option value="veterinarian">Veterinary</option><option value="behavior_professional">Behavior professional</option><option value="owner">Owner</option></select>
<label class="form-control" for="expert-note">Question / interpretation (unverified)</label><textarea id="expert-note" maxlength="2000" placeholder="What source evidence would change a real question or decision?"></textarea>
<div class="evidence-count" id="selected-evidence" role="status" aria-live="polite">No source event linked. Export requires at least one.</div><button id="clear-evidence" class="button-quiet" type="button" disabled>Clear evidence links</button>
<div class="actionrow"><button id="export-note" type="button" class="primary">Download linked note locally</button><span class="form-status" id="note-status" aria-live="polite"></span></div></div></div></section>
<footer>OpenPaw pretotype · fictional, inspectable evidence, not a medical device. <a href="https://github.com/kvnloo/openpaw" rel="noreferrer">Protocol &amp; source ↗</a></footer></div>
<textarea id="source-data" hidden readonly>{escape(source,quote=False)}</textarea><script>{JS}</script></body></html>'''


OWN_JS = r"""
document.querySelectorAll('#collar a[href^="#ev-"]').forEach(link => link.addEventListener('click', event => {
  const source = document.getElementById(decodeURIComponent(link.getAttribute('href').slice(1)));
  if (!source) return;
  event.preventDefault();
  source.open = true;
  history.replaceState(null, '', '#' + source.id);
  source.scrollIntoView({block: 'start'});
  source.querySelector('summary').focus({preventScroll: true});
}));
"""


def render_own(events):
    """The owner's own collar export as a standalone local page: collar episodes only, no fictional week."""
    n, section = collar_section(events, own=True)
    times = sorted(e["timestamp"] for e in events if isinstance(e.get("timestamp"), str))
    span = f'{escape(times[0][:10])} to {escape(times[-1][:10])} (UTC)' if times else "no timestamps"
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; img-src data:; form-action 'none'; base-uri 'none'">
<meta name="robots" content="noindex"><title>OpenPaw · Your collar export</title><style>{CSS}</style></head>
<body><div class="topnotice" role="note">YOUR OWN COLLAR EXPORT · THIS PAGE STAYS ON THIS COMPUTER · MEASUREMENTS ONLY, NOT A DIAGNOSIS</div>
<div class="shell"><header class="sitehead"><div class="brand"><span class="brandmark">P</span> OpenPaw <span class="hint">/ Your export</span></div><nav class="nav" aria-label="Page navigation"><a href="#collar">Collar</a></nav></header>
<section class="hero"><div><div class="kicker">Your own export · {span}</div><h1>Your collar episodes.</h1><p>Built on this computer from the file you exported. Nothing was uploaded, and this page loads nothing from the internet. It can still hold details about your dog and your walks: it stays on this computer until you choose to share it, so read it first. Movement measured by the collar, next to the marks you made in Field: measurements only, not a diagnosis.</p></div>
<div class="stats"><div class="stat"><b>{len(events)}</b><span>Export events</span></div><div class="stat"><b>{n}</b><span>Collar episodes</span></div></div></section>
{section}
<footer>OpenPaw · measurements and your own marks, not a medical device. <a href="https://github.com/kvnloo/openpaw" rel="noreferrer">Protocol &amp; source ↗</a></footer></div>
<script>{OWN_JS}</script></body></html>'''


def _read_export(path):
    import json
    events = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            ev = json.loads(line) if line.strip() else None
        except json.JSONDecodeError:
            continue
        if isinstance(ev, dict):
            events.append(ev)
    return events


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--collar", type=Path, help="simulated app JSONL export: adds per-episode collar movement rows")
    parser.add_argument("--own-export", type=Path,
                        help="your own app JSONL export: a separate local page (needs --output outside this repository)")
    args = parser.parse_args()
    if args.own_export:
        if args.output is None:
            parser.error("--own-export needs --output, a path outside this repository (for example ~/Desktop/my-collar.html)")
        out = args.output.expanduser().resolve()
        if out == ROOT or ROOT in out.parents:
            parser.error(f"--output must be outside the repository ({ROOT}) so your own data is never committed to the public repo")
        events = _read_export(args.own_export)
        html = render_own(events)
        n = collar_section(events, own=True)[0]
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html, encoding="utf-8")
        print(f"Wrote {out} ({n} collar episode{'s' if n != 1 else ''} from {len(events)} export events; built locally, nothing uploaded)")
        return
    if args.output is None:
        args.output = ROOT / "demo" / "timeline.html"
    records = read_fixture()
    source = FIXTURE.read_text(encoding="utf-8")
    collar, extra = None, ""
    if args.collar:
        collar = _read_export(args.collar)
        n = collar_section(collar)[0]
        extra = f"; {n} collar episode{'s' if n != 1 else ''} from {len(collar)} simulated export events"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(render(records, source, collar=collar), encoding="utf-8")
    print(f"Wrote {args.output} ({len(records)} fictional events{extra}; no network dependencies)")


if __name__ == "__main__":
    main()
