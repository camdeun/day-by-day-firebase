// JSON-safe diffs, merged against the latest server version in a transaction.
// Separate records and separate fields can sync without losing each other's edits.
export const clone = x => JSON.parse(JSON.stringify(x));
const own = (x,k) => Object.prototype.hasOwnProperty.call(x,k);
const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x);
const safeKey = k => !['__proto__','constructor','prototype'].includes(k);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const keyField = (a,b) => ['id','month'].find(key =>
  [...a,...b].every(x=>isMap(x)&&typeof x[key]==='string'&&x[key].length>0)
  && [a,b].every(xs=>new Set(xs.map(x=>x[key])).size===xs.length)
);
export function diff(before, after) {
  if(equal(before,after)) return null;
  if(isMap(before)&&isMap(after)) {
    const changes=[];
    for(const k of new Set([...Object.keys(before),...Object.keys(after)])) {
      if(!safeKey(k)) continue;
      const change=!own(after,k)?{op:'delete'}:!own(before,k)?{op:'replace',value:clone(after[k])}:diff(before[k],after[k]);
      if(change) changes.push([k,change]);
    }
    return changes.length?{op:'object',changes}:null;
  }
  if(Array.isArray(before)&&Array.isArray(after)) {
    const key=keyField(before,after);
    if(key){
      const a=new Map(before.map(x=>[x[key],x])), b=new Map(after.map(x=>[x[key],x]));
      const changes=[];
      for(const id of new Set([...a.keys(),...b.keys()])){
        if(!b.has(id)) changes.push({id,change:{op:'delete'}});
        else if(!a.has(id)) changes.push({id,change:{op:'replace',value:clone(b.get(id))},fallback:clone(b.get(id))});
        else{
          const change=diff(a.get(id),b.get(id));
          if(change)changes.push({id,change,fallback:clone(b.get(id))});
        }
      }
      return changes.length?{op:'records',key,changes}:null;
    }
  }
  return {op:'replace',value:clone(after)};
}
export function apply(value, delta) {
  if(!delta)return clone(value);
  if(delta.op==='replace')return clone(delta.value);
  if(delta.op==='object'){
    const out=isMap(value)?clone(value):{};
    for(const [k,change] of delta.changes){
      if(!safeKey(k))continue;
      if(change.op==='delete')delete out[k];
      else out[k]=apply(out[k],change);
    }
    return out;
  }
  if(delta.op==='records'){
    const out=Array.isArray(value)?clone(value):[];
    const index=id=>out.findIndex(x=>x&&x[delta.key]===id);
    for(const {id,change,fallback} of delta.changes){
      const i=index(id);
      if(change.op==='delete'){if(i!==-1)out.splice(i,1)}
      else if(i===-1)out.push(clone(fallback??change.value))
      else out[i]=apply(out[i],change);
    }
    return out;
  }
  throw new Error('Unknown change operation');
}
export function mergeChanges(data, deltas){return deltas.reduce((value,d)=>apply(value,d),clone(data))}
