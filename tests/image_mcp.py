"""Opt-in local image placement with the official SDK and isolated temporary folders."""
import argparse
import asyncio
import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tempfile

from mcp import ClientSession
from PIL import Image, PngImagePlugin

from mcp_e2e import make_command, stdio, http, EXAMPLE


def make_image(path, color):
    image = Image.new("RGBA", (144, 96), color)
    metadata = PngImagePlugin.PngInfo()
    metadata.add_text("Description", "REMOVE_PRIVATE_TAG")
    image.save(path, format="PNG", pnginfo=metadata)


async def exercise(root, transport, render):
    folder, photos = root / 'Decks', root / 'Local pictures'
    folder.mkdir()
    photos.mkdir()
    portrait = photos / 'cover.png'
    make_image(portrait, '#bc3cd5')
    (photos/'private.txt').write_text('PRIVATE_FILE')
    command = make_command(folder, True, render)
    readonly = make_command(folder, False, False)
    option = ['--image-library', str(photos)]
    for invalid in [readonly+option,command+['--image-library',str(folder)]]:
        result = subprocess.run(invalid+['--print-config'], text=True, capture_output=True)
        assert result.returncode == 2 and not result.stdout
    check = json.loads(subprocess.check_output([*command,*option,'--check']))
    assert check['ready'] and check['eligible_images']==1 and str(photos) not in str(check)
    async with transport(command) as streams, ClientSession(*streams) as client:
        await client.initialize()
        tools = {t.name for t in (await client.list_tools()).tools}
        assert not tools.intersection({'list_images','place_image'})
    print('PASS Required local opt-in, separate directory and setup check')
    output = folder/'rehearsal.orbit.json'
    async with transport(command+option) as streams, ClientSession(*streams) as client:
        await client.initialize()
        tools = {t.name:t for t in (await client.list_tools()).tools}
        assert tools['list_images'].annotations.readOnlyHint
        assert tools['place_image'].annotations.destructiveHint
        async def call(name, expect_error=False, **kwargs):
            result = await client.call_tool(name,kwargs)
            assert result.isError == expect_error, (name,str(result.content)[:280])
            assert not any(term in str(result) for term in [
                str(root),'PRIVATE_FILE','REMOVE_PRIVATE_TAG','data:image','SPEAKER_SECRET'])
            if not expect_error:
                return result.structuredContent
        listing = await call('list_images')
        image, = listing['entries']
        assert image['image_id']=='cover.png' and image['revision']==hashlib.sha256(portrait.read_bytes()).hexdigest()
        assert 'private.txt' not in str(listing)
        doc = await call('create_deck', deck_id='rehearsal', title='Team')
        doc = await call('edit_deck', deck_id='rehearsal', expected_revision=doc['revision'],
                         mode='commit', operations=EXAMPLE)
        args = dict(deck_id='rehearsal',expected_revision=doc['revision'],image_id=image['image_id'],
                    image_revision=image['revision'],target={'action':'add','id':'photo','frameId':'intro',
                    'x':185,'y':40,'w':270,'alt':'Cover'})
        before=output.read_bytes()
        valid=await call('place_image',mode='validate',**args)
        assert not valid['saved'] and valid['pixels']=={'width':144,'height':96}
        for change in [dict(image_id='../private.png'),dict(image_id='missing.png'),
                       dict(image_revision='0'*64),dict(expected_revision='0'*64),
                       dict(target=dict(args['target'],id='intro')),dict(target=dict(args['target'],x=5000)),
                       dict(target=dict(args['target'],frameId='missing')),
                       dict(target=dict(action='replace',id='idea',alt='Wrong'))]:
            await call('place_image',True,mode='commit',**{**args,**change})
            assert output.read_bytes()==before
        saved=await call('place_image',mode='commit',**args)
        inserted=json.loads(output.read_text())['frames'][0]['items'][0]
        assert inserted['id']=='photo' and inserted['w']==270 and inserted['h']==180
        decoded=base64.b64decode(inserted['src'].split(',')[1])
        assert b'REMOVE_PRIVATE_TAG' not in decoded
        assert Image.open(io.BytesIO(decoded)).size==(144,96)
        await call('place_image',True,mode='commit',**args)
        style=await call('edit_deck',deck_id='rehearsal',expected_revision=saved['revision'],mode='commit',
                         operations=[dict(op='set_image',id='photo',mask='oval',zoom=175,filter='mono')])
        args.update(expected_revision=style['revision'],target=dict(action='replace',id='photo',alt='Final'))
        make_image(portrait, '#24967e')
        before=output.read_bytes()
        await call('place_image',True,mode='commit',**args)
        assert before==output.read_bytes()
        args['image_revision']=(await call('list_images'))['entries'][0]['revision']
        final=await call('place_image',mode='commit',**args)
        placed=json.loads(output.read_text())['frames'][0]['items'][0]
        assert placed['src']!=inserted['src']
        assert placed==dict(inserted,text='Final',src=placed['src'],zoom=175,mask='oval',filter='mono')
        await call('inspect_frame',deck_id='rehearsal',frame_id='intro')
        print('PASS Local image validation, atomic commit, SHA checks, aspect ratio, replacement and crop preservation')
        if render:
            await call('export_deck',deck_id='rehearsal',expected_revision=final['revision'],output_id='picture',format='html')
            text=(folder/'picture.html').read_text()
            assert placed['src'] in text and 'cover.png' not in text and str(photos) not in text
            print('PASS Embedded image in a portable presentation with no dependency on the local image folder')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--http',action='store_true')
    parser.add_argument('--render',action='store_true')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        asyncio.run(exercise(Path(work),http if args.http else stdio,args.render))
