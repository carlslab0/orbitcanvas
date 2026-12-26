"""Run against Orbit with its optional collaboration service enabled."""

import json
import sys
from contextlib import ExitStack

from playwright.sync_api import expect, sync_playwright


def share(page):
    page.locator("#file-toggle").click()
    page.locator("#share-deck").click()
    expect(page.locator("#sharing-dialog")).to_be_visible()


def invite(owner, role):
    with owner.expect_response(lambda response: response.url.endswith("/api/links")) as response:
        owner.locator("#share-" + role).click()
    link = response.value.json()
    expect(owner.locator("#share-link")).to_have_value(owner.url.split("#")[0] + "#share=" + link["token"])
    return link["id"], owner.locator("#share-link").input_value()


def edit(page, field, value):
    element = page.locator("#" + field)
    element.fill(value)
    element.press("Tab")
    # Leave all input fields to allow remote merges.
    page.locator(".brand").click()


def exercise(browser, url):
    errors = []
    with ExitStack() as stack:
        creator, writer, reader = [
            stack.enter_context(browser.new_context(viewport={"width": 1440, "height": 900}))
            for _ in range(3)
        ]
        for context in (creator, writer, reader):
            context.on("weberror", lambda err: errors.append(err.error))
        local = creator.new_page()
        local.goto(url)
        expect(local.locator("#stop-tab")).to_be_visible()
        original = local.locator("#deck-name").input_value()
        local.locator("#stop-tab").click()
        edit(local, "stop-notes", "This line is for speakers only")
        local.set_viewport_size({"width": 390, "height": 844})
        share(local)
        expect(local.locator("#share-start")).to_contain_text("Local deck")
        expect(local.locator("#share-start")).to_contain_text("Owners and editors")
        expect(local.locator("#share-start")).to_contain_text("without notes or comments")
        local.locator("#share-create").click()
        expect(local.locator("#share-created")).to_contain_text("still editing locally")
        expect(local.locator("#share-owner")).to_be_visible()
        assert local.locator("#sharing-dialog").evaluate("el => el.scrollWidth <= el.clientWidth")
        with creator.expect_page() as popup:
            local.locator("#share-owner").click()
        owner = popup.value
        owner.set_viewport_size({"width": 1440, "height": 900})
        expect(owner.locator("#save-status")).to_contain_text("Hosted · Owner")
        share(owner)
        expect(owner.locator("#sharing-dialog")).to_contain_text("Owners and editors can read speaker notes and comments")
        edit_id, edit_url = invite(owner, "editor")
        view_id, view_url = invite(owner, "viewer")
        owner.keyboard.press("Escape")
        editor = writer.new_page()
        editor.goto(edit_url)
        expect(editor.locator("#save-status")).to_contain_text("Hosted · Editor")
        for page in (owner, editor):
            expect(page.locator("#templates")).to_be_hidden()
            expect(page.locator("#view-storyboard")).to_be_visible()
            expect(page.locator("#add-text")).to_be_visible()
            expect(page.locator("#add-text")).to_be_enabled()
        viewer = reader.new_page()
        with viewer.expect_response(lambda response: response.url.endswith("/api/session")) as response:
            viewer.goto(view_url)
        assert "This line is for speakers only" not in response.value.text()
        expect(viewer.locator("main.presentation")).to_be_visible()
        expect(viewer.locator("#file-toggle")).to_have_count(0)
        print("PASS Create hosted copy and grant isolated editor and note-free viewer access")

        writer.set_offline(True)
        edit(editor, "frame-title", "From offline editor")
        expect(editor.locator("#save-status")).to_contain_text("Unsynced")
        edit(owner, "deck-name", "Revised by owner")
        expect(owner.locator("#save-status")).to_contain_text("Synced")
        writer.set_offline(False)
        expect(editor.locator("#deck-name")).to_have_value("Revised by owner", timeout=10000)
        expect(owner.locator("#frame-title")).to_have_value("From offline editor", timeout=10000)
        expect(viewer.locator(".frame-title").first).to_have_text("From offline editor", timeout=10000)
        expect(local.locator("#deck-name")).to_have_value(original)
        print("PASS Reconnect and merge independent edits without modifying the local original")

        writer.set_offline(True)
        edit(editor, "deck-name", "Draft title")
        expect(editor.locator("#save-status")).to_contain_text("Unsynced")
        edit(owner, "deck-name", "Saved title")
        expect(owner.locator("#save-status")).to_contain_text("Synced")
        writer.set_offline(False)
        expect(editor.locator("#deck-name")).to_have_value("Saved title", timeout=10000)
        share(editor)
        with editor.expect_download() as download:
            editor.get_by_role("button", name="Download conflicting edits").click()
        assert json.loads(download.value.path().read_text())["title"] == "Draft title"
        print("PASS Preserve the saved value on a concurrent title edit and recover the other draft")

        expect(editor.locator("#share-viewer")).to_have_count(0)
        editor.locator("#share-author").fill("Editor A")
        editor.locator("#share-text").fill("Can we shorten this title?")
        editor.locator("#share-post").click()
        expect(editor.locator("#share-comments")).to_contain_text("Can we shorten this title?")
        share(owner)
        expect(owner.locator("#share-comments")).to_contain_text("Editor A", timeout=10000)
        owner.locator("[data-resolve]").click()
        expect(editor.locator("[data-resolve]")).to_have_text("Reopen", timeout=10000)
        with viewer.expect_response(lambda response: response.url.endswith("/api/session")) as response:
            viewer.reload()
        payload = response.value.text()
        assert "Can we shorten this title?" not in payload and "This line is for speakers only" not in payload
        expect(viewer.locator("main.presentation")).to_be_visible()
        print("PASS Post and resolve a comment anchored to the current stop, hidden from viewers")

        for key, page in ((edit_id, editor), (view_id, viewer)):
            owner.locator(f'[data-revoke="{key}"]').click()
            expect(page.locator("#share-info")).to_contain_text("no longer available", timeout=10000)
            expect(page.locator(".presentation")).not_to_be_visible()
            page.reload()
            expect(page.locator("#share-info")).to_contain_text("no longer available")
        owner.once("dialog", lambda dialog: dialog.accept())
        owner.locator("#share-delete").click()
        expect(owner.locator("#deck-name")).to_have_value(original)
        assert not errors, errors
        print("PASS Revoke active sessions and future visits, then remove the hosted copy")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        exercise(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/")
        browser.close()
