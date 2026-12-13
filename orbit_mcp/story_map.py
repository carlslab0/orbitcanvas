"""Small public projections and the MCP Apps story map. Never send editable deck JSON to the view."""
from pathlib import Path
from mcp.types import CallToolResult, TextContent
from collab import audience_deck
from .operations import visible_bounds
from .storage import WorkspaceError
from .views import walk

URI = 'ui://orbit/story-map-v1.html'
MIME_TYPE = 'text/html;profile=mcp-app'


def _box(item):
    return [item[k] for k in 'xywh']


def _item_box(frame, item):
    x, y, right, bottom = visible_bounds(frame, item)
    if right > x and bottom > y:
        return [x, y, right - x, bottom - y]


def _bounds(boxes):
    if not boxes:
        return [0, 0, 1, 1]
    x = min(b[0] for b in boxes)
    y = min(b[1] for b in boxes)
    return [x, y, max(b[0] + b[2] for b in boxes) - x, max(b[1] + b[3] for b in boxes) - y]


def _title(value, fallback):
    return value.strip()[:120] if isinstance(value, str) and value.strip() else fallback


def project(snapshot, rendering):
    """Match playable stop order in story.js, including repeated stops and free-layer objects."""
    deck = audience_deck(snapshot.deck)
    frames = {f['id']: f for f in deck['frames']}
    entries = [stop for stop, _, _ in walk(deck['story']) if stop['type'] == 'stop']
    if (len(frames) > 300 or len(entries) > 500 or len(deck['connections']) > 500
            or sum(len(f['items']) for f in frames.values() if f.get('free')) > 500):
        raise WorkspaceError('Story map limit reached. Use inspect_story for a paged outline.')
    items = {(f['id'], i['id']): i for f in frames.values() for i in f['items']}
    cards, boxes, connections = [], {}, []
    for frame in frames.values():
        key = frame['id']
        if frame.get('free'):
            free = []
            for item in frame['items']:
                box = _item_box(frame, item)
                if box:
                    free.append(box)
                    cards.append({'box': box, 'id': item['id'], 'free': True})
            if free:
                boxes[key] = _bounds(free)
            continue
        boxes[key] = _box(frame)
        label = frame.get('title') or next((i.get('text') for i in frame['items'] if i['type'] == 'text'), '')
        cards.append({'box': boxes[key], 'id': key, 'name': _title(label, 'Untitled frame'),
                      'theme': frame.get('theme') if isinstance(frame.get('theme'), str) else 'white'})
    for link in deck['connections']:
        start, end = link.get('from'), link.get('to')
        if isinstance(start, str) and isinstance(end, str) and start in boxes and end in boxes:
            connections.append([boxes[start], boxes[end], _title(link.get('label'), '')])
    all_content = _bounds(list(boxes.values()))
    steps = []
    for stop in entries:
        target = stop['target']
        kind = target['type']
        key = target.get('frameId')
        frame = frames.get(key) if isinstance(key, str) else None
        name, focus = 'Overview', None
        if kind == 'canvas':
            box = all_content
        elif kind == 'region':
            box, name = _box(target['rect']), 'Custom view'
        elif kind == 'wide':
            members = set(target['frameIds']).intersection(frames)
            if len(members) < 2:
                continue
            box = _bounds([boxes[k] for k in members if k in boxes])
            name = 'Wide view'
        elif not frame:
            continue
        elif kind == 'object':
            item = items.get((key, target['itemId']))
            if not item or not (box := _item_box(frame, item)):
                continue
            name = _title(item.get('text'), 'Detail')
            focus = item['id'] if frame.get('free') else key
        else:
            box, focus = _box(frame), key
            name = _title(frame.get('title'), 'Frame')
        steps.append({'title': _title(stop.get('title'), name), 'kind': kind,
                      'focus': focus, 'box': box, 'effects': len(stop['effects'])})
    return {'title': _title(deck.get('title'), 'Untitled'), 'deck_id': snapshot.name,
            'revision': snapshot.revision, 'render': rendering, 'cards': cards,
            'links': connections, 'steps': steps, 'bounds': _bounds([all_content, *(s['box'] for s in steps)]),
            'skipped': len(entries) - len(steps), 'freeText': any(
                f.get('free') and any(i['type'] == 'text' for i in f['items']) for f in frames.values())}


def register(server, store, read, styles):
    @server.resource(URI, mime_type=MIME_TYPE, name='Orbit story map',
                     meta={'ui': {'csp': {'connectDomains': [], 'resourceDomains': []}}})
    def story_map() -> str:
        """Interactive map with no network or filesystem access."""
        return Path(__file__).with_name('story_map.html').read_text(encoding='utf-8')

    @server.tool(annotations=read, meta={'ui': {'resourceUri': URI}, 'ui/resourceUri': URI})
    def show_story(deck_id: str) -> CallToolResult:
        """Open an interactive story map in MCP Apps clients or return a text outline. Private notes are excluded."""
        view = project(store.load(deck_id), store.render)
        view['styles'] = styles
        count = len(view['steps'])
        outline = [f"{view['title']} · {count} playable stops"]
        outline += [f"{i}. {s['title']} ({s['kind']})" for i, s in enumerate(view['steps'][:40], 1)]
        if count > 40:
            outline.append('Use inspect_story for the complete paged outline.')
        if view['skipped']:
            outline.append(f"{view['skipped']} unresolved stop(s) omitted. Use audit_deck to check them.")
        return CallToolResult(content=[TextContent(type='text', text='\n'.join(outline))],
                              structuredContent={'deck_id': deck_id, 'revision': view['revision'],
                                                 'playable_stops': count, 'skipped': view['skipped']},
                              _meta={'orbitStory': view})
