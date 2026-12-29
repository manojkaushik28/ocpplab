"""Actual published MCP example with controlled RPC, no sockets or credentials."""
from pathlib import Path
import importlib.util,unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('owned_mcp_example',ROOT/'packages/clients/examples/mcp_readonly.py');example=importlib.util.module_from_spec(spec);spec.loader.exec_module(example)
class MCPExampleDiscovery(unittest.TestCase):
 def test_complete_workflow_finds_station_tool_on_later_discovery_page(self):
  calls=[]
  def rpc(port,token,method,params,identifier):
   calls.append((method,params))
   if method=='initialize':return{'protocolVersion':example.VERSION,'serverInfo':{'name':'EV Lab'}}
   if method=='notifications/initialized':return None
   if method=='tools/list':return{'tools':[{'name':'other'}],'nextCursor':'opaque'}if not params else{'tools':[{'name':'stations_list','annotations':{'readOnlyHint':True}}]}
   self.assertEqual((method,params),('tools/call',{'name':'stations_list','arguments':{'limit':'10'}}));return{'isError':False,'structuredContent':{'items':[{'id':'synthetic'}]}}
  with patch.object(example,'rpc',side_effect=rpc):self.assertEqual(example.list_stations(1,'synthetic-fixture-only'),1)
  self.assertEqual([p for m,p in calls if m=='tools/list'],[{}, {'cursor':'opaque'}])
 def test_discovery_loop_is_refused(self):
  with patch.object(example,'rpc',side_effect=[{'tools':[{'name':'a'}],'nextCursor':'x'},{'tools':[{'name':'b'}],'nextCursor':'x'}]):self.assertRaises(RuntimeError,example.discover_tools,1,'synthetic')
 def test_duplicate_tool_identity_is_not_silently_merged(self):
  with patch.object(example,'rpc',side_effect=[{'tools':[{'name':'a'}],'nextCursor':'x'},{'tools':[{'name':'a'}]}]):self.assertRaises(RuntimeError,example.discover_tools,1,'synthetic')
 def test_invalid_cursor_or_missing_tools_refuses(self):
  for result in[{'tools':[],'nextCursor':''},{'tools':[],'nextCursor':1},{'nextCursor':None}]:
   with patch.object(example,'rpc',return_value=result):self.assertRaises(RuntimeError,example.discover_tools,1,'synthetic')
 def test_empty_current_grant_is_empty_without_inventing_station_permission(self):
  with patch.object(example,'rpc',return_value={'tools':[]}):self.assertEqual(example.discover_tools(1,'synthetic'),[])
if __name__=='__main__':unittest.main(verbosity=2)
