// Navigation must remain usable when browser storage is unavailable.
const fallback=new Map();
export const storage={
 getItem(key){try{return globalThis.localStorage.getItem(key)??fallback.get(key)??null;}catch{return fallback.get(key)??null;}},
 setItem(key,value){fallback.set(key,String(value));try{globalThis.localStorage.setItem(key,String(value));}catch{}},
 removeItem(key){fallback.delete(key);try{globalThis.localStorage.removeItem(key);}catch{}},
 keys(){try{return [...new Set([...Object.keys(globalThis.localStorage),...fallback.keys()])];}catch{return [...fallback.keys()];}}
};
