"""Portable editor and MCP background contract, including public projections."""
import json
import shutil
import subprocess
import unittest

from collab import APIError, audience_deck
from test_operations import BLANK, INTRO, LABEL, OPEN, ROOT, apply_operations, parse_with_browser_model
from orbit_mcp.views import inspect_deck, inspect_frame
from orbit_mcp.storage import Snapshot, encode


MINT = dict(kind="gradient", color="#072442", color2="#056665", angle=55)
PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="


def background(value, frame=True, adapt=False):
    return dict(op="set_background", value=value, frameId="intro" if frame else None, adaptText=adapt)


class BackgroundTests(unittest.TestCase):
    def test_fill_ink_and_reset(self):
        deck = apply_operations(BLANK, [INTRO, LABEL, OPEN, background(MINT, adapt=True),
            background(dict(kind="solid", color="#fafafa"), frame=False),
            dict(op="add_canvas",id="floating"), dict(LABEL, id="free", frameId="floating")])
        self.assertEqual(deck["frames"][0]["items"][0]["color"], "#ffffff")
        self.assertEqual(deck["frames"][1]["items"][0]["color"], "#16182e")
        parsed = parse_with_browser_model(deck)
        self.assertEqual(parsed["frames"][0]["backdrop"], dict(MINT,ink="auto"))
        self.assertEqual(parsed["backdrop"],deck["backdrop"])
        result = apply_operations(deck, [background(None), background(None,frame=False)])
        self.assertNotIn("backdrop",result)
        self.assertNotIn("backdrop",result["frames"][0])

    def test_existing_photo_projection_does_not_send_media_to_tools(self):
        source = apply_operations(BLANK,[INTRO, OPEN])
        source["frames"][0]["items"].append(dict(id="picture",type="image",src=PHOTO,x=40,y=40,w=220,h=110))
        deck = apply_operations(source,[background(dict(kind="photo",imageId="picture",x=80,y=68,shade=50))])
        deck["frames"][0]["backdrop"].update(privateField="speaker", color="speaker")
        audience = audience_deck(deck)
        self.assertNotIn("speaker",str(audience))
        bg = audience["frames"][0]["backdrop"]
        self.assertEqual(bg,dict(kind="photo",x=80,y=68,shade=50,ink="auto",src=PHOTO))
        self.assertEqual(parse_with_browser_model(deck)["frames"][0]["backdrop"], bg)
        snapshot = Snapshot("sample","0"*64,deck)
        for response in (inspect_frame(snapshot,"intro"),inspect_deck(snapshot)):
            self.assertNotIn(PHOTO,str(response))
            self.assertNotIn("speaker",str(response))
        encode(deck)

    def test_protect_rich_text_locked_and_charts(self):
        source = apply_operations(BLANK,[INTRO,LABEL,OPEN])
        obj = source["frames"][0]["items"][0]
        source["frames"][0]["items"].extend([dict(obj,id="locked",locked=True),
            dict(obj,id="chart",groupId="chart-1"),dict(obj,id="style",runs=[dict(start=1,end=2,bold=True)])])
        result = apply_operations(source,[background(dict(kind="solid",color="#fff3ef"),adapt=True)])
        self.assertEqual([o["color"] for o in result["frames"][0]["items"]],
                         ["#16182e","#ffffff","#ffffff","#ffffff"])

    def test_invalid_fills(self):
        source = apply_operations(BLANK,[INTRO,LABEL,OPEN])
        for bad in (dict(MINT,angle=420), dict(kind="solid", color="red"), dict(kind="photo",imageId="label"),
                    dict(kind="photo",src=PHOTO),dict(kind="photo",imageId="missing")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                apply_operations(source,[background(bad)])
        for src in ("javascript:void(0)", "https://example.org/bg.jpg", "file:///example.png",
                    "data:image/svg+xml;base64,QQ==", PHOTO+"; color:red", "data:image/png;base64,AA'"):
            source["backdrop"] = dict(kind="photo",src=src)
            with self.assertRaises(APIError):
                audience_deck(source)
            self.assertNotIn("backdrop",parse_with_browser_model(source))

    @unittest.skipUnless(shutil.which("node"), "Requires Node.js")
    def test_same_ink_in_editor_and_server(self):
        from orbit_mcp.operations import background_ink
        colors = ["#000000","#ff3322","#242f60","#93f8c3","#ffffff","#898989"]
        backgrounds = [dict(kind="gradient",color=a,color2=b,ink="auto") for a in colors for b in colors]
        script = """
        import {readFileSync} from 'node:fs';
        import {backdropInk} from './model.js';
        console.log(JSON.stringify(JSON.parse(readFileSync(0,'utf8')).map(backdropInk)));
        """
        result = subprocess.run(["node","--input-type=module","-e",script],cwd=ROOT,
                                input=json.dumps(backgrounds),capture_output=True,check=True,text=True)
        self.assertEqual(json.loads(result.stdout),list(map(background_ink,backgrounds)))
