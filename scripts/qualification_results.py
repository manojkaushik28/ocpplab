"""Read actual unittest totals; historical minimums must not cap growing suites."""
import re
import json
import subprocess

def catalog_revision(root):
    """Record the actual rebuilt native catalog, including on older checkpoints."""
    result=subprocess.run([str(root/'.local/native/lab'),'--schema'],cwd=root,capture_output=True,text=True,timeout=15)
    if result.returncode:raise RuntimeError('Native catalog observation failed.')
    try:revision=json.loads(result.stdout)['revision']
    except (ValueError,KeyError,TypeError):raise RuntimeError('Native catalog observation is invalid.') from None
    if not isinstance(revision,str) or not re.fullmatch(r'local-v1\.\d+',revision):raise RuntimeError('Native catalog revision is invalid.')
    return revision

def test_count(output,minimum):
    if minimum is None:return None
    found=re.search(r'Ran (\d+) tests? in .*\n\nOK(?:\n|$)',output)
    if not found or int(found[1])<minimum:raise RuntimeError('The complete required unittest result was not observed.')
    return int(found[1])
