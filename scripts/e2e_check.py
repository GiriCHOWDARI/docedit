import os
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173"

# Prepare a sample upload file
sample_path = "/tmp/sample_notes.md"
with open(sample_path, "w") as f:
    f.write("# Meeting Notes\n\n- Discuss roadmap\n- Assign owners\n\nFollow up next week.\n")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    errors = []
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    page.goto(BASE)
    page.wait_for_selector("text=DocEdit", timeout=10000)

    # --- Create + edit + rename as Alice ---
    page.click("text=+ New document")
    page.wait_for_timeout(600)
    title_input = page.locator("input[placeholder='Untitled document']")
    title_input.fill("Q1 Product Roadmap")
    page.wait_for_timeout(100)

    editor = page.locator(".ProseMirror")
    editor.click()
    page.keyboard.type("This is the roadmap overview.")
    page.keyboard.press("Enter")
    page.click("button[title='Bold']")
    page.keyboard.type("Key priority: ")
    page.click("button[title='Bold']")
    page.keyboard.type("ship the editor.")
    page.keyboard.press("Enter")
    page.click("button[title='Bullet list']")
    page.keyboard.type("Item one")
    page.keyboard.press("Enter")
    page.keyboard.type("Item two")
    page.wait_for_timeout(1200)
    page.screenshot(path="/tmp/02_editing.png")

    # --- Upload a file ---
    with page.expect_file_chooser() as fc_info:
        page.click("text=↑ Upload .txt / .md")
    fc_info.value.set_files(sample_path)
    page.wait_for_timeout(800)
    page.screenshot(path="/tmp/03_after_upload.png")

    # --- Share the roadmap doc with Bob ---
    page.click("text=Q1 Product Roadmap")
    page.wait_for_timeout(400)
    page.click("button:has-text('Share')")
    page.wait_for_timeout(300)
    modal = page.locator(".fixed.inset-0")
    modal.locator("select").select_option(label="Bob Martin (bob@docedit.test)")
    modal.locator("button:has-text('Share')").click()
    page.wait_for_timeout(500)
    page.screenshot(path="/tmp/04_shared.png")
    modal.locator("text=✕").click()

    # --- Switch to Bob, confirm shared doc visible, content intact ---
    page.locator("header select").select_option(label="Bob Martin")
    page.wait_for_timeout(800)
    page.screenshot(path="/tmp/05_bob_sidebar.png")
    assert page.locator("text=Shared with you").count() > 0
    page.click("text=Q1 Product Roadmap")
    page.wait_for_timeout(500)
    page.screenshot(path="/tmp/06_bob_opens_shared.png")
    assert page.locator("text=Shared by alice@docedit.test").count() > 0
    assert page.locator("text=This is the roadmap overview.").count() > 0
    # Title should be read-only for a non-owner
    assert page.locator("input[placeholder='Untitled document']").is_disabled()

    # --- Switch back to Alice, confirm no duplicate rows, title persisted ---
    page.locator("header select").select_option(label="Alice Chen")
    page.wait_for_timeout(600)
    page.screenshot(path="/tmp/07_alice_sidebar_final.png")

    print("console/page errors:", errors)
    browser.close()
