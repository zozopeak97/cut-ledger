import {test} from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {handler} from './serve.mjs';
const cli=fileURLToPath(new URL('./serve.mjs',import.meta.url));
test('serves only the app files and explains a busy or bad port',async()=>{const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));const {port}=server.address(),base=`http://127.0.0.1:${port}`;
 try{for(const path of ['/','/ui.mjs','/sample.mjs','/ledger.mjs','/otio.mjs'])assert.equal((await fetch(base+path)).status,200,path);for(const path of ['/serve.mjs','/..%2fREADME.md','/constructor'])assert.equal((await fetch(base+path)).status,404,path);
  const busy=spawnSync(process.execPath,[cli,String(port)],{encoding:'utf8',timeout:5000});assert.equal(busy.status,3);assert.match(busy.stderr,/is in use\. Try:/);
 }finally{server.close();}
 const bad=spawnSync(process.execPath,[cli,'abc'],{encoding:'utf8',timeout:5000});assert.equal(bad.status,3);assert.match(bad.stderr,/not a port number/);});
