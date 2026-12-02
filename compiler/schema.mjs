// The compiler's closed public contract, expressed as JSON Schema 2020-12.
// validateSchema implements only the keywords used here, with no dependency or
// coercion. It is also usable at public-IR ingestion boundaries.
const string = {type: 'string', maxLength: 65536};
const strings = {type: 'array', maxItems: 256, items: string};
const enumeration = values => ({type: 'string', enum: values});
const object = (properties, required = Object.keys(properties)) => ({type: 'object', properties, required, additionalProperties: false});
export const publicMetadataSchema = object({
  title: string, description: string, summary: string,
  layout: enumeration(['article']), lang: enumeration(['zh', 'en']),
  status: enumeration(['draft', 'published']),
  world: enumeration(['spring','summer','autumn','winter']),
  tags: strings, date: string, kind: string, category: string, series: string,
  revisionStatus: string, updatedAt: string, revisionNote: string,
}, ['title','description','layout','lang','status','tags']);
const node = {$ref: '#/$defs/node'};
const nodes = {type: 'array', maxItems: 20000, items: node};
const nullableString = {oneOf: [string, {type:'null'}]};
const boolean = {type:'boolean'};
const integer = {type:'integer', minimum: 1, maximum: 20000};
const variants = [];
function variant(type, properties = {}, optional = []) {
  const fields = {type: {const:type}, id: string, ...properties};
  variants.push(object(fields, Object.keys(fields).filter(key => !optional.includes(key))));
}
for (const type of ['text','inlineCode']) variant(type, {value: string});
for (const type of ['paragraph','strong','emphasis','delete','blockquote','listItem']) {
  variant(type, {children:nodes, ...(type === 'listItem' ? {checked:{oneOf:[boolean,{type:'null'}]}} : {})});
}
variant('heading', {depth:{type:'integer',minimum:1,maximum:6}, slug:string, children:nodes});
for (const type of ['break','thematicBreak']) variant(type);
variant('code', {lang:nullableString,meta:nullableString,value:string});
variant('literalBlock', {value:string,reason:string});
variant('mermaid', {source:string,renderer:{const:'mermaid-v1'}});
variant('math', {display:boolean,tex:string,renderer:{const:'tex-v1'}});
variant('list', {ordered:boolean,start:integer,spread:boolean,items:nodes}, ['start']);
variant('table', {align:{type:'array',items:{oneOf:[enumeration(['left','right','center']),{type:'null'}]}},header:{type:'array',items:nodes},rows:{type:'array',items:{type:'array',items:nodes}}});
variant('link', {url:string,title:string,children:nodes}, ['title']);
variant('image', {url:string,title:string,alt:string}, ['title']);
variant('callout', {variant:enumeration(['note','warning','tip']),title:nodes,children:nodes});
variant('details', {summary:nodes,open:boolean,children:nodes});
variant('footnoteReference', {number:integer,target:string,referenceId:string});
variant('footnoteDefinition', {number:integer,target:string,references:strings,children:nodes});
variant('footnotes', {items:nodes});
export const siteIRSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://luxun.example/schema/site-ir-1.0.0.json',
  ...object({schemaVersion:{const:'1.0.0'},documentId:string,valid:boolean,frontmatter:publicMetadataSchema,blocks:nodes,footnotes:nodes,
    dependencies:{type:'array',items:object({path:string,sha256:{type:'string',pattern:'^[a-f0-9]{64}$'}})},
    diagnostics:{type:'array',items:object({severity:enumeration(['error','warning']),code:string,message:string,file:string,position:{type:'object'}},['severity','code','message','file'])}}),
  $defs: {node:{oneOf:variants}},
};

export function validateSchema(value, schema = siteIRSchema) {
  const errors = [];
  function check(item, rule, path, depth = 0) {
    if (depth > 128) { errors.push(`${path}: depth limit`); return; }
    if (rule.$ref) return check(item, siteIRSchema.$defs[rule.$ref.split('/').at(-1)], path, depth + 1);
    if (rule.oneOf) {
      let matches = 0;
      for (const option of rule.oneOf) {
        const count = errors.length; check(item, option, path, depth + 1);
        if (errors.length === count) matches++;
        errors.length = count;
      }
      if (matches !== 1) errors.push(`${path}: expected exactly one schema variant`);
      return;
    }
    if ('const' in rule && item !== rule.const) errors.push(`${path}: invalid constant`);
    if (rule.enum && !rule.enum.includes(item)) errors.push(`${path}: invalid enum`);
    const type = item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item;
    if (rule.type && (rule.type === 'integer' ? !Number.isInteger(item) : type !== rule.type)) { errors.push(`${path}: expected ${rule.type}`); return; }
    if (typeof item === 'number' && (!Number.isFinite(item) || item < (rule.minimum ?? -Infinity) || item > (rule.maximum ?? Infinity))) errors.push(`${path}: number out of bounds`);
    if (typeof item === 'string' && (item.length > (rule.maxLength ?? Infinity) || (rule.pattern && !new RegExp(rule.pattern).test(item)))) errors.push(`${path}: string constraint`);
    if (Array.isArray(item)) {
      if (item.length > (rule.maxItems ?? Infinity)) errors.push(`${path}: too many items`);
      if (rule.items) item.forEach((child,index) => check(child,rule.items,`${path}[${index}]`,depth + 1));
    } else if (type === 'object') {
      for (const key of rule.required || []) if (!Object.hasOwn(item,key)) errors.push(`${path}.${key}: required`);
      for (const [key,child] of Object.entries(item)) {
        if (Object.hasOwn(rule.properties || {},key)) check(child,rule.properties[key],`${path}.${key}`,depth + 1);
        else if (rule.additionalProperties === false) errors.push(`${path}.${key}: unexpected property`);
      }
    }
  }
  check(value,schema,'$');
  return errors;
}
