"""Small public projections. Never serialize a whole deck into a tool response."""
from collab import (audience_deck, pick as public_fields, project_background,
                    project_headings, project_image_style)
from .operations import visible_bounds
from .storage import Snapshot, WorkspaceError


def pick(obj, keys):
    return {k: v[:160] if isinstance(v, str) else v for k, v in public_fields(obj, keys).items()}


def walk(nodes, parent=None):
    for index, node in enumerate(nodes):
        yield node, parent, index
        if node['type'] == 'section':
            yield from walk(node['children'], node['id'])


def _trim(value, limit=160):
    return value[:limit] if isinstance(value, str) else ''


def summary(snapshot: Snapshot):
    deck = snapshot.deck
    return {
        "deck_id": snapshot.name, "revision": snapshot.revision,
        "title": _trim(deck["title"]), "version": deck["version"],
        "frames": len(deck["frames"]),
        "objects": sum(len(frame.get("items", [])) for frame in deck["frames"]),
        "stops": sum(n['type'] == 'stop' for n, _, _ in walk(deck["story"])),
        "connections": len(deck.get("connections", [])),
    }


def page(items, offset, limit):
    total = len(items)
    return {"total": total, "offset": offset, "next_offset": offset + limit if offset + limit < total else None,
            "entries": items[offset:offset + limit]}


def _backdrop_info(source):
    public = {}
    project_background(source, public)
    value = public["backdrop"]
    value.pop("src", None)
    return value


def _frame_info(frame):
    info = pick(frame, "id free x y w h theme illustration")
    for key in ["title", "subtitle", "eyebrow"]:
        if key in frame:
            info[key] = _trim(frame[key], 500)
    if frame.get("backdrop"):
        info["backdrop"] = _backdrop_info(frame)
    project_headings(frame, info)
    info["objects"] = len(frame.get("items", []))
    return info


def inspect_deck(snapshot, offset=0, limit=20):
    frames = snapshot.deck['frames']
    frame_page = page(frames, offset, limit)
    frame_page["entries"] = [_frame_info(f) for f in frame_page["entries"]]
    info = {**summary(snapshot), "frame_page": frame_page}
    if snapshot.deck.get("backdrop"):
        info["backdrop"] = _backdrop_info(snapshot.deck)
    return info


def inspect_frame(snapshot, frame_id, offset=0, limit=20):
    frame = next((f for f in snapshot.deck["frames"] if f["id"] == frame_id), None)
    if not frame:
        raise WorkspaceError("Unknown frame ID. Use inspect_deck to see frame IDs.")
    objects = page(frame.get("items", []), offset, limit)
    output = []
    for item in objects["entries"]:
        out = pick(item, "id type x y w h color direction align spacing fontSize weight rotation "
                         "opacity jumpId fontFamily italic underline lineHeight valign groupId locked "
                         "variant strokeWidth strokeColor")
        if item["type"] == "image":
            for key in ("zoom", "cropX", "cropY"):
                if type(item.get(key)) in (int, float):
                    out[key] = item[key]
            for key in ("flipX", "flipY"):
                if type(item.get(key)) is bool:
                    out[key] = item[key]
            project_image_style(item, out)
        if item["type"] in ("audio", "video"):
            out.update(pick(item, "clipStart clipEnd"))
            for flag in ("playOnEntry", "loop", "muted"):
                out[flag] = item.get(flag) is True
        if "text" in item:
            out["text"] = _trim(item["text"], 2000)
            if isinstance(item['text'], str) and len(item['text']) > len(out['text']):
                out["text_truncated"] = True
        if item.get("href"):
            out["external_link"] = True
        if item["type"] == "text" and item.get("runs"):
            out["runs"] = [pick(run, "start end bold italic underline color") for run in item['runs'][:32]]
            if len(item['runs']) > 32:
                out["runs_truncated"] = True
        output.append(out)
    objects['entries'] = output
    return {"deck_id": snapshot.name, "revision": snapshot.revision,
            "frame": _frame_info(frame), "objects": objects}


def inspect_story(snapshot, offset=0, limit=20):
    projection = audience_deck(snapshot.deck)
    frames = {f["id"]: f for f in projection["frames"]}
    objects = {(f["id"], o["id"]): o for f in frames.values() for o in f["items"]}
    playable = 0
    nodes = []
    for node, parent, index in walk(projection['story']):
        info = {**pick(node, "id type"), "title": _trim(node.get("title")),
                "parentId": parent, "index": index}
        if node["type"] == 'stop':
            target = node["target"]
            kind = target["type"]
            valid = True
            if kind in ("frame", "object"):
                frame = frames.get(target["frameId"])
                valid = frame is not None
                if kind == "object":
                    item = objects.get((target["frameId"], target["itemId"]))
                    valid = item is not None
                    if valid:
                        left, top, right, bottom = visible_bounds(frame, item)
                        valid = right > left and bottom > top
            elif kind == "wide":
                valid = len(set(target['frameIds']).intersection(frames)) >= 2
            if valid:
                playable += 1
            info["playable_index"] = playable if valid else None
            info["target"] = target
            if len(info['target'].get('frameIds', [])) > 100:
                info['target']['frameIds'] = info['target']['frameIds'][:100]
                info['frameIds_truncated'] = True
            info["transition"] = pick(node["transition"], "duration bend travel easing pullback")
            info["effects"] = node["effects"][:32]
            info["visibility"] = [pick(v, "itemId visible") for v in node["visibility"][:32]]
            if max(len(node['effects']), len(node['visibility'])) > 32:
                info['effects_truncated'] = True
        nodes.append(info)
    links = page(projection["connections"], offset, limit)
    links['entries'] = [pick(link, "id from to label color weight dash heads bend") for link in links['entries']]
    return {"deck_id": snapshot.name, "revision": snapshot.revision,
            "playable_stops": playable, "story": page(nodes, offset, limit), "connections": links}


def inspect_detail(snapshot, owner_id, field, offset=0, limit=20):
    """Page the long fields kept out of summary responses. Only public values are eligible."""
    public = audience_deck(snapshot.deck)
    if field in ("runs", "text"):
        owner = next((item for frame in public["frames"] for item in frame["items"]
                      if item["id"] == owner_id and item["type"] == "text"), None)
        if not owner:
            raise WorkspaceError("Use a text object ID from inspect_frame.")
        if field == "text":
            text = owner.get("text", "")
            if not isinstance(text, str):
                raise WorkspaceError("Invalid text. Re-export the file in Orbit.")
            # Keep each response bounded even for an unusually large imported text box.
            values = [text[i:i + 500] for i in range(0, len(text), 500)]
        else:
            values = [pick(run, "start end bold italic underline color") for run in owner.get("runs", [])]
    elif field in ("frameIds", "effects", "visibility"):
        owner = next((step for step, _, _ in walk(public["story"])
                      if step["id"] == owner_id and step["type"] == "stop"), None)
        if not owner:
            raise WorkspaceError("Use a stop ID from inspect_story.")
        if field == "frameIds":
            if owner["target"]["type"] != "wide":
                raise WorkspaceError("Use a wide stop ID for frameIds.")
            values = owner["target"]["frameIds"]
        elif field == "visibility":
            values = [pick(v, "itemId visible") for v in owner[field]]
        else:
            values = owner[field]
    else:
        raise WorkspaceError("Choose text, runs, frameIds, effects or visibility.")
    return {"deck_id": snapshot.name, "revision": snapshot.revision,
            "owner_id": owner_id, "field": field, "detail": page(values, offset, limit)}
