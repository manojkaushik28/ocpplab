"""Pure source preparation for a fresh copy. Never runs or edits the owner."""
import hashlib
import re


def _replace_once(value, old, new):
    if value.count(old) != 1:
        raise ValueError("EXACT_ORIGINAL_CONSUMER_REQUIRED")
    return value.replace(old, new)


def candidate_sources(consumer, owner):
    """Produce candidate bytes only; caller owns inverse proofs and review pins."""
    old = consumer.decode("utf-8")
    source = _replace_once(old,
        "Path(__file__).with_name('bodies.py')];pins=",
        "Path(__file__).with_name('bodies.py'),Path(__file__).with_name('latch.py')];pins=")
    before = "  cleanup_failure=None\n"
    after = """  latch=None
  if failure is not None and stage=='OriginalOwnerReady':
   try:
    probe=load('owned_boot_latch',Path(__file__).with_name('latch.py'))
    latch=probe.read_failure(stage,failure,descriptor,d,workspace,run,station,session['identity'],deadline,live)
   except Exception:latch={'status':'Unavailable'}
  cleanup_failure=None
"""
    source = _replace_once(source, before, after)
    source = _replace_once(source, ";p=out/'read-command-consumer-report.json';",
        "\n  if latch is not None:report['bootSourceLatch']=latch\n  p=out/'read-command-consumer-report.json';")
    original_sha = hashlib.sha256(consumer).hexdigest()
    revised = source.encode("utf-8")
    revised_sha = hashlib.sha256(revised).hexdigest()
    original_owner = owner.decode("utf-8")
    if not re.search(r"^CONSUMER_SHA='[a-f0-9]{64}'$", original_owner, re.M):
        raise ValueError("EXACT_ORIGINAL_OWNER_REQUIRED")
    updated = _replace_once(original_owner, "CONSUMER_SHA='" + original_sha + "'",
                           "CONSUMER_SHA='" + revised_sha + "'")
    return revised, updated.encode("utf-8")
