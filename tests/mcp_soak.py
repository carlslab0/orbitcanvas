"""Cross-client integrity test. Use --seconds 2520 for a full rehearsal session.

One stdio editor and a local HTTP client race to update one revision. One must
win, while the other can inspect the committed state, reconnect and continue.
Only temporary files are used. No service is retained after completion.
"""
import argparse
import asyncio
from contextlib import AsyncExitStack
import json
from pathlib import Path
import tempfile
import time

from mcp_e2e import EXAMPLE, ClientSession, http, make_command, stdio


async def connect(stack, transport, command):
    channels = await stack.enter_async_context(transport(command))
    session = await stack.enter_async_context(ClientSession(*channels))
    await session.initialize()
    return session


async def tool(client, name, **kwargs):
    response = await client.call_tool(name, kwargs)
    assert not response.isError, str(response.content)[:200]
    return response.structuredContent


async def rehearsal(folder, seconds, interval):
    command = make_command(folder, True, False)
    start = time.monotonic()
    count = reconnects = 0
    revisions = set()
    async with AsyncExitStack() as stack:
        first = await connect(stack, stdio, command)
        info = await tool(first, "create_deck", deck_id="live", title="Rehearsal")
        await tool(first, "edit_deck", deck_id="live", mode="commit", expected_revision=info["revision"], operations=EXAMPLE)
        path = folder / 'live.orbit.json'
        fixture = json.loads(path.read_text())
        fixture["story"][1]["notes"] = "PRIVATE-NOTES"
        fixture["frames"][0]["items"].append(dict(id="voice", type="audio", x=8, y=18,
            w=180, h=90, text="Intro", src="data:audio/wav;base64,UklGRg=="))
        path.write_text(json.dumps(fixture), encoding="utf-8")
        # Keep the HTTP server running and reconnect the stdio peer periodically.
        remote = await connect(stack, http, command)
        while count < 2 or time.monotonic() - start < seconds:
            async with AsyncExitStack() as peer:
                local = first if not reconnects else await connect(peer, stdio, command)
                reconnects += 1
                for _ in range(12):
                    before = await tool(local, "inspect_deck", deck_id="live")
                    assert before["revision"] not in revisions
                    revisions.add(before["revision"])
                    # Distinct competing edits touch seven separate parts of the
                    # document. Any partial write will mix the clients' markers.
                    colors = ["#320476", "#3364ab"]
                    photos = [dict(kind="solid", color=color) for color in colors]
                    proposals = [{"deck_id": "live", "mode": "commit", "expected_revision": before["revision"],
                                  "operations": [
                                      {"op": "set_title", "title": f"Round {count} by {i}"},
                                      dict(op="set_background", value=photos[i]),
                                      dict(op="set_heading",frameId="intro",field="title",value=dict(x=16+i,size=50+i)),
                                      dict(op="update_connection",id="path",bend=40+i,heads="both",weight=6+i),
                                      dict(op="update_effect",id="reveal",stopId="detail",motion="path",
                                           path=[[20+i,-30-i],[50+i,-5-i]]),
                                      dict(op="update_stop", id=fixture["story"][1]["id"],
                                           transition=dict(travel="custom", pullback=20+30*i)),
                                      dict(op="set_media", id="voice", clipStart=1.5+i,
                                           clipEnd=4.5+i, playOnEntry=not i)]}
                                 for i in range(2)]
                    responses = await asyncio.gather(local.call_tool("edit_deck", proposals[0]),
                                                     remote.call_tool("edit_deck", proposals[1]))
                    winners = [v for v in responses if not v.isError]
                    assert len(winners) == 1, str(responses)[:300]
                    loser = next(v for v in responses if v.isError)
                    assert any(word in loser.content[0].text.lower() for word in ("busy", "conflict")), loser.content[0].text
                    current = await tool(remote, "inspect_deck", deck_id="live")
                    assert current['revision'] == winners[0].structuredContent['revision']
                    committed = json.loads(path.read_text())
                    winner = responses.index(winners[0])
                    assert current['title'] == committed['title'] == f"Round {count} by {winner}"
                    assert committed["backdrop"]["color"] == colors[winner]
                    assert committed["frames"][0]["headings"]["title"]["size"]==50+winner
                    assert committed["connections"][0]["bend"]==40+winner
                    assert committed["story"][2]["effects"][0]["path"]==[[20+winner,-30-winner],[50+winner,-5-winner]]
                    assert committed["story"][1]["transition"]["pullback"] == 20+30*winner
                    clip = committed["frames"][0]["items"][-1]
                    assert (clip["clipStart"],clip["clipEnd"]) == (1.5+winner,4.5+winner)
                    assert clip.get("playOnEntry",False) == (winner==0)
                    assert committed["story"][1]["notes"] == "PRIVATE-NOTES"
                    story = await tool(local, "inspect_story", deck_id="live")
                    assert 'PRIVATE-NOTES' not in str(story)
                    assert story["story"]["total"] == 3 and story["connections"]["total"] == 1
                    count += 1
                    elapsed = time.monotonic() - start
                    print(f"{elapsed:.1f}s · {count} verified races · {reconnects} stdio connections", flush=True)
                    if count >= 2 and elapsed >= seconds:
                        break
                    if interval:
                        await asyncio.sleep(min(interval, max(0, seconds - elapsed)))
    print(f"PASS {count} durable edits and {count} rejected competing writes")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seconds', type=int, default=5)
    parser.add_argument('--interval', type=float, default=.1)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        asyncio.run(rehearsal(Path(work), args.seconds, args.interval))
