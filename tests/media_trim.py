"""Exercise reversible audio/video playback ranges in the standalone editor."""
import base64
import io
import json
from pathlib import Path
import argparse
import wave
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from media import VIDEO, insert, upload


def silence():
    out = io.BytesIO()
    with wave.open(out, "wb") as track:
        track.setparams((1, 1, 8000, 0, "NONE", "not compressed"))
        track.writeframes(b"\x80" * 32000)
    return out.getvalue()


def set_range(page, start, end):
    page.fill("#clip-start", start)
    page.fill("#clip-end", end)
    page.click("#clip-apply-range")
    expect(page.locator("#clip-start")).to_have_value(start)
    expect(page.locator("#clip-end")).to_have_value(end)
    expect(page.locator("#clip-apply-range")).to_be_disabled()


def wait_time(page, selector, target, paused=None, tolerance=.065):
    page.wait_for_function("""([selector, target, paused, tolerance]) => {
        const media = document.querySelector(selector);
        return media && media.readyState >= 1 && !media.seeking &&
          Math.abs(media.currentTime - target) < tolerance && (paused == null || media.paused === paused);
    }""", arg=[selector, target, paused, tolerance], timeout=7500)


def save(page, folder, kind):
    page.click("#file-toggle")
    with page.expect_download() as downloaded:
        page.click("#export-" + kind)
        if kind == "html":
            expect(page.locator("#export-originals")).to_contain_text("2 trimmed clips")
            page.click("#export-save")
    path = folder / downloaded.value.suggested_filename
    downloaded.value.save_as(path)
    return path


def verify_loop(page, selector):
    player = page.locator(selector)
    player.evaluate("""async el => {
        el.trimSample = { previous: el.currentTime, wrapped: false };
        el.addEventListener('timeupdate', () => {
          if (el.currentTime < el.trimSample.previous - .14) el.trimSample.wrapped = true;
          el.trimSample.previous = el.currentTime;
        });
        if (el.paused) await el.play();
    }""")
    page.wait_for_function("""selector => {
        const media = document.querySelector(selector);
        return media?.trimSample?.wrapped && !media.paused && media.currentTime >= .5 && media.currentTime <= 1.15;
    }""", arg=selector)


