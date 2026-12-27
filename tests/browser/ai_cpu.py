"""Opt-in real Wllama smoke test. Download only Orbit's pinned JS and WASM
from jsDelivr (about 10–17 MB) with --download, or supply both files with
--runtime-dir. The miniature GGUF is generated locally. Inference is offline.
"""
import argparse
import re
from hashlib import sha256
from pathlib import Path
from struct import pack
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import sync_playwright


def tiny_model():
    """Write GGUF v3 with one inert attention block and 27,040 F32 parameters.

    Input tokens map to the first coordinate, which predicts 'Orbit'. That
    special embedding maps to the second coordinate, which predicts EOS.
    """
    def string(value):
        data = value.encode()
        return pack('<Q', len(data)) + data

    vocab = ['<unk>', '<s>', '</s>'] + [f'<0x{i:02X}>' for i in range(256)] + ['▁', 'Orbit']
    n = len(vocab)
    fields = {
        'general.architecture': (8, string('llama')),
        'general.name': (8, string('Orbit synthetic fixture')),
        'llama.context_length': (4, pack('<I', 4096)),
        'llama.embedding_length': (4, pack('<I', 32)),
        'llama.block_count': (4, pack('<I', 1)),
        'llama.feed_forward_length': (4, pack('<I', 64)),
        'llama.attention.head_count': (4, pack('<I', 1)),
        'llama.attention.head_count_kv': (4, pack('<I', 1)),
        'llama.rope.dimension_count': (4, pack('<I', 32)),
        'llama.attention.layer_norm_rms_epsilon': (6, pack('<f', 1e-5)),
        'general.file_type': (4, pack('<I', 0)),
        'tokenizer.ggml.model': (8, string('llama')),
        'tokenizer.ggml.tokens': (9, pack('<IQ', 8, n) + b''.join(map(string, vocab))),
        'tokenizer.ggml.scores': (9, pack('<IQ', 6, n) + bytes(4*n)),
        'tokenizer.ggml.token_type': (9, pack('<IQ261i', 5, n, 2, 3, 3, *([6]*256), 1, 1)),
        'tokenizer.ggml.unknown_token_id': (4, pack('<I', 0)),
        'tokenizer.ggml.bos_token_id': (4, pack('<I', 1)),
        'tokenizer.ggml.eos_token_id': (4, pack('<I', 2)),
        'tokenizer.ggml.add_bos_token': (7, b'\x01'),
        'tokenizer.ggml.add_eos_token': (7, b'\x00'),
        'tokenizer.chat_template': (8, string("{{ messages[0]['content'] }}")),
    }
    embedding = pack('<f', 1) + bytes(124)
    output = bytearray(128*n)
    output[-128:-124] = output[2*128+4:2*128+8] = pack('<f', 8)
    tensors = {
        'token_embd': ((32,n), embedding*(n-1) + bytes(4) + embedding[:124]),
        'output': ((32,n), output),
    }
    for norm in ('output_norm','blk.0.attn_norm','blk.0.ffn_norm'):
        tensors[norm] = ((32,), pack('<f', 1)*32)
    for part in ('attn_q','attn_k','attn_v','attn_output'):
        tensors['blk.0.'+part] = ((32,32), bytes(32*32*4))
    for part in ('ffn_gate','ffn_down','ffn_up'):
        tensors['blk.0.'+part] = ((64,32) if part == 'ffn_down' else (32,64), bytes(32*64*4))

    head = bytearray(pack('<4sIQQ', b'GGUF', 3, len(tensors), len(fields)))
    for key, (kind, data) in fields.items():
        head += string(key) + pack('<I', kind) + data
    values = bytearray()
    for name, (shape, data) in tensors.items():
        head += string(name + '.weight') + pack('<I', len(shape))
        head += pack('<'+'Q'*len(shape)+'IQ', *shape, 0, len(values))
        values += data
    return bytes(head + bytes(-len(head) % 32) + values)


