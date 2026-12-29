import{generateSkills}from'../../../apps/cli/skills';
const [destination,mode='create']=process.argv.slice(2);
if(!destination||!['create','update','remove','dry'].includes(mode))throw Error('OWNED_GENERATION_ARGUMENTS_REQUIRED');
console.log(JSON.stringify(generateSkills(destination,mode==='dry',mode==='update',mode==='remove')));
