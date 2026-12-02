import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const code=await readFile(new URL('./embed-bridge.js',import.meta.url),'utf8');
function fixture(standalone=false){
 const listeners={},messages=[],observers=[];let size=1000,styles=0;
 const parent={postMessage:(data,origin)=>messages.push({data,origin})};
 const window={parent,addEventListener:(name,fn)=>listeners[name]=fn};
 if(standalone)window.parent=window;
 const body={get scrollHeight(){return size},get offsetHeight(){return size}};
 const document={documentElement:{classList:{add(){}}},createElement:()=>({}),head:{append(){styles++}},body,readyState:'complete',getElementById:()=>({getBoundingClientRect:()=>({height:size})})};
 class Observer{constructor(fn){this.callback=fn;observers.push(this)}observe(){}}
 vm.runInNewContext(code,{window,parent,document,location:{search:'?lx_embed=1'},URLSearchParams,ResizeObserver:Observer,MutationObserver:Observer,requestAnimationFrame:fn=>fn()});
 return {messages,parent,listeners,observers,get styles(){return styles},resize(value){size=value;observers[0].callback()}};
}
test('standalone monitor has no injected styles or observers',()=>{
 const f=fixture(true);assert.equal(f.styles,0);assert.equal(f.observers.length,0);
});
test('height channel binds to its parent origin and supports growing and shrinking content',()=>{
 const f=fixture();assert.equal(f.styles,1);assert.equal(f.messages.length,0);
 f.listeners.message({source:{},origin:'https://example.com',data:{type:'luxun-monitor:measure'}});
 assert.equal(f.messages.length,0);
 f.listeners.message({source:f.parent,origin:'http://localhost:4313',data:{type:'luxun-monitor:measure'}});
 assert.equal(f.messages.at(-1).data.height,1000);
 assert.equal(f.messages.at(-1).origin,'http://localhost:4313');
 f.resize(1700);assert.equal(f.messages.at(-1).data.height,1700);
 f.resize(700);assert.equal(f.messages.at(-1).data.height,700);
 const count=f.messages.length;
 f.listeners.message({source:f.parent,origin:'https://other.example',data:{type:'luxun-monitor:measure'}});
 assert.equal(f.messages.length,count);
});
