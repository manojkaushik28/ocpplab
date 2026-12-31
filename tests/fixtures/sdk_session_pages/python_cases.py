"""Actual typed SDK page traversal; schema-shaped controlled urllib responses."""
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
import copy
import importlib.util
import json
import sys
import unittest

ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('paged_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')])
sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
RUN='00000000-0000-4000-8000-000000000001'
SELECTED={'runId':RUN,'stationId':'station-one','transactionState':'Start unconfirmed','runState':'Failed','from':'2026-12-28T00:00:00Z','to':'2026-12-28T00:01:00.1Z','limit':1}

def page(cursor=None,ordinal=1,selected=None,total=3):
    query=dict(selected or SELECTED);query.pop('cursor',None)
    for key in ['from','to']:
        if query.get(key):query[key]={'from':'2026-12-28T00:00:00.000Z','to':'2026-12-28T00:01:00.100Z'}[key]
    row={'id':query['runId']+'.'+str(ordinal),'runId':query['runId'],'stationId':query['stationId'],'state':query['transactionState'],'runState':query['runState'],'source':'Simulated','energyWh':None,'captureIntegrity':'Incomplete','startCapturedAt':'2026-12-28T00:00:30.000Z'}
    return {'revision':'local-session-history@1','scope':{'workspaceId':'owned','environmentId':'local'},'source':'Simulated','physicalSessions':False,'query':query,'items':[row],'nextCursor':cursor,'matchedCount':total,'returnedCount':1,'denominator':{'matched':total,'loaded':1}}

class Response:
    def __init__(self,value,status=200):self.body=json.dumps(value).encode();self.status=status
    def __enter__(self):return self
    def __exit__(self,*_):pass
    def read(self,limit):return self.body[:limit]

