"""Create a small interactive Orbit tutorial through the standard MCP client.

No model, prompt, credentials, or network access required. Run from a checkout:
python examples/tour.py /path/to/your/new/folder [--render]
"""
import argparse
import asyncio
import os
from pathlib import Path
import sys
import tempfile

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

OUTLINE = {
    "title": "Orbit and MCP",
    "subtitle": "Click a topic to explore or follow the arrows through this offline tour.",
    "theme": "dusk",
    "topics": [
        {"title": "Choose a workspace", "body": "Create a folder for the decks you want your MCP client to see.",
         "subtopics": [
             {"title": "Open the project menu", "body": "Choose MCP workspace, then Client setup. Use the paths on your computer."},
             {"title": "Save a copy", "body": "Choose the same folder under Deck files. Keep private notes unchecked."},
         ]},
        {"title": "Make an edit", "body": "Start with inspect_deck. Copy its revision so you can catch changes by another editor.",
         "subtopics": [
             {"title": "Check first", "body": "Use edit_deck in validate mode. With rendering on, preview_edit shows the result before you save."},
             {"title": "Save once", "body": "Send the same revision and operations in commit mode. For a conflict, read the deck again."},
         ]},
        {"title": "Present anywhere", "body": "Press E and click a detail. Drag to pan. Press Esc to return. In the editor, Save view remembers a camera position.",
         "subtopics": [
             {"title": "Check the path", "body": "Try show_story for a map or outline. Select a frame, or use the arrows to follow the route."},
             {"title": "Take it offline", "body": "Export HTML for interactive playback. Choose PDF or PPTX for static slides."},
         ]},
    ],
}


async def create(directory: Path, render: bool):
    server = Path(__file__).resolve().parents[1] / "orbit_mcp_server.py"
    args = [str(server), '--workspace', str(directory), '--allow-write']
    if render:
        args.append('--allow-render')
    params = StdioServerParameters(command=sys.executable, args=args,
                                   env={k: v for k, v in os.environ.items() if k.startswith('PLAYWRIGHT_')})
    deck_id = "Orbit-MCP-tour"
    async with stdio_client(params) as channels, ClientSession(*channels) as client:
        await client.initialize()

        async def call(tool, **params):
            result = await client.call_tool(tool, {"deck_id": deck_id, **params})
            if result.isError:
                raise RuntimeError(result.content[0].text)
            return result.structuredContent

        stats = await call("create_from_outline", outline=OUTLINE, mode="validate")
        print("Planned deck", stats["preview"])
        deck = await call("create_from_outline", outline=OUTLINE, mode="commit")
        # Use the authoring API to emphasize one phrase and bend the overview move.
        edits = [
            {"op": "update_item", "id": "panel-2-body", "runs": [
                {"start": 11, "end": 23, "bold": True, "underline": True},
            ]},
            {"op": "update_stop", "id": "map", "transition": {"bend": 96, "duration": 1200}},
        ]
        await call("edit_deck", operations=edits, expected_revision=deck["revision"], mode="validate")
        deck = await call("edit_deck", operations=edits, expected_revision=deck["revision"], mode="commit")
        route = await call("show_story")
        if route["skipped"] or route["revision"] != deck["revision"]:
            raise RuntimeError("The story has changed or contains an unresolved stop.")
        print("Playable stops", route["playable_stops"])
        report = await call("audit_deck")
        print("Final checks", report['summary'])
        print(directory / (deck_id + ".orbit.json"))
        if render:
            for fmt in ['html', 'png']:
                out = await call("export_deck", expected_revision=deck["revision"], output_id=deck_id, format=fmt)
                print(directory / out['filename'])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Parent for a new, unique tour folder")
    parser.add_argument("--render", action="store_true", help="Also make HTML and PNG with Playwright")
    options = parser.parse_args()
    options.folder.mkdir(parents=True, exist_ok=True)
    target = Path(tempfile.mkdtemp(prefix="orbit-tour-", dir=options.folder.resolve()))
    asyncio.run(create(target, options.render))