def main(browser, url, folder):
    context = browser.new_context(reduced_motion="reduce", viewport={"width": 1440, "height": 900})
    if url.startswith('file:'):
        for pattern in ['http://**/*','https://**/*']:
            context.route(pattern, lambda route: route.abort())
    page = context.new_page()
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)

    audio_bytes = silence()
    upload(page, "Silence.wav", "audio/wav", audio_bytes)
    insert(page)
    expect(page.locator("#clip-range-status")).to_have_text("File length: 4 s.")
    page.fill("#clip-start", "0.55")
    page.fill("#clip-end", "0.2")
    expect(page.locator("#clip-end")).to_have_attribute("aria-invalid", "true")
    page.click("#clip-apply-range")
    expect(page.locator("#clip-range-status")).to_contain_text("after the start")
    page.fill("#clip-end", "5")
    expect(page.locator("#clip-range-status")).to_contain_text("within the file")
    set_range(page, "0.55", "1.1")
    page.click("#undo")
    expect(page.locator("#clip-start")).to_have_value("")
    expect(page.locator("#clip-end")).to_have_value("")
    page.click("#redo")
    expect(page.locator("#clip-start")).to_have_value("0.55")
    expect(page.locator("#clip-end")).to_have_value("1.1")

    audio = "#presentation-world audio"
    page.click("#present")
    wait_time(page, audio, .55)
    player = page.locator(audio)
    player.evaluate("el => el.play()")
    wait_time(page, audio, 1.1, paused=True)
    # Record the replay seek inside the player. A polling round trip can
    # miss a 150 ms window when a second browser is also running.
    player.evaluate("""async el => {
        el.addEventListener('seeked', () => {
            el.replayAt = {time:el.currentTime,paused:el.paused};
        }, {once:true});
        await el.play();
    }""")
    page.wait_for_function("s=>document.querySelector(s)?.replayAt",arg=audio)
    replay = player.evaluate("el=>el.replayAt")
    assert not replay['paused'] and abs(replay['time']-.55)<.15,replay
    player.evaluate("el => { el.pause(); el.currentTime = 0.1; }")
    wait_time(page, audio, .55, paused=True)
    player.evaluate("el => { el.currentTime = 2.8; }")
    wait_time(page, audio, 1.1, paused=True)
    page.click("#exit-presentation")
    page.check('.clip-settings input[name="loop"]')

    upload(page, "Color.webm", "video/webm", VIDEO)
    insert(page)
    expect(page.locator("#clip-range-status")).to_have_text("File length: 2 s.")
    set_range(page, "0.35", "1.2")
    page.check('.clip-settings input[name="playOnEntry"]')
    page.check('.clip-settings input[name="muted"]')
    page.set_viewport_size({"width": 390, "height": 844})
    if not page.locator("#clip-start").is_visible():
        page.click("#toggle-inspector")
    assert page.locator(".clip-range").evaluate("el => el.scrollWidth <= el.clientWidth")
    expect(page.locator("#clip-end")).to_be_visible()
    page.set_viewport_size({"width": 1440, "height": 900})

    path = save(page, folder, "deck")
    deck = json.loads(path.read_text())
    clips = {item["type"]: item for frame in deck["frames"] for item in frame["items"] if item["type"] in ("audio", "video")}
    assert clips["audio"]["clipStart"] == .55 and clips["audio"]["clipEnd"] == 1.1
    assert clips["video"]["clipStart"] == .35 and clips["video"]["clipEnd"] == 1.2
    assert base64.b64decode(clips["audio"]["src"].split(",", 1)[1]) == audio_bytes
    assert base64.b64decode(clips["video"]["src"].split(",", 1)[1]) == VIDEO
    page.reload()
    page.evaluate("""() => {
        window.videoStarts = [];
        document.addEventListener('playing', ({target}) => {
            if (target.matches('#presentation-world video')) {
                window.videoStarts.push(target.currentTime);
            }
        }, true);
    }""")
    page.click("#present")
    video = "#presentation-world video"
    page.wait_for_function('() => videoStarts.length > 0')
    first = page.evaluate('videoStarts[0]')
    assert abs(first-.35)<.2, first
    wait_time(page, video, 1.2, paused=True)
    verify_loop(page, audio)
    page.click("#next-frame")
    assert page.locator(audio).evaluate("el => el.paused")
    page.evaluate('videoStarts.length = 0')
    page.click("#previous-frame")
    page.wait_for_function('() => videoStarts.length > 0')
    replay = page.evaluate('videoStarts[0]')
    assert abs(replay-.35)<.2, replay

    page.click("#presenter-toggle")
    with page.expect_popup() as popup:
        page.click("#audience-open")
    audience = popup.value
    audience.on("pageerror", lambda error: errors.append(str(error)))
    mirrored = audience.locator(".presentation video")
    expect(mirrored).to_have_attribute("data-clip-start", "0.35")
    expect(mirrored).to_have_attribute("data-clip-end", "1.2")
    assert mirrored.evaluate("el => el.muted")
    mirrored.evaluate("""async el => {
        if (el.paused && el.currentTime < 1.135) await el.play();
    }""")
    wait_time(audience, ".presentation video", 1.2, paused=True)
    page.click("#exit-presentation")

    html = save(page, folder, "html")
    reader = context.new_page()
    reader.goto(html.as_uri())
    # Muted play-on-entry should work when allowed. A manual start exercises
    # native playback in browsers that block every automatic start.
    reader.locator("video").evaluate("el => el.play()")
    wait_time(reader, "video", 1.2, paused=True)
    verify_loop(reader, "audio")
    reader.close()
    assert save(page, folder, "pdf").read_bytes().startswith(b"%PDF-")

    page.set_input_files("#import-file", path)
    expect(page.locator("#toast")).to_have_text("Presentation imported")
    page.locator("#viewport .item-video").first.click()
    expect(page.locator("#clip-start")).to_have_value("0.35")
    page.click("#clip-full-range")
    expect(page.locator("#clip-start")).to_have_value("")
    expect(page.locator("#clip-end")).to_have_value("")
    assert not errors, errors
    context.close()
    print("PASS Trim validation, one-step undo and redo, persistence, full-clip reset, and phone layout")
    print("PASS Real audio seek, replay and loop, plus muted video entry, navigation and audience timing")
    print("PASS Offline HTML preserves saved ranges and static PDF export still works")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url',nargs='?',default='http://127.0.0.1:3000/')
    parser.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    args = parser.parse_args()
    with sync_playwright() as pw, TemporaryDirectory() as work:
        browser = getattr(pw,args.engine).launch()
        main(browser, args.url, Path(work))
        browser.close()
