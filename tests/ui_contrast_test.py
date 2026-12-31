"""Finite CSS token/compositing invariants, not rendered WCAG conformance."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
TOKENS = ROOT / 'packages/ui/tokens.css'
SITE = ROOT / 'apps/website/public/site.css'
STALE_SELECTORS = [
    '#history-results[data-stale]', '#history-denominator[data-stale]',
    '#session-detail-content[data-stale]', '#model-catalog-results[data-stale]',
    '#investigation-results[data-stale="true"]',
    '#authorization-results[data-stale="true"]',
]
# Actual common usage surfaces, rather than every arbitrary token combination.
TEXT_PAIRS = [
    ('body', 'ink', 'surface'), ('console body', 'ink', 'bg'),
    ('secondary metadata', 'muted', 'surface'), ('console metadata', 'muted', 'bg'),
    ('code text', 'ink', 'code'), ('neutral badge', 'muted', 'code'),
    ('link', 'accent', 'surface'), ('console link', 'accent', 'bg'),
    ('primary button', 'on-accent', 'accent'),
    ('primary hover', 'on-accent', 'accent-hover'),
    ('secondary button', 'ink', 'surface'), ('secondary hover', 'ink', 'soft'),
    ('quiet button', 'muted', 'surface'), ('quiet hover', 'muted', 'soft'),
    ('placeholder', 'muted', 'surface'), ('input text', 'ink', 'surface'),
    ('good badge', 'success', 'success-bg'), ('warning status', 'warning', 'warning-bg'),
    ('error status', 'danger', 'danger-bg'), ('field error', 'danger', 'surface'),
]
FOCUS_SURFACES = ['surface', 'bg', 'raised', 'sidebar', 'soft', 'code', 'success-bg', 'warning-bg', 'danger-bg']


def token_sets(path=TOKENS):
    text = re.sub(r'/\*.*?\*/', '', path.read_text(), flags=re.S)
    result = {}
    for match in re.finditer(r':root(\[data-theme=dark\])?\s*\{([^}]*)\}', text):
        theme = 'dark' if match[1] else 'light'
        values = dict(re.findall(r'--([\w-]+):\s*(#[a-fA-F0-9]{3,8})(?=;|\s|$)', match[2]))
        result[theme] = {**result.get('light', {}), **values}
    return result


def rgb(value):
    value = value.removeprefix('#')
    if len(value) == 3:
        value = ''.join(c * 2 for c in value)
    if len(value) != 6:
        raise ValueError('This finite audit requires an opaque RGB colour.')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


def luminance(value):
    linear = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in value]
    return sum(c * w for c, w in zip(linear, (.2126, .7152, .0722)))


def contrast(one, two):
    darker, lighter = sorted((luminance(one), luminance(two)))
    return (lighter + .05) / (darker + .05)


def composite(front, back, opacity):
    return tuple(opacity * f + (1 - opacity) * b for f, b in zip(front, back))


def stale_opacity(selector, text=None):
    # Bounded source-rule extraction for the six unconditional stale selectors.
    # Not a general CSS cascade/computed-style engine.
    text = SITE.read_text() if text is None else text
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    normalized = lambda s: re.sub(r'[\s"\']', '', s)
    value = 1.0
    for match in re.finditer(r'([^{}]+)\{([^{}]*)\}', text):
        if normalized(selector) not in [normalized(s) for s in match[1].split(',')]:
            continue
        found = re.search(r'(?:^|;)\s*opacity\s*:\s*([.\d]+)', match[2])
        if found:
            value = float(found[1])
    return value


class StaticContrast(unittest.TestCase):
    def test_formula_controls(self):
        self.assertEqual(contrast(rgb('#000'), rgb('#fff')), 21)
        self.assertEqual(contrast(rgb('#666'), rgb('#666')), 1)
        # The observed .65 group-opacity case must remain a failing counterexample.
        self.assertLess(contrast(composite(rgb('#666'), rgb('#fff'), .65), rgb('#fff')), 4.5)
        self.assertLess(contrast(composite(rgb('#adadad'), rgb('#212121'), .65), rgb('#212121')), 4.5)

    def test_enabled_shared_token_text_pairs(self):
        for theme, values in token_sets().items():
            for label, foreground, background in TEXT_PAIRS:
                with self.subTest(theme=theme, usage=label):
                    self.assertGreaterEqual(contrast(rgb(values[foreground]), rgb(values[background])), 4.5)

    def test_named_field_and_focus_indicators(self):
        for theme, values in token_sets().items():
            for background in ['surface', 'bg', 'raised']:
                with self.subTest(theme=theme, fieldBoundary=background):
                    self.assertGreaterEqual(contrast(rgb(values['field-border']), rgb(values[background])), 3)
            for background in FOCUS_SURFACES:
                with self.subTest(theme=theme, outlineAdjacentTo=background):
                    self.assertGreaterEqual(contrast(rgb(values['focus']), rgb(values[background])), 3)

    def test_stale_enabled_metadata_remains_readable(self):
        for selector in STALE_SELECTORS:
            for theme, values in token_sets().items():
                with self.subTest(selector=selector, theme=theme):
                    background = rgb(values['surface'])
                    foreground = composite(rgb(values['muted']), background, stale_opacity(selector))
                    self.assertGreaterEqual(contrast(foreground, background), 4.5,
                                            'Historical informational metadata is not inactive-control text.')


if __name__ == '__main__':
    unittest.main(verbosity=2)
