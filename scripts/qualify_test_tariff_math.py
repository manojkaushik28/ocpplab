#!/usr/bin/env python3
"""Independent Python Fraction oracle for promoted arithmetic under actual Perry.

Build first from the project root:
  python3 scripts/build_native.py --source apps/api/test-tariff-math-qualification.ts --output .local/dev053/arithmetic/native-probe
Then run:
  python3 scripts/qualify_test_tariff_math.py

The probe and corpus are synthetic, have no account/provider dependencies and
exercise arithmetic only. Product integration remains a separate qualification.
"""
from fractions import Fraction
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json
import random
import subprocess
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
HERE=ROOT/'.local/dev053/arithmetic'
HERE.mkdir(parents=True,exist_ok=True)
RNG=random.Random(530064)
CASES=[]
EXPECTED=[]

def case(op, expected=None, error=None, label=None, **values):
    ident=label or str(len(CASES)+1)
    CASES.append(dict(id=ident,op=op,**values))
    EXPECTED.append((ident,expected,error))

def bounded(op,a,b):
    result=a+b if op=='add' else a*b
    if len(str(result))>64:case(op,a=str(a),b=str(b),error='CALCULATION_LIMIT')
    else:case(op,a=str(a),b=str(b),expected=str(result))

def half_up(numerator,denominator):
    q,r=divmod(numerator,denominator)
    return {'quotient':str(q),'remainder':str(r),'denominator':str(denominator),
            'amountMinor':str(q+(r*2>=denominator)), 'roundedUp':r*2>=denominator,
            'tie':r*2==denominator,'rounding':'HalfUp'}

def money(minor):
    return f'{minor//100}.{minor%100:02d}'

def canonical(value):
    return value.rstrip('0').rstrip('.') if '.' in value else value

def expected_cost(value):
    # Fraction parses decimal strings independently; no binary-float monetary path.
    lines=[];subtotal=0
    for component in value['components']:
        kind=component['kind'];rate=Fraction(component['rate']);r6=int(rate*1000000)
        if kind=='Energy':
            quantity=canonical(value['energyWh']);q=Fraction(quantity);q6=int(q*1000000)
            numerator=q6*r6*100;denominator=10**15;unit='Wh'
            exact_minor=q*rate*Fraction(100,1000)
        elif kind=='ElapsedTime':
            quantity=value['elapsedMs'];q=Fraction(quantity);q6=None
            numerator=int(quantity)*r6*100;denominator=3600000000000;unit='ms'
            exact_minor=q*rate*Fraction(100,3600000)
        else:
            quantity='1';q6=None;numerator=r6*100;denominator=1000000;unit='session'
            exact_minor=rate*100
        assert Fraction(numerator,denominator)==exact_minor
        rounding=half_up(numerator,denominator);amount=int(rounding['amountMinor']);subtotal+=amount
        lines.append(dict(rounding,kind=kind,rate=canonical(component['rate']),rateScaled6=str(r6),
                          quantity=quantity,quantityUnit=unit,quantityScaled6=None if q6 is None else str(q6),
                          numerator=str(numerator),amount=money(amount)))
    tax_numerator=subtotal*value['basisPoints'];tax=half_up(tax_numerator,10000)
    tax_minor=int(tax['amountMinor']);total=subtotal+tax_minor
    return dict(revision='local-test-cost@1',currency=value['currency'],precision=2,
                componentOrder=[c['kind'] for c in value['components']],components=lines,
                subtotalMinor=str(subtotal),subtotal=money(subtotal),
                tax=dict(tax,mode='Exclusive',basisPoints=value['basisPoints'],numerator=str(tax_numerator),amount=money(tax_minor)),
                taxMinor=str(tax_minor),totalMinor=str(total),total=money(total))

def cost(value,label=None,total=None):
    expected=expected_cost(value)
    if total is not None:assert expected['total']==total
    case('cost',input=value,expected=expected,label=label)

def configured(parts,energy=None,time=None,tax=0,currency='INR'):
    value={'currency':currency,'components':[{'kind':k,'rate':r} for k,r in parts], 'basisPoints':tax}
    if energy is not None:value['energyWh']=energy
    if time is not None:value['elapsedMs']=time
    return value

# Six documented authored arithmetic examples. Captured endpoint eligibility is separate.
cost(configured([('Energy','8.50'),('ElapsedTime','60'),('Flat','1')],'1500','90000',1800),label='TCOST-01',total='18.00')
cost(configured([('Energy','0.05'),('Flat','0.005')],'100'),label='TCOST-02',total='0.02')
cost(configured([('Energy','100')],'0.1'),label='TCOST-03',total='0.01')
cost(configured([('ElapsedTime','1')],time='1800000'),label='TCOST-04',total='0.50')
cost(configured([('Energy','0')],'0'),label='TCOST-05',total='0.00')
cost(configured([('ElapsedTime','1')],time='1'),label='TCOST-06',total='0.00')

for amount in ['0','1','9','10','99','100','101','999','1'+'0'*63,'9'*64]:
    case('format',value=amount,expected=money(int(amount)))
