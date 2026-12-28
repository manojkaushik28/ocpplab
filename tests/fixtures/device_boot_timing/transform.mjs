/** Fixture-only lexical insertions. Original awaited statements stay byte-identical. */
import ts from '../../../node_modules/typescript/lib/typescript.js';
import crypto from 'node:crypto';
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');
const need=(value,code)=>{if(!value)throw Error(code);};
function all(root,predicate){const out=[];function visit(node){if(predicate(node))out.push(node);ts.forEachChild(node,visit);}visit(root);return out;}
function unwrap(node){while(ts.isParenthesizedExpression(node)||ts.isAsExpression(node))node=node.expression;return node;}
function stats(node){const value={functions:0,awaits:0,calls:0,promises:0,timers:0,queries:0,then:0};function visit(n){if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&ts.isIdentifier(n.expression.expression)&&n.expression.expression.text==='__bootTiming')return;if(ts.isFunctionLike(n))value.functions++;if(ts.isAwaitExpression(n))value.awaits++;if(ts.isCallExpression(n)){value.calls++;const name=n.expression.getText();if(['setTimeout','clearTimeout','setInterval','clearInterval'].includes(name))value.timers++;if(ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='query')value.queries++;if(ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='then')value.then++;}if(ts.isNewExpression(n)&&n.expression.getText()==='Promise')value.promises++;ts.forEachChild(n,visit);}visit(node);return value;}

