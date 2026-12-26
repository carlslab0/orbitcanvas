"""Exercise the same parser and playback checks as the browser editor."""
import json
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]


def parse_with_browser_model(deck):
    if not shutil.which("node"):
        raise unittest.SkipTest("Node required to run the real editor model.")
    source = """
      import {readFileSync} from 'node:fs';
      import {parseDeck} from './web/core/model.js';
      import {storySteps, viewForStop} from './web/core/story.js';
      import {timelineForStop} from './web/core/animation.js';
      const deck = parseDeck(readFileSync(0, 'utf8'));
      for (const step of storySteps(deck)) {
        if (!viewForStop(deck, step)) throw Error('Missing stop target');
        if (timelineForStop(deck, step).effects.length !== step.effects.length)
          throw Error('Unplayable object effect');
      }
      console.log(JSON.stringify(deck));
    """
    result = subprocess.run(
        ["node", "--input-type=module", "-e", source],
        cwd=ROOT, text=True, input=json.dumps(deck), capture_output=True, timeout=15,
    )
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)
