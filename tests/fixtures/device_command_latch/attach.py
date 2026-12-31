"""Second fixture-only splice after the reviewed boot-latch preparation."""
import hashlib


def _replace_once(value, old, new):
    if value.count(old) != 1:
        raise ValueError("EXACT_BOOT_CONSUMER_REQUIRED")
    return value.replace(old, new)


def candidate_sources(consumer, owner):
    text = consumer.decode("utf-8")
    text = _replace_once(text, "Path(__file__).with_name('latch.py')];pins=",
                         "Path(__file__).with_name('latch.py'),Path(__file__).with_name('command_latch.py')];pins=")
    text = _replace_once(text, "  cleanup_failure=None\n", """  command_latch=None
  if failure is not None and stage=='OriginalCommandCheckpoint':
   try:
    boot=load('owned_boot_latch',Path(__file__).with_name('latch.py'))
    probe=load('owned_command_latch',Path(__file__).with_name('command_latch.py'))
    command_latch=probe.read_failure(boot,stage,failure,descriptor,d,workspace,run,station,session['identity'],admission,deadline,live)
   except Exception:command_latch={'status':'Unavailable'}
  cleanup_failure=None
""")
    text = _replace_once(text, "  p=out/'read-command-consumer-report.json';",
                         "  if command_latch is not None:report['commandSourceLatch']=command_latch\n"
                         "  p=out/'read-command-consumer-report.json';")
    next_consumer = text.encode("utf-8")
    next_owner = _replace_once(owner.decode("utf-8"),
        "CONSUMER_SHA='" + hashlib.sha256(consumer).hexdigest() + "'",
        "CONSUMER_SHA='" + hashlib.sha256(next_consumer).hexdigest() + "'")
    return next_consumer, next_owner.encode("utf-8")