class TypedSessionPages(unittest.TestCase):
    def client(self,reply):
        client=sdk.Client(base_url='http://127.0.0.1:1',token='synthetic-only',workspace_id='owned',environment_id='local');self.calls=[]
        owner=self
        class Opener:
            def open(self,request,timeout):
                owner.calls.append(request.full_url)
                return reply(request)
        client.opener=Opener();return client

    def test_three_pages_keep_original_range_query_and_cursor_despite_caller_edits(self):
        values=iter([page('one',1,total=3),page('two',2,total=4),page(None,3,total=3)])
        client=self.client(lambda _:Response(next(values)));query=dict(SELECTED);iterator=client.session_history.pages(query)
        query.update({'from':'2020-01-01T00:00:00Z','runId':'caller-edit'})
        first=next(iterator);first['query']['from']='caller-edit';first['nextCursor']='caller-edit'
        rows=[first,*iterator]
        self.assertEqual([row['items'][0]['id']for row in rows],[RUN+'.1',RUN+'.2',RUN+'.3'])
        self.assertEqual([row['matchedCount']for row in rows],[3,4,3])
        self.assertIsNone(rows[0]['items'][0]['energyWh'])
        for index,url in enumerate(self.calls):
            query=parse_qs(urlsplit(url).query)
            for key,value in SELECTED.items():self.assertEqual(query[key],[str(value)])
            self.assertEqual(query.get('cursor'),None if index==0 else [['one'],['two']][index-1])

    def test_changed_or_missing_normalized_query_range_is_rejected_before_yield(self):
        for change in [lambda v:v['query'].update({'from':'2020-01-01T00:00:00.000Z'}),lambda v:v['query'].update(to=None),lambda v:v['query'].pop('from')]:
            value=page();change(value);client=self.client(lambda _:Response(value))
            with self.assertRaises(sdk.LabError)as caught:next(client.session_history.pages(SELECTED))
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)

    def test_row_capture_must_match_selected_list_start_capture_range(self):
        for capture in ['2026-12-27T23:59:59.999Z','2026-12-28T00:01:00.101Z',None,'malformed']:
            value=page();value['items'][0]['startCapturedAt']=capture;client=self.client(lambda _:Response(value))
            with self.assertRaises(sdk.LabError)as caught:next(client.session_history.pages(SELECTED))
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)

    def test_page_size_and_empty_continuation_cannot_claim_query_progress(self):
        for empty in [False,True]:
            value=page('next')
            value['items']=[]if empty else[value['items'][0],copy.deepcopy(value['items'][0])]
            value['returnedCount']=len(value['items']);value['denominator']['loaded']=len(value['items']);client=self.client(lambda _:Response(value))
            with self.assertRaises(sdk.LabError)as caught:next(client.session_history.pages(SELECTED))
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)

    def test_resumed_cursor_self_loop_is_refused_without_yield_or_refetch(self):
        client=self.client(lambda _:Response(page('original-resume')))
        with self.assertRaises(sdk.LabError)as caught:next(client.session_history.pages({**SELECTED,'cursor':'original-resume'}))
        self.assertEqual(caught.exception.code,'CURSOR_LOOP');self.assertEqual(len(self.calls),1)

    def test_third_page_failure_keeps_old_pages_but_closes_iterator_without_more_requests(self):
        for status,code in [(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED'),(400,'VALIDATION_FAILED'),(503,'EVIDENCE_LIMIT')]:
            values=iter([Response(page('one')),Response(page('two',2)),Response({'error':{'code':code,'requestId':'third-page'}},status)])
            client=self.client(lambda _:next(values));iterator=client.session_history.pages(SELECTED)
            next(iterator);next(iterator)
            with self.assertRaises(sdk.LabError)as caught:next(iterator)
            self.assertEqual((caught.exception.code,caught.exception.status,caught.exception.request_id),(code,status,'third-page'))
            with self.assertRaises(StopIteration):next(iterator)
            self.assertEqual(len(self.calls),3)

    def test_consumer_close_makes_no_next_page_request(self):
        client=self.client(lambda _:Response(page('next')));iterator=client.session_history.pages(SELECTED)
        next(iterator);iterator.close();self.assertEqual(len(self.calls),1)

    def test_inclusive_and_empty_bounds_preserve_api_range_semantics(self):
        point='2026-12-28T00:00:30.000Z'
        for selected in [{**SELECTED,'from':'2026-12-28T00:00:30Z','to':'2026-12-28T00:00:30Z'}, {**SELECTED,'from':'','to':''}]:
            value=page();value['query'].update({'from':point if selected['from']else'','to':point if selected['to']else''})
            if not selected['from']:value['items'][0].pop('startCapturedAt')
            client=self.client(lambda _:Response(value))
            self.assertEqual(client.session_history.list(selected)['returnedCount'],1)
        selected={**SELECTED};selected.pop('to')
        value=page();value['query']['to']='';client=self.client(lambda _:Response(value))
        self.assertEqual(client.session_history.list(selected)['returnedCount'],1)
        value=page();client=self.client(lambda _:Response(value))
        with self.assertRaises(sdk.LabError)as caught:client.session_history.list(selected)
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE')  # Added, unrequested upper bound.
        value=page();value.update(items=[],returnedCount=0);value['denominator']['loaded']=0
        client=self.client(lambda _:Response(value));iterator=client.session_history.pages({**SELECTED,'cursor':'end'})
        self.assertEqual(next(iterator)['matchedCount'],3)  # Empty current tail, not zero global matches.
        with self.assertRaises(StopIteration):next(iterator)
        self.assertEqual(len(self.calls),1)

    def test_interleaved_iterators_retain_separate_run_filters_and_cursors(self):
        alternate={**SELECTED,'runId':'00000000-0000-4000-8000-000000000002'}
        def reply(request):
            query=parse_qs(urlsplit(request.full_url).query);selected=SELECTED if query['runId']==[RUN]else alternate
            next_cursor='cursor-a'if selected is SELECTED else'cursor-b'
            return Response(page(None if'cursor'in query else next_cursor,selected=selected))
        client=self.client(reply);a=client.session_history.pages(SELECTED);b=client.session_history.pages(alternate)
        next(a);next(b);next(a);next(b)
        for iterator in [a,b]:
            with self.assertRaises(StopIteration):next(iterator)
        self.assertEqual([parse_qs(urlsplit(url).query).get('cursor')for url in self.calls],[None,None,['cursor-a'],['cursor-b']])

if __name__=='__main__':unittest.main(verbosity=2)
