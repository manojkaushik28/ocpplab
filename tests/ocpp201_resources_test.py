"""Original authoring/admission boundary fixtures; no database or protocol traffic."""
from pathlib import Path
from copy import deepcopy
import json,subprocess,tempfile,unittest

ROOT=Path(__file__).resolve().parents[1]
BASELINE='ocpp201-ed4-errata-2026-11-app15'
CONTEXT={'protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':'local-ocpp201-internal@1'}

def model():return {'format':'local-ocpp201-model@1',**CONTEXT,'name':' AC model ','description':'Original virtual model.','kind':'AC','maxPowerKw':22,'connectorType':'Type2','vendorName':'EV Charging Lab','wireModel':'Virtual201','firmwareVersion':None}
def fixture():return {'format':'local-ocpp201-reference@1','profile':CONTEXT['profile'],'bootResponses':[{'status':'Accepted','intervalSeconds':60}],'identities':[{'alias':'LAB_A','decision':'Accepted','validUntil':None,'cacheExpiry':None,'evseIds':None}],'logicalEpoch':'2026-12-26T00:00:00Z','meterUnit':'Wh','initialEnergyWh':1000}
def suite():return {'format':'local-ocpp201-suite@1',**CONTEXT,'name':'Registration','description':'Observe the actual boot response.','fixture':fixture(),'steps':[{'id':'connect','title':'Connect and boot','description':'Use the owned internal endpoint.','kind':'connect'}],'assertions':[{'id':'registered','title':'Registration accepted','description':'Check the observed response.','afterStep':0,'subject':'registration','expected':'Accepted','required':True}]}

