// Original finite authoring graph. No execution, network, storage or normative schemas.
export const WORKFLOW_FORMAT='local-suite@3';
export const WORKFLOW_GRAPH='local-workflow@1';
export type WorkflowNode={id:string;type:'start'|'end'|'call'|'delay'|'expect'|'assert'|'fixture';step?:number};
export type WorkflowGraph={revision:typeof WORKFLOW_GRAPH;nodes:WorkflowNode[];edges:{from:string;to:string}[]};
export class WorkflowError extends Error {constructor(public field:string,message:string){super(message);}}
const fail=(message:string):never=>{throw new WorkflowError('workflow',message);};
const object=(raw:any):Record<string,any>=>{if(!raw || typeof raw!=='object' || Array.isArray(raw))fail('Use a bounded workflow object.');return raw;};
const identifier=(id:any):id is string=>typeof id==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(id) && !['constructor','prototype','__proto__'].includes(id);
export const workflowNodeType=(step:any):WorkflowNode['type']=>step.kind==='test-cache-reset'?'fixture':step.kind==='wait'?'delay':step.kind==='assert-energy'?'assert':step.kind==='assert'?['payload','schema','envelope'].includes(step.assertion?.type)?'expect':'assert':'call';
export function workflowInput(raw:unknown,steps:any[]):WorkflowGraph{
 const graph=object(raw);
 if(Object.keys(graph).some(k=>!['revision','nodes','edges'].includes(k)) || graph.revision!==WORKFLOW_GRAPH || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || steps.length<1 || steps.length>32 || graph.nodes.length!==steps.length+2 || graph.edges.length!==steps.length+1)fail('Use one finite start-to-end path with one node per executable step.');
 const nodes=new Map<string,WorkflowNode>(),next=new Map<string,string>(),incoming=new Set<string>();
 for(const rawNode of graph.nodes){const node=object(rawNode);if(Object.keys(node).some(k=>!['id','type','step'].includes(k)) || !identifier(node.id) || nodes.has(node.id) || !['start','end','call','delay','expect','assert','fixture'].includes(node.type))fail('Use unique bounded node IDs and declared node types.');
  if(['start','end'].includes(node.type)?node.step!==undefined:!Number.isInteger(node.step) || node.step<1 || node.step>steps.length)fail('Executable nodes require one valid step; start/end cannot reference steps.');
  nodes.set(node.id,{id:node.id,type:node.type,...(node.step===undefined?{}:{step:node.step})});
 }
 const starts=[...nodes.values()].filter(n=>n.type==='start'),ends=[...nodes.values()].filter(n=>n.type==='end');if(starts.length!==1 || ends.length!==1)fail('A workflow needs exactly one start and end.');
 for(const rawEdge of graph.edges){const edge=object(rawEdge);if(Object.keys(edge).some(k=>!['from','to'].includes(k)) || !nodes.has(edge.from) || !nodes.has(edge.to) || edge.from===edge.to || next.has(edge.from) || incoming.has(edge.to))fail('Unknown, repeated, branching or joining edges are not supported.');next.set(edge.from,edge.to);incoming.add(edge.to);}
 if(incoming.has(starts[0].id) || next.has(ends[0].id))fail('Start has no incoming edge; end has no outgoing edge.');
 const path:WorkflowNode[]=[],visited=new Set<string>();let node:WorkflowNode|undefined=starts[0];
 while(node){if(visited.has(node.id))fail('Loops are not supported.');visited.add(node.id);path.push(node);node=nodes.get(next.get(node.id) || '');}
 if(path.length!==nodes.size || path[path.length-1].id!==ends[0].id)fail('Every node must belong to the complete start-to-end path.');
 for(let i=1;i<path.length-1;i++)if(path[i].step!==i || path[i].type!==workflowNodeType(steps[i-1]))fail('Graph order/type must exactly match its executable typed steps.');
 return {revision:WORKFLOW_GRAPH,nodes:path,edges:path.slice(1).map((n,i)=>({from:path[i].id,to:n.id}))};
}
export function workflowForSteps(steps:any[],ids?:string[],endpoints?:[string,string]):WorkflowGraph{
 const nodes:WorkflowNode[]=[{id:endpoints?.[0] || 'workflow_start',type:'start'},...steps.map((step,i)=>({id:ids?.[i] || 'node_'+(i+1),type:workflowNodeType(step),step:i+1})),{id:endpoints?.[1] || 'workflow_end',type:'end'}];
 return workflowInput({revision:WORKFLOW_GRAPH,nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))},steps);
}
export function workflowDefinition(raw:any):any{
 const definition=object(raw);if(!Array.isArray(definition.steps))fail('Use typed executable steps.');
 const authorization=definition.formatRevision==='local-suite@4' || definition.steps.some((s:any)=>s.kind==='test-cache-reset' || s.expect==='Expired' || s.expect==='ConcurrentTx' || s.kind==='local-start' && s.expect!==undefined);
 return {...definition,formatRevision:authorization?'local-suite@4':WORKFLOW_FORMAT,workflow:definition.workflow?workflowInput(definition.workflow,definition.steps):workflowForSteps(definition.steps),tags:definition.tags || []};
}
export function editWorkflowSteps(raw:any,order:number[]):any{
 const original=workflowDefinition(raw),steps=original.steps,graph=original.workflow as WorkflowGraph;
 if(order.some(i=>!Number.isInteger(i) || i<0 || i>=steps.length) || new Set(order).size!==order.length)fail('Invalid step edit.');
 const remapped=order.map((oldIndex,newIndex)=>{const step=steps[oldIndex];if(step.kind!=='assert' || step.assertion?.step===undefined)return {...step};const source=order.indexOf(step.assertion.step-1);if(source<0 || source>=newIndex)fail('Keep each assertion after its original action; referenced actions cannot be removed.');return {...step,assertion:{...step.assertion,step:source+1}};});
 if(!remapped.length)fail('Keep at least one executable step.');
 const ids=order.map(i=>graph.nodes[i+1].id);return {...original,steps:remapped,workflow:workflowForSteps(remapped,ids,[graph.nodes[0].id,graph.nodes[graph.nodes.length-1].id])};
}
export const WORKFLOW_TEMPLATES=[{id:'registration@1',name:'Registration and heartbeat'},{id:'charging@1',name:'Internal charging lifecycle'},{id:'authorization-rejection@1',name:'Authorization rejection'}];
export function workflowTemplate(id:string):any{
 const template=WORKFLOW_TEMPLATES.find(t=>t.id===id);if(!template)fail('Select an original workflow template.');
 const steps=id==='registration@1'?[{kind:'connect'},{kind:'heartbeat'}]:id==='charging@1'?[{kind:'connect'},{kind:'authorize'},{kind:'local-start'},{kind:'meter',value:123},{kind:'assert-energy',value:123},{kind:'local-stop'}]:[{kind:'connect'},{kind:'authorize',expect:'Invalid'},{kind:'assert',assertion:{type:'payload',step:2,field:'idTagInfo.status',equals:'Invalid'}}];
 return workflowDefinition({name:template!.name,steps,tags:['original','local'],templateId:id,...(id==='authorization-rejection@1'?{reference:{authorizeStatus:'Invalid'}}:{})});
}
export function workflowJsonDiagnostic(text:string,error:unknown):string{
 const message=error instanceof Error?error.message:'Invalid JSON';const found=/position (\d+)/.exec(message);
 if(!(error instanceof SyntaxError) && !found)return 'Workflow cannot be rendered. '+message.slice(0,180);
 // Engines do not consistently include an offset. Scan JSON grammar only for a
 // diagnostic position; JSON.parse remains the source of the actual value.
 let position=0;const whitespace=()=>{while(/[\x20\t\r\n]/.test(text[position] || '\0'))position++;};
 const bad=():never=>{throw new Error('JSON syntax position');};
 const string=()=>{if(text[position++]!=='"')bad();while(position<text.length){const c=text[position++];if(c==='"')return;if(c<' ')bad();if(c==='\\'){const escaped=text[position++];if(escaped==='u'){if(!/^[a-fA-F0-9]{4}$/.test(text.slice(position,position+4)))bad();position+=4;}else if(!escaped || !'"\\/bfnrt'.includes(escaped))bad();}}bad();};
 const value=(depth:number):void=>{whitespace();if(depth>64)bad();const c=text[position];if(c==='"'){string();return;}if(c==='{' || c==='['){const close=c==='{'?'}':']';position++;whitespace();if(text[position]===close){position++;return;}while(position<text.length){if(c==='{'){whitespace();string();whitespace();if(text[position++]!==':')bad();}value(depth+1);whitespace();if(text[position]===close){position++;return;}if(text[position++]!==',')bad();}bad();}
  const token=/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(text.slice(position));if(!token)bad();position+=token![0].length;
 };
 if(!found)try{value(0);whitespace();if(position!==text.length)bad();}catch{/* Position stays at the first unavailable/invalid token. */}
 const offset=Math.min(found?Number(found[1]):position,text.length),lines=text.slice(0,offset).split('\n');return 'Invalid workflow JSON at line '+lines.length+', column '+(lines[lines.length-1].length+1)+'. Keep the draft and repair the text.';
}
