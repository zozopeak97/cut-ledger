import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';import {resolve} from 'node:path';
// Local only, and only the files the app needs.
const types={'/index.html':'text/html; charset=utf-8','/ui.mjs':'text/javascript','/sample.mjs':'text/javascript','/ledger.mjs':'text/javascript','/otio.mjs':'text/javascript'};
export const handler=async(req,res)=>{
 const path=req.url.split('?')[0],name=path==='/'?'/index.html':path;
 if(!Object.hasOwn(types,name))return res.writeHead(404).end('Not found');
 res.writeHead(200,{'Content-Type':types[name],'Cache-Control':'no-store'}).end(await readFile(new URL(`.${name}`,import.meta.url)));
};
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const given=process.argv[2]??'8000',port=Number(given);
 if(!/^\d+$/.test(given)||port>65535){console.error(`Cut Ledger: not a port number: ${given}`);process.exit(3);}
 const server=createServer(handler);
 server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Cut Ledger: port ${port} is in use. Try: node serve.mjs ${port<65535?port+1:8001}`:`Cut Ledger: could not start (${e.code}).`);process.exit(3);});
 server.listen(port,'127.0.0.1',()=>console.log(`Cut Ledger: open http://127.0.0.1:${server.address().port}/ (stop with Ctrl+C)`));
}
