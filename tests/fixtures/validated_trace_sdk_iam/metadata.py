"""Strict fixture expectation for genuine issuance, using released catalog order."""
from datetime import datetime
import re
def expected_operations(operations,scopes,catalog):
 ids=[v['id']for v in catalog];assert len(ids)==len(set(ids))
 assert len(operations)==len(set(operations))and len(scopes)==len(set(scopes))
 assert scopes and all(v in ['read','write','export']for v in scopes)
 selected=[v['id']for v in catalog if v['id']in operations]
 assert set(selected)==set(operations)and all(v['capability']in scopes for v in catalog if v['id']in operations)
 return selected
def verify(value,name,scopes,operations,expires,catalog):
 assert value['allowedOperations']==expected_operations(operations,scopes,catalog)
 assert value['scopes']==scopes and value['roleCeiling']==('Operator'if'write'in scopes else'Viewer')
 assert re.fullmatch('[a-f0-9-]{36}',value['id'])is not None
 assert re.fullmatch('evlab_[a-f0-9]{64}',value['token'])is not None
 assert value['name']==name and value['showOnce']is True and value['generation']==1 and value['revokedAt']is None
 assert value['tokenHint']==value['token'][-6:]
 assert datetime.fromisoformat(value['expiresAt'].replace('Z','+00:00'))==datetime.fromisoformat(expires.replace('Z','+00:00'))
