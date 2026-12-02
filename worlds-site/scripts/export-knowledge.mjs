import {mkdir,writeFile,rename} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createKnowledgeStore,knowledgeMetadata} from '../server/knowledge.mjs';
export async function exportKnowledge(root=process.cwd()){
 const entries=createKnowledgeStore(join(root,'data/knowledge')).list();
 const data={version:1,catalog:entries.map(knowledgeMetadata),documents:entries.filter(item=>item.visibility==='public')};
 const directory=join(root,'public');await mkdir(directory,{recursive:true});
 const file=join(directory,'knowledge.json'),temporary=file+'.tmp-'+process.pid;
 await writeFile(temporary,JSON.stringify(data,null,2)+'\n');await rename(temporary,file);return data;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{const data=await exportKnowledge();console.log(`Knowledge export: ${data.catalog.length} directory entries, ${data.documents.length} public documents.`);}catch(error){console.error(error.message);process.exitCode=1;}}
