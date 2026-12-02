import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createApp} from './index.mjs';
export {createApp};

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const app=createApp();const port=Number(process.env.PORT||4313);
 app.listen(port,'127.0.0.1',()=>console.log(`Local site: http://127.0.0.1:${port}`));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.close(()=>process.exit(0)));
}
