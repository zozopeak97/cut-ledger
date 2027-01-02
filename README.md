# Cut Ledger · سجل المونتاج

Compare two video edits side by side on synced timelines, see what was added, removed, moved or resized, and export the change list.

<p dir="rtl" lang="ar">قارن تعديلين للمونتاج على خطّين زمنيين متزامنين، واعرف ما أُضيف وحُذف وتحرّك وتغيّر طوله، وصدّر قائمة التغييرات.</p>

![The app with the sample edits: two timelines and the change list](screenshot.png)

## Try it

You need Node.js 22 or newer. Nothing is uploaded anywhere.

```sh
node serve.mjs
```

Open http://127.0.0.1:8000/ and the sample edits are already loaded. Stop the server with Ctrl+C. Load your own `.json` or `.otio` files with the two file buttons, or drag one onto each box. Files stay in your browser. Filter by change type or search by clip name, and clear both with one button.

## Details

Export is CSV or a readable HTML sheet. **Export shot list** makes a page to print for the newer edit: every shot in playing order with timecode, what changed, a box to tick and room for notes, then the shots that were cut. It ignores the filter and search.

To leave a note on a moment, move the playhead, type it under the timelines and press **Add note**. It appears in the shot list next to the shot at that frame. Notes are kept in the browser tab only, so export before closing it. Timecode is non-drop (NDF), shown with its frame rate.

### OTIO subset

The application reads a documented subset of the [OpenTimelineIO JSON schema](https://opentimelineio.readthedocs.io/en/stable/tutorials/otio-serialized-schema.html). Load both `sample-*.otio` files to try it. It accepts `Timeline.1` → `Stack.1` → up to eight untrimmed `Track.1` video tracks (audio tracks are skipped and named) with `Clip.1`, `Clip.2` and `Gap.1` elements. Each item must have an explicit `TimeRange.1` with integral frames at one positive integer rate. Timeline origin must be zero or omitted. A `metadata.cut_ledger.clip_id` that is consistent between versions gives the surest match. Clips without it are matched by name and source file path. A renamed or relinked one shows as removed and added, repeats of one file are paired by their source in-point and length where that tells them apart, and the rest, plus clips with no source file, are marked unclear. Track placements are computed from preceding durations and gaps; source offsets and media references are not included in the comparison. No external media is fetched. The change-type filter applies to the list and CSV, without changing the playhead or hiding either timeline. Transitions, audio tracks, nested compositions, retimes, trimmed tracks, nonzero origins and mixed or fractional OTIO rates are rejected rather than silently approximated. This is not a general editor-file import.

## Tests

```sh
npm ci
npx playwright install chromium
npm test
```

Tested on Linux. No license has been chosen yet.

<div dir="rtl" lang="ar">

## التجربة

تحتاج Node.js 22 أو أحدث. لا يُرفع أي شيء.

```sh
node serve.mjs
```

افتح http://127.0.0.1:8000/ وستجد المثال محمّلاً. أوقف الخادم بالضغط على Ctrl+C.

</div>