for value in ['0','1','8.50','999999.999999','0.000001','1.000000']:
    case('rate',value=value,expected={'text':canonical(value),'scaled6':str(int(Fraction(value)*1000000))})
for value in ['0','0.000001','0.1000000','9007199254740991','9007199254740990.999999']:
    case('wh',value=value,expected={'text':canonical(value),'scaled6':str(int(Fraction(value)*1000000))})
for value in ['0','1','9007199254740991']:case('time',value=value,expected=value)

for _ in range(220):
    a=RNG.randrange(10**RNG.randrange(1,65));b=RNG.randrange(10**RNG.randrange(1,65))
    bounded('add',a,b);bounded('multiply',a,b)
    case('compare',a=str(a),b=str(b),expected=(a>b)-(a<b))
    case('subtract',a=str(a),b=str(b),expected=str(a-b) if a>=b else None,error=None if a>=b else 'NEGATIVE_RESULT')
    denominator=b or 1;q,r=divmod(a,denominator)
    case('divide',a=str(a),b=str(denominator),expected={'quotient':str(q),'remainder':str(r)})
    case('round',a=str(a),b=str(denominator),expected=half_up(a,denominator))

for denominator in [2,10,10000,1000000,3600000000000,10**63+1,10**64-1]:
    for numerator in sorted({0,denominator//2,max(0,denominator//2-1),min(10**64-1,denominator//2+1),denominator-1,denominator}):
        case('round',a=str(numerator),b=str(denominator),expected=half_up(numerator,denominator))
bounded('add',10**64-1,1);bounded('multiply',10**63,10)
bounded('multiply',10**63,1);bounded('multiply',10**64-1,0)
case('divide',a='1',b='0',error='DIVISION_BY_ZERO')
case('round',a='1',b='0',error='DIVISION_BY_ZERO')
for malformed in ['', '00','01','-1','+1','1.0','1e3',' 1','1 ',None,True,1,[],{}]:
    for op in ['add','subtract','compare','multiply','divide','round']:
        case(op,a=malformed,b='1',error='INVALID_INTEGER')
case('add',a='1'*65,b='0',error='CALCULATION_LIMIT')
case('format',value='1'*65,error='CALCULATION_LIMIT')

for malformed in ['', '00','01','-1','+1','.1','1.','1e3','1,000',' 1','1 ','NaN','Infinity',None,True,1,[],{}]:
    case('rate',value=malformed,error='INVALID_DECIMAL')
    case('wh',value=malformed,error='INVALID_DECIMAL')
case('rate',value='1000000',error='RATE_OUT_OF_RANGE')
case('rate',value='1.0000000',error='PRECISION_UNSUPPORTED')
case('rate',value='0.0000001',error='PRECISION_UNSUPPORTED')
case('wh',value='0.0000001',error='PRECISION_UNSUPPORTED')
case('wh',value='9007199254740991.000001',error='ENERGY_UNAVAILABLE')
case('wh',value='9007199254740992',error='ENERGY_UNAVAILABLE')
case('wh',value='1'*129,error='CALCULATION_LIMIT')
case('time',value='9007199254740992',error='TIME_UNAVAILABLE')

for amount in ['0.004999','0.005','0.005001','0.014999','0.015','0.015001','999999.999999']:
    for tax in [0,1,5000,10000]:cost(configured([('Flat',amount)],tax=tax))
for _ in range(180):
    rates=[f'{RNG.randrange(1000000)}.{RNG.randrange(1000000):06d}' for _ in range(3)]
    kinds=RNG.sample(['Energy','ElapsedTime','Flat'],RNG.randrange(1,4))
    parts=[(kind,rates[['Energy','ElapsedTime','Flat'].index(kind)]) for kind in kinds]
    energy=f'{RNG.randrange(1000000000)}.{RNG.randrange(1000000):06d}'
    cost(configured(parts,energy,str(RNG.randrange(10**15)),RNG.randrange(10001),RNG.choice(['INR','USD','EUR'])))
for energy in ['9007199254740991','9007199254740990.999999']:
    cost(configured([('Energy','999999.999999'),('ElapsedTime','999999.999999'),('Flat','999999.999999')],energy,'9007199254740991',10000))

for value,error in [
    (configured([]),'INVALID_COMPONENT'),
    (configured([('Flat','1'),('Flat','2')]),'INVALID_COMPONENT'),
    (configured([('Unknown','1')]),'INVALID_COMPONENT'),
    (configured([('Flat','1')],currency='GBP'),'INVALID_CURRENCY'),
    (configured([('Energy','1')]),'QUANTITY_REQUIRED'),
    (configured([('ElapsedTime','1')]),'QUANTITY_REQUIRED'),
    (configured([('Flat','1')],tax=-1),'INVALID_TAX'),
    (configured([('Flat','1')],tax=10001),'INVALID_TAX'),
    (configured([('Flat','1')],tax=0.5),'INVALID_TAX'),
    (configured([('Flat','1')],tax='0'),'INVALID_TAX'),
]:case('cost',input=value,error=error)

source=HERE/'promoted-cases.json';source.write_text(json.dumps(CASES,separators=(',',':'))+'\n')
binary=HERE/'native-probe'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
build=json.loads((HERE/'native-probe.build.json').read_text())
if build['entrypoint']!='apps/api/test-tariff-math-qualification.ts' or build['binary_sha256']!=sha(binary):
    raise RuntimeError('Rebuild the promoted qualification entrypoint and isolated native-probe before running this oracle.')
typecheck_command=[str(ROOT/'node_modules/.bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','ES2022','--moduleResolution','Bundler','--skipLibCheck','packages/contracts/test_tariff_math.ts','apps/api/test-tariff-math-qualification.ts']
typecheck=subprocess.run(typecheck_command,cwd=ROOT,capture_output=True,text=True,timeout=45)
(HERE/'promoted-typecheck.log').write_text(typecheck.stdout+typecheck.stderr)
if typecheck.returncode:raise RuntimeError('Promoted arithmetic strict TypeScript checking failed; inspect the isolated log.')
pin_paths=[ROOT/'packages/contracts/test_tariff_math.ts',ROOT/'apps/api/test-tariff-math-qualification.ts',ROOT/'scripts/qualify_test_tariff_math.py',binary,source]
pins={str(path.relative_to(ROOT)):sha(path) for path in pin_paths}
started=time.monotonic()
result=subprocess.run([str(binary),str(source)],cwd=ROOT,capture_output=True,text=True,timeout=90)
runtime_seconds=round(time.monotonic()-started,6)
(HERE/'promoted-native-stdout.json').write_text(result.stdout)
(HERE/'promoted-native-stderr.log').write_text(result.stderr)
if result.returncode:raise RuntimeError(f'Actual native arithmetic probe exited{result.returncode}; inspect .local/dev053/arithmetic/promoted-native-stderr.log.')
observed=json.loads(result.stdout)
if len(observed)!=len(EXPECTED):raise AssertionError('Actual native result count does not match the independent corpus.')
failures=[]
for actual,(ident,expected,error) in zip(observed,EXPECTED):
    valid=actual.get('id')==ident and (actual.get('ok') is False and actual.get('code')==error if error else actual.get('ok') is True and actual.get('result')==expected)
    if not valid:failures.append({'id':ident,'actual':actual,'expectedError':error,'expected':expected})
(HERE/'promoted-failures.json').write_text(json.dumps(failures,indent=2)+'\n')
if pins!={str(path.relative_to(ROOT)):sha(path) for path in pin_paths}:raise RuntimeError('Owned arithmetic inputs changed during native qualification.')
report={'task':'DEV053','track':'Promoted exact arithmetic only','recordedAt':datetime.now(timezone.utc).isoformat(),
        'status':'Passed' if not failures else 'Failed','nativeExitCode':result.returncode,'cases':len(CASES),'passed':len(CASES)-len(failures),'failed':len(failures),
        'runtimeSeconds':runtime_seconds,'artifactPinsUnchanged':True,
        'strictTypecheck':{'status':'Passed','command':' '.join(typecheck_command),'log':'.local/dev053/arithmetic/promoted-typecheck.log'},
        'oracle':'Independent Python integers and fractions.Fraction; deterministic random seed530064. All six document arithmetic fixtures checked with exact expected totals.',
        'platform':sys.platform,'productIntegration':'Not run','sourcePins':pins,'build':build,
        'coverage':['64-digit add/subtract/compare/multiply/divide/remainder','Half-up exact/below/tie/above thresholds including64-digit denominators','Six original document examples','Rate/Wh/time normalization and canonical precision2 money display','Independent exact full component/tax breakdowns and line-before-tax rounding','Zero, maximum safe energy/time, all three currencies, component order','Malformed decimal/integer/type, missing quantity, duplicate component, unsupported currency/tax, negative-result/division-by-zero and overflow errors'],
        'limitations':['Arithmetic qualification only; captured-session eligibility, current authorization, database persistence, station/association binding, retention, UI and client/API/catalog integration are not implemented or qualified by this probe.','Fractional Wh examples are authored arithmetic fixtures, not claims of fractional whole-register OCPP start/stop endpoints. Existing energyRegister source eligibility must be checked before passing a captured quantity to the math module.','The typed helper accepts normalized fields; the future API normalizer must enforce closed input objects, source/quantity eligibility and Unknown states.','Only the exact arithmetic module, native qualification entrypoint and independent oracle driver were promoted. No API, operation catalog, database migration, console, generated client or normal runtime was changed; product integration is Not run. No owner credential was inspected or used.'],
        'logs':{'nativeResults':'.local/dev053/arithmetic/promoted-native-stdout.json','nativeStderr':'.local/dev053/arithmetic/promoted-native-stderr.log','failures':'.local/dev053/arithmetic/promoted-failures.json'}}
(ROOT/'docs/planning/evidence/dev053-exact-arithmetic.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({key:report[key] for key in ['status','cases','passed','failed']}))
if failures:sys.exit(1)
