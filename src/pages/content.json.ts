import documents from '../generated/content.json';
export function GET() { return new Response(JSON.stringify(documents, null, 2), {headers: {'Content-Type': 'application/json; charset=utf-8'}}); }
