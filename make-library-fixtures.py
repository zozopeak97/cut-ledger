"""Writes library-*.otio with the official OpenTimelineIO library (pip install opentimelineio==0.18.1)."""
from pathlib import Path
import opentimelineio as otio

RATE = 25
def span(start, length):
    return otio.opentime.TimeRange(otio.opentime.RationalTime(start, RATE), otio.opentime.RationalTime(length, RATE))
def clip(cid, name, length, source=0):
    return otio.schema.Clip(name=name, source_range=span(source, length), metadata={"cut_ledger": {"clip_id": cid}},
                            media_reference=otio.schema.ExternalReference(target_url=f"file:///not-read/{cid}.mov", available_range=span(0, 1000)))
def timeline(name, *tracks):
    result = otio.schema.Timeline(name=name)
    for i, items in enumerate(tracks, 1):
        track = otio.schema.Track(name=f"V{i}", kind=otio.schema.TrackKind.Video)
        track.extend(items)
        result.tracks.append(track)
    return result
def gap(length):
    return otio.schema.Gap(source_range=span(0, length))

here = Path(__file__).parent
pairs = {
    "before": timeline("Library · A", [clip("open", "Opening", 50, 10), gap(5), clip("walk", "Walk", 40)], [gap(10), clip("title", "Title", 25)]),
    "after": timeline("Library · B", [clip("open", "Opening", 50, 10), clip("walk", "Walk", 60), clip("end", "End card", 30)], [gap(20), clip("title", "Title", 25)]),
}
for which, value in pairs.items():
    otio.adapters.write_to_file(value, str(here / f"library-{which}.otio"))

# Untagged, like a normal export: no cut_ledger metadata.
def plain(name, length, source=0, file=None):
    reference = otio.schema.MissingReference() if file == "" else otio.schema.ExternalReference(target_url=f"file:///not-read/{file or name}.mov")
    return otio.schema.Clip(name=name, source_range=span(source, length), media_reference=reference)

untagged = {
    "before": timeline("Untagged · A", [plain("Opening", 50), plain("Walk", 40), plain("Cutaway", 10, 0), plain("Cutaway", 10, 100), plain("Slate", 5, file=""), plain("Old name", 20, file="shot")]),
    "after": timeline("Untagged · B", [plain("Opening", 50), plain("Walk", 60), plain("Cutaway", 10, 0), plain("Cutaway", 15, 100), plain("Slate", 5, file=""), plain("New name", 20, file="shot")]),
}
for which, value in untagged.items():
    otio.adapters.write_to_file(value, str(here / f"untagged-{which}.otio"))

# Two common things the app rejects, so the message can be checked against library output.
blocked_transition = timeline("Blocked · transition", [plain("Opening", 50), otio.schema.Transition(name="Cross dissolve", in_offset=otio.opentime.RationalTime(5, RATE), out_offset=otio.opentime.RationalTime(5, RATE)), plain("Walk", 40)])
with_audio = timeline("Library · with audio", [plain("Opening", 50)], [plain("Music", 50)])
with_audio.tracks[1].kind = otio.schema.TrackKind.Audio
with_audio.tracks[1].name = "A1"
for name, value in {"blocked-transition": blocked_transition, "with-audio": with_audio}.items():
    otio.adapters.write_to_file(value, str(here / f"{name}.otio"))
