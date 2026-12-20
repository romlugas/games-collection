import { readFile, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';

export async function startPreview() {
  const source = await readFile('frontend/mock-server.mjs','utf8');
  const start = source.lastIndexOf('server.listen(PORT,');
  if (start < 0) throw Error('Review mock listener');
  const temp = new URL('../frontend/.audit-'+randomUUID()+'.mjs',import.meta.url);
  const password = randomUUID();
  process.argv.push('--password='+password);
  await writeFile(temp,source.slice(0,start)+'export { server };');
  const { server } = await import(temp.href).finally(()=>unlink(temp));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {server,origin:'http://127.0.0.1:'+server.address().port,password};
}
