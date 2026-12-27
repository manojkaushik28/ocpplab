/** A private local denial latch. It is never permission, source or cleanup proof. */
import {DeviceFault} from './types';
const states=new WeakMap<RuntimeNewWorkSeal,{sealed:boolean}>();
export function requireRuntimeNewWorkSeal(value:RuntimeNewWorkSeal):RuntimeNewWorkSeal{
 if(!(value instanceof RuntimeNewWorkSeal)||Object.getPrototypeOf(value)!==RuntimeNewWorkSeal.prototype||!Object.isFrozen(value)||!states.has(value))throw new DeviceFault('RUNTIME_WORK_SEAL_REQUIRED');return value;
}
export class RuntimeNewWorkSeal{
 constructor(){states.set(this,{sealed:false});Object.freeze(this);}
 seal():void{requireRuntimeNewWorkSeal(this);states.get(this)!.sealed=true;}
 assertOpen():void{requireRuntimeNewWorkSeal(this);if(states.get(this)!.sealed)throw new DeviceFault('RUNTIME_NEW_WORK_SEALED');}
}
