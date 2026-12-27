import {webhookSignature,verifyWebhookSignature} from '../packages/contracts/webhook_signature';
const key=Buffer.alloc(32,65).toString('base64'),id='12345678-1234-4123-8123-123456789abc',body='{"source":"owned-original-synthetic","amount":1}',now=1800000000;
const signature=webhookSignature(key,id,now,body);const checks=[
 {name:'roundtrip',passed:verifyWebhookSignature(key,id,String(now),body,signature,now)},
 {name:'changed-body',passed:!verifyWebhookSignature(key,id,String(now),body+' ',signature,now)},
 {name:'expired-timestamp',passed:!verifyWebhookSignature(key,id,String(now),body,signature,now+301)},
 {name:'future-timestamp',passed:!verifyWebhookSignature(key,id,String(now),body,signature,now-301)},
 {name:'changed-event',passed:!verifyWebhookSignature(key,'22345678-1234-4123-8123-123456789abc',String(now),body,signature,now)},
 {name:'unknown-version',passed:!verifyWebhookSignature(key,id,String(now),body,signature.replace('v1,','v2,'),now)},
 {name:'malformed-header',passed:!verifyWebhookSignature(key,id,String(now)+'x',body,signature,now)},
 {name:'changed-key',passed:!verifyWebhookSignature(Buffer.alloc(32,66).toString('base64'),id,String(now),body,signature,now)}];
console.log(JSON.stringify({passed:checks.every(c=>c.passed),checks}));if(checks.some(c=>!c.passed))process.exitCode=1;