export function instrumentRuntime(original){
 const sf=ts.createSourceFile('runtime.ts',original,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 need(sf.parseDiagnostics.length===0,'ORIGINAL_RUNTIME_PARSE_REQUIRED');
 const classes=sf.statements.filter(n=>ts.isClassDeclaration(n)&&n.name?.text==='AsyncDeviceRuntime');need(classes.length===1,'EXACT_RUNTIME_CLASS_REQUIRED');
 const methods=classes[0].members.filter(n=>ts.isMethodDeclaration(n)&&n.name?.getText(sf)==='callStation');need(methods.length===1,'EXACT_CALL_STATION_REQUIRED');const method=methods[0];
 const reserved=['__bootTiming','__bootCohort','__bootError'];need(all(sf,n=>ts.isIdentifier(n)&&reserved.includes(n.text)).length===0,'FRESH_OBSERVER_BINDINGS_REQUIRED');
 const peer=all(method,n=>ts.isAwaitExpression(n)&&ts.isCallExpression(n.expression)&&n.expression.expression.getText(sf)==='peer.call');need(peer.length===1,'EXACT_ORIGINAL_PEER_AWAIT_REQUIRED');
 const declaration=peer[0].parent;need(ts.isVariableDeclaration(declaration)&&declaration.name.getText(sf)==='result','ORIGINAL_RESULT_BINDING_REQUIRED');const statement=declaration.parent.parent;need(ts.isVariableStatement(statement)&&ts.isBlock(statement.parent)&&ts.isTryStatement(statement.parent.parent),'ORIGINAL_TRY_SCOPE_REQUIRED');const work=statement.parent.parent;need(!work.catchClause&&!!work.finallyBlock,'ORIGINAL_FINALLY_REQUIRED');
 const waits=all(work.tryBlock,n=>ts.isAwaitExpression(n)&&ts.isCallExpression(n.expression)&&ts.isPropertyAccessExpression(n.expression.expression)&&n.expression.expression.name.text==='wait'&&unwrap(n.expression.expression.expression).getText(sf)==='replyGuard');need(waits.length===2&&waits.every(n=>ts.isExpressionStatement(n.parent)),'EXACT_TWO_ORIGINAL_GUARD_AWAITS_REQUIRED');
 const frames=all(work.tryBlock,n=>ts.isAwaitExpression(n)&&ts.isCallExpression(n.expression)&&n.expression.expression.getText(sf)==='this.ports.source.requireFrame'&&n.expression.arguments[0]?.getText(sf)==='result.responseSource');need(frames.length===1&&ts.isExpressionStatement(frames[0].parent),'EXACT_ORIGINAL_RESPONSE_PROOF_REQUIRED');
 const returns=all(work.tryBlock,n=>ts.isReturnStatement(n)&&n.expression?.getText(sf)==='result');need(returns.length===1,'EXACT_ORIGINAL_RESULT_RETURN_REQUIRED');
 const finallyToken=work.getChildren(sf).filter(n=>n.kind===ts.SyntaxKind.FinallyKeyword);need(finallyToken.length===1,'EXACT_FINALLY_TOKEN_REQUIRED');
 const edits=[];const add=(at,text,label)=>edits.push({at,text,label,order:edits.length});
 add(0,"import {bootTiming as __bootTiming} from './boot-timing-observer';\n",'FixtureOnlyImport');
 add(work.getStart(sf),"const __bootCohort=__bootTiming.begin(action);",'FirstBootPeerAwait');
 add(statement.end,"__bootTiming.point(__bootCohort,'PeerCompleted');",'ActualPeerPromiseFulfilled');
 for(let index=0;index<2;index++){const n=index+1;add(waits[index].parent.getStart(sf),`__bootTiming.point(__bootCohort,'ReplyGuardWait${n}');`,'BeforeOriginalGuard'+n);add(waits[index].parent.end,`__bootTiming.point(__bootCohort,'ReplyGuardResumed${n}');`,'OriginalGuardResumed'+n);}
 add(frames[0].parent.getStart(sf),"__bootTiming.point(__bootCohort,'ResponseSourceProof');",'BeforeOriginalFrameProof');
 add(frames[0].parent.end,"__bootTiming.point(__bootCohort,'ResponseSourceProven');",'OriginalFrameProofResumed');
 add(returns[0].getStart(sf),"__bootTiming.point(__bootCohort,'Completed');",'BeforeOriginalResultReturn');
 add(finallyToken[0].getStart(sf),'catch(__bootError){__bootTiming.unwind(__bootCohort);throw __bootError;}','ObserveUnwindRethrowExactValue');
 add(work.finallyBlock.end-1,'__bootTiming.end(__bootCohort);','AfterOriginalRelease');
 edits.sort((a,b)=>a.at-b.at||a.order-b.order);let cursor=0,output='';const manifest=[];
 for(const edit of edits){need(edit.at>=cursor,'INSERTIONS_ONLY_REQUIRED');output+=original.slice(cursor,edit.at);const start=output.length;output+=edit.text;manifest.push({...edit,generatedStart:start,generatedEnd:output.length});cursor=edit.at;}output+=original.slice(cursor);
 let recovered='',last=0;for(const edit of manifest){need(output.slice(edit.generatedStart,edit.generatedEnd)===edit.text,'EXACT_INSERTION_BYTES_REQUIRED');recovered+=output.slice(last,edit.generatedStart);last=edit.generatedEnd;}recovered+=output.slice(last);need(recovered===original,'BYTE_INVERSE_FAILED');
 const observed=ts.createSourceFile('runtime.ts',output,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);need(observed.parseDiagnostics.length===0,'OBSERVED_RUNTIME_PARSE_REQUIRED');const observedMethod=all(observed,n=>ts.isMethodDeclaration(n)&&n.name?.getText(observed)==='callStation');need(observedMethod.length===1,'OBSERVED_METHOD_REQUIRED');need(JSON.stringify(stats(method))===JSON.stringify(stats(observedMethod[0])),'ORIGINAL_CALL_AWAIT_CALLBACK_COUNTS_CHANGED');
 return {text:output,originalMethod:method.getText(sf),observedMethod:observedMethod[0].getText(observed),manifest,proof:{originalSha256:hash(original),observedSha256:hash(output),byteInverse:true,freshObserverBindings:reserved,original:stats(method),observed:stats(observedMethod[0]),originalClockAndTimerCallsUnchanged:true,elapsed:'Unavailable_NoAdditionalClockCalls'}};
}

export function recoverRuntime(observed,manifest){let last=0,out='';for(const edit of manifest){need(observed.slice(edit.generatedStart,edit.generatedEnd)===edit.text,'RECOVERY_INPUT_CHANGED');out+=observed.slice(last,edit.generatedStart);last=edit.generatedEnd;}return out+observed.slice(last);}