class Resources201(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        parent=ROOT/'.local/dev045-resources';parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        cls.temporary=tempfile.TemporaryDirectory(prefix='control-',dir=parent);cls.addClassCleanup(cls.temporary.cleanup);cls.work=Path(cls.temporary.name)
        cls.module=cls.work/'resources.mjs'
        program='require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"esm"})'
        subprocess.run(['node','-e',program,str(ROOT/'packages/contracts/ocpp201_resources.ts'),str(cls.module)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
        cls.runner=cls.work/'run.mjs';cls.runner.write_text('''import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const api=await import(pathToFileURL(process.argv[2]).href),cases=JSON.parse(readFileSync(process.argv[3],'utf8'));
const allowed=new Set(['model201Input','fixture201Input','suite201Input','run201Input']);
const results=cases.map(item=>{if(!allowed.has(item.fn))throw new Error('Unknown fixture function.');const before=JSON.stringify(item.value);try{return {ok:true,value:api[item.fn](item.value),inputUnchanged:before===JSON.stringify(item.value)};}catch(error){return {ok:false,code:error.code,status:error.status,inputUnchanged:before===JSON.stringify(item.value)};}});console.log(JSON.stringify(results));
''')
    def invoke(self,name,values):
        path=self.work/'input.json';path.write_text(json.dumps([{'fn':name,'value':value} for value in values]));result=subprocess.run(['node',str(self.runner),str(self.module),str(path)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=15);rows=json.loads(result.stdout);self.assertTrue(all(row['inputUnchanged'] for row in rows));return rows
    def rejected(self,name,values):
        for row in self.invoke(name,values):self.assertFalse(row['ok']);self.assertEqual(row['code'],'VALIDATION_FAILED')
    def test_01_explicit_model_metadata_normalizes_without_changing_input(self):
        row=self.invoke('model201Input',[model()])[0];self.assertTrue(row['ok']);self.assertEqual(row['value']['name'],'AC model');self.assertEqual(row['value']['protocol'],'OCPP 2.0.1');self.assertIsNone(row['value']['firmwareVersion'])
    def test_02_enum_array_object_and_number_coercion_never_authorizes_model(self):
        values=[]
        for field in ['kind','connectorType','protocol','baselineId','profile']:
            for bad in [[model()[field]],{'value':model()[field]},True,1,None]:
                value=model();value[field]=bad;values.append(value)
        for change in [{'kind':'DC','connectorType':'Type2'},{'wireModel':'L'*21},{'vendorName':'L'*51},{'maxPowerKw':0},{'maxPowerKw':1001},{'foreign':True}]:values.append({**model(),**change})
        self.rejected('model201Input',values)
    def test_03_calendar_validity_and_cache_expiry_are_separate(self):
        positive=fixture();positive['identities'][0].update(validUntil='2026-12-27T00:00:00Z',cacheExpiry='2026-12-25T00:00:00Z');row=self.invoke('fixture201Input',[positive])[0];self.assertTrue(row['ok']);self.assertEqual(row['value']['identities'][0]['decision'],'Accepted')
        values=[]
        for stamp in ['2026-02-30T00:00:00Z','2026-12-26T24:00:00Z','2026-12-26T00:00:00+05:30']:
            v=fixture();v['logicalEpoch']=stamp;values.append(v)
        for until in [None,'2026-12-27T00:00:00Z']:
            v=fixture();v['identities'][0].update(decision='Expired',validUntil=until);values.append(v)
        self.rejected('fixture201Input',values)
        v=fixture();v['identities'][0].update(decision='Expired',validUntil='2026-12-25T00:00:00Z');self.assertTrue(self.invoke('fixture201Input',[v])[0]['ok'])
    def test_04_fixture_identity_topology_schedule_and_type_bounds(self):
        values=[]
        for change in [{'identities':[fixture()['identities'][0]]*2},{'identities':fixture()['identities']*65},{'bootResponses':[]},{'initialEnergyWh':0.1},{'initialEnergyWh':1000000001},{'meterUnit':['Wh']}]:values.append({**fixture(),**change})
        for evse in [[],[2],[1,1]]:
            v=fixture();v['identities'][0]['evseIds']=evse;values.append(v)
        for field in ['status']:
            v=fixture();v['bootResponses'][0][field]=['Accepted'];values.append(v)
        v=fixture();v['identities'][0]['decision']=['Accepted'];values.append(v)
        self.rejected('fixture201Input',values)
    def test_05_suite_requires_exact_version_and_explicit_owned_transport_order(self):
        v=suite();self.assertTrue(self.invoke('suite201Input',[v])[0]['ok']);values=[]
        for change in [{'format':'local-suite@4'},{'protocol':'OCPP 1.6J'},{'baselineId':'foreign'},{'workflow':{}},{'assertions':[]}]:values.append({**suite(),**change})
        for kind in ['local-start','StartTransaction','reconnect',['connect']]:
            v=suite();v['steps'][0]['kind']=kind;values.append(v)
        self.rejected('suite201Input',values)
    def test_06_assertion_identity_reference_and_expected_types_are_closed(self):
        values=[]
        for change in [{'afterStep':1},{'subject':['registration']},{'expected':['Accepted']},{'required':False},{'subject':'authorized','expected':'true'},{'subject':'event-count','expected':257},{'subject':'energy-wh','expected':1.5}]:
            v=suite();v['assertions'][0].update(change);values.append(v)
        v=suite();v['assertions']*=2;values.append(v)
        self.rejected('suite201Input',values)
    def test_07_authored_alias_and_event_schedule_cannot_escape_profile(self):
        values=[]
        for change in [{'kind':'authorize','alias':'missing'},{'kind':'meter','value':0.1},{'kind':'advance','value':1000001},{'kind':['meter']}]:
            v=suite();v['steps'].append({'id':'step2','title':'Next step','description':'Original bounded step.',**change});values.append(v)
        v=suite();v['steps'] += [{'id':'advance1','title':'Advance','description':'Bounded time.','kind':'advance','value':600000},{'id':'advance2','title':'Advance','description':'Bounded time.','kind':'advance','value':600000}];values.append(v)
        self.rejected('suite201Input',values)
    def test_08_run_rejects_legacy_overrides_and_ambiguous_identifiers(self):
        base={'stationId':'station-a','suiteRevisionId':'suite-a@1','seed':7};self.assertTrue(self.invoke('run201Input',[base])[0]['ok'])
        self.rejected('run201Input',[{**base,**extra} for extra in [{'seed':-1},{'seed':0.5},{'stationId':['station-a']},{'authorizationSelection':{}},{'catalogCase':{}},{'inputs':{}},{'trigger':{}}]])

if __name__=='__main__':unittest.main(verbosity=2)