def exercise(browser, *, download=False, runtime_dir=None, compat=False):
    from studio_suite import serve

    with TemporaryDirectory() as work, browser.new_context(service_workers='block') as context:
        root = Path(work)
        module = Path(__file__).resolve().parents[2] / 'web' / 'ai' / 'ai-cpu.js'
        (root / module.name).write_bytes(module.read_bytes())
        (root / 'index.html').write_text('<link rel="icon" href="data:,"><input type=file>')
        page = context.new_page()
        if compat:
            page.add_init_script('Object.defineProperty(WebAssembly, "Suspending", {value:undefined})')
        with serve(root) as origin:
            page.goto(origin)
            fixture = root / 'fixture.gguf'
            fixture.write_bytes(tiny_model())
            page.set_input_files('input', fixture)
            assets = page.evaluate("""async () => {
                window.cpu = await import('./ai-cpu.js');
                if (!cpu.cpuSupported()) throw Error('CPU runtime unsupported');
                return cpu.cpuAssets;
            }""")
            files = {}
            for _, url, digest in assets:
                assert url.startswith('https://cdn.jsdelivr.net/npm/@wllama/')
                if download:
                    print('Downloading pinned runtime asset', url)
                    with urlopen(url, timeout=60) as response:
                        data = response.read()
                else:
                    data = (runtime_dir / Path(url).name).read_bytes()
                assert sha256(data).hexdigest() == digest
                files[url] = data
            requests = []

            def intercept(route):
                url = route.request.url
                requests.append(url)
                if url in files:
                    route.fulfill(body=files[url], headers={'Access-Control-Allow-Origin': '*'})
                else:
                    route.abort()

            context.route(re.compile('^https?://'), intercept)
            assert page.evaluate('async () => { await cpu.cpuDownload(); return cpu.cpuCached() }')
            assert requests == list(files)
            # WebKit's offline emulation also denies local File/Blob reads.
            # Block every network request and socket and fail on any attempt.
            def deny(route):
                requests.append(route.request.url)
                route.abort()

            def reject_socket(socket):
                requests.append(socket.url)
                socket.close()

            context.route(re.compile('^https?://'), deny)
            context.route_web_socket('**/*', reject_socket)
            if browser.browser_type.name != 'webkit':
                context.set_offline(True)
            infer = """async () => {
                const runner = cpu.cpuRun(document.querySelector('input').files[0]);
                try {
                    const reply = await runner.send('Private input');
                    if (reply.trim() !== 'Orbit') throw Error('Unexpected plain completion');
                    const schema = {type:'object',properties:{word:{type:'string',enum:['Orbit']}},
                        required:['word'],additionalProperties:false};
                    const json = await runner.send('Another input',{schema});
                    if (JSON.parse(json).word !== 'Orbit') throw Error('Unexpected structured result');
                } finally { runner.close(); }
            }"""
            try:
                page.evaluate(infer)
            except Exception:
                # Replay only the tiny synthetic model with worker diagnostics.
                # Production deliberately hides library errors and prompt text.
                debug = module.read_text().replace(
                    'catch { self.postMessage({failed:true}); }',
                    'catch (error) { self.postMessage({reason:String(error)}); }'
                ).replace('if (data.ready && !writing)', 'if (data.reason) reject(Error(data.reason)); else if (data.ready && !writing)').replace(
                    'worker.onmessageerror = () => reject(Error(writing ? generationError : loadError))',
                    'worker.onmessageerror = e => reject(Error(e.message || "Worker failed to start"))')
                page.evaluate("""async code => {
                    const url = URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
                    try { window.cpu = await import(url); } finally { URL.revokeObjectURL(url); }
                }""", debug)
                page.evaluate(infer)
                raise
            assert requests == list(files), requests
            print('PASS Offline GGUF chat and structured CPU inference', browser.browser_type.name, assets[1][1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--download', action='store_true', help='Fetch the pinned runtime files from jsDelivr')
    source.add_argument('--runtime-dir', type=Path, help='Directory with index.js and wllama.wasm')
    parser.add_argument('--browser', choices=('chromium', 'firefox', 'webkit'), default='chromium')
    parser.add_argument('--chromium', help='Path to system Chromium')
    parser.add_argument('--compat', action='store_true', help='Exercise the compatibility runtime without JSPI')
    args = parser.parse_args()
    with sync_playwright() as pw:
        executable = args.chromium if args.browser == 'chromium' else None
        with getattr(pw, args.browser).launch(executable_path=executable) as browser:
            exercise(browser, download=args.download, runtime_dir=args.runtime_dir, compat=args.compat)
