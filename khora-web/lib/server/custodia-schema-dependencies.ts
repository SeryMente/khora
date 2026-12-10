/** Scoped, read-only profiles for the archive/revision dependences.
 * No runtime DDL and no promise of global grants or fence coverage. */
export type CustodiaDependency="correcciones"|"timing"|"incidentes"|"hallazgos"|"propuestas"|"fragmentos";
const types:Record<string,string[]>={u:["uuid"],s:["text"],h:["character(64)"],hs:["character(64)","text"],i:["integer"],t:["timestamp with time zone"],r:["real"],j:["jsonb"]};
type Profile={tables:Record<string,string>;keys:Record<string,string[]>;fks?:Record<string,string>};
const profiles:Record<CustodiaDependency,Profile>={
 correcciones:{
 tables:{
 volcado:"id:u! texto_original:s editado_en:t ediciones:i",
 correccion:"id:u! volcado_id:u antes:s! despues:s! creado_en:t! version_desde:i version_hasta:i",
 volcado_version:"id:u! volcado_id:u! version:i! texto:s! sha256:h! chars:i! motivo:s creado_en:t!",
 volcado_revision_auditoria:"id:u! volcado_id:u! accion:s! estado_anterior:s estado_nuevo:s version:i sha256:hs usuario:s created_at:t!"
 },keys:{volcado:["id"],correccion:["id"],volcado_version:["id","volcado_id version"],volcado_revision_auditoria:["id"]}},
 timing:{
 tables:{volcado_palabra_timing:"id:u! volcado_id:u! version:i! sha256:s! palabra:s! char_inicio:i! char_fin:i! start_ms:i! end_ms:i! part_index:i! fuente_timing:s! confianza:r! created_at:t!"},
 keys:{volcado_palabra_timing:["id"]},fks:{"volcado_palabra_timing.volcado_id":"volcado"}},
 incidentes:{
 tables:{volcado_incidente:"id:u! volcado_id:u! tipo:s! severidad:s! origen:s! estado:s! primera_deteccion:t! ultima_deteccion:t! reconocido_por:s reconocido_en:t resuelto_por:s resuelto_en:t codigo_resolucion:s evidencia:j version_afectada:i sha256_afectado:s",volcado_incidente_auditoria:"id:u! incidente_id:u! volcado_id:u! accion:s! estado_anterior:s estado_nuevo:s usuario:s codigo_resolucion:s evidencia:j created_at:t!"},
 keys:{volcado_incidente:["id","volcado_id tipo"],volcado_incidente_auditoria:["id"]},fks:{"volcado_incidente.volcado_id":"volcado","volcado_incidente_auditoria.volcado_id":"volcado","volcado_incidente_auditoria.incidente_id":"volcado_incidente"}},
 hallazgos:{
 tables:{volcado_hallazgo:"id:u! volcado_id:u! version:i! sha256:s! fingerprint:s! familia:s! origen:s! char_inicio:i! char_fin:i! texto_original:s! sugerencia:s! regla:s! tipo_categoria:s! severidad:s! confianza:r! estado:s! explicacion:s codigo_resolucion:s resuelto_por:s resuelto_en:t created_at:t!"},
 keys:{volcado_hallazgo:["id","volcado_id version fingerprint"]},fks:{"volcado_hallazgo.volcado_id":"volcado"}},
 propuestas:{
 tables:{volcado_propuesta_correccion:"id:u! volcado_id:u! version:i! sha256:s! terna:s! start_pos:i! end_pos:i! texto_original_exacto:s! reemplazo:s! categoria:s! regla:s! explicacion:s! confianza:r! proveedor:s! modelo:s! sello:s! estado:s! created_at:t! updated_at:t!"},
 keys:{volcado_propuesta_correccion:["id"]},fks:{"volcado_propuesta_correccion.volcado_id":"volcado"}},
 fragmentos:{
 tables:{volcado_fragmento_anclado:"id:u! volcado_id:u! version:i! sha256:s! terna:s! start_pos:i! end_pos:i! cita_exacta:s! hash_fragmento:h! sello:s! created_at:t!"},
 keys:{volcado_fragmento_anclado:["id"]},fks:{"volcado_fragmento_anclado.volcado_id":"volcado"}}
};
export const CUSTODIA_DEPENDENCY_SQL="WITH required AS (\n SELECT x.\"table\" AS table_name,x.\"column\" AS column_name,x.types,x.required\n FROM pg_catalog.jsonb_to_recordset($1::jsonb) AS x(\"table\" text,\"column\" text,types text[],required boolean)\n), keys AS (\n SELECT x.\"table\" AS table_name,x.columns FROM pg_catalog.jsonb_to_recordset($2::jsonb) AS x(\"table\" text,columns text[])\n), fks AS (\n SELECT x.\"table\" AS table_name,x.\"column\" AS column_name,x.target\n FROM pg_catalog.jsonb_to_recordset($3::jsonb) AS x(\"table\" text,\"column\" text,target text)\n), rels AS (\n SELECT c.oid,c.relname,c.relowner FROM pg_catalog.pg_class c\n JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace\n WHERE n.nspname='public' AND c.relkind='r'\n AND c.relname IN (SELECT table_name FROM required)\n), defects AS (\n SELECT 'column:'||r.table_name||'.'||r.column_name AS defect\n FROM required r LEFT JOIN rels t ON t.relname=r.table_name\n LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attname=r.column_name AND a.attnum>0 AND NOT a.attisdropped\n WHERE a.attnum IS NULL OR NOT (pg_catalog.format_type(a.atttypid,a.atttypmod)=ANY(r.types))\n OR (r.required AND NOT a.attnotnull)\n UNION ALL SELECT 'resolution:'||t.relname FROM rels t\n WHERE pg_catalog.to_regclass(pg_catalog.quote_ident(t.relname)) IS DISTINCT FROM t.oid\n UNION ALL SELECT 'owner:'||t.relname FROM rels t\n WHERE pg_catalog.pg_has_role(current_user,t.relowner,'MEMBER')\n UNION ALL SELECT 'select:'||t.relname FROM rels t\n WHERE NOT pg_catalog.has_table_privilege(current_user,t.oid,'SELECT')\n UNION ALL SELECT 'runtime_role' WHERE current_user<>session_user OR NOT EXISTS(\n SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname=current_user AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreaterole AND NOT r.rolcreatedb AND NOT r.rolreplication AND NOT r.rolbypassrls)\n UNION ALL SELECT 'schema_create' WHERE pg_catalog.has_schema_privilege(current_user,'public','CREATE')\n UNION ALL SELECT 'unique:'||k.table_name||':'||pg_catalog.array_to_string(k.columns,',') FROM keys k\n WHERE NOT EXISTS (\n SELECT 1 FROM rels t JOIN pg_catalog.pg_index i ON i.indrelid=t.oid\n WHERE t.relname=k.table_name AND i.indisunique AND i.indisvalid AND i.indisready AND i.indimmediate\n AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnkeyatts=pg_catalog.cardinality(k.columns)\n AND ARRAY(SELECT a.attname::text FROM pg_catalog.unnest(i.indkey::smallint[]) WITH ORDINALITY z(attnum,ord)\n JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=z.attnum WHERE z.ord<=i.indnkeyatts ORDER BY z.ord)=k.columns)\n UNION ALL SELECT 'fk:'||k.table_name||'.'||k.column_name FROM fks k\n WHERE NOT EXISTS(\n SELECT 1 FROM rels t JOIN pg_catalog.pg_constraint c ON c.conrelid=t.oid\n JOIN pg_catalog.pg_class target ON target.oid=c.confrelid\n JOIN pg_catalog.pg_namespace n ON n.oid=target.relnamespace\n JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attname=k.column_name AND NOT a.attisdropped\n JOIN pg_catalog.pg_attribute b ON b.attrelid=target.oid AND b.attname='id' AND NOT b.attisdropped\n WHERE t.relname=k.table_name AND target.relname=k.target AND n.nspname='public'\n AND c.contype='f' AND c.convalidated AND c.confdeltype='c'\n AND c.conkey=ARRAY[a.attnum] AND c.confkey=ARRAY[b.attnum])\n)\nSELECT defect FROM defects ORDER BY defect";
type Query=(sql:string,args:unknown[])=>Promise<{rows:{defect:string}[]}>;
export async function verifyCustodiaDependency(query:Query,group:CustodiaDependency):Promise<void>{
 if(!Object.hasOwn(profiles,group))throw Error("custodia_schema_profile_invalid");
 const p=profiles[group],columns=Object.entries(p.tables).flatMap(([table,fields])=>fields.split(" ").map(field=>{
  const [column,kind]=field.split(":");return {table,column,types:types[kind.replace(/!$/,"")],required:kind.endsWith("!")};
 }));
 const keys=Object.entries(p.keys).flatMap(([table,values])=>values.map(x=>({table,columns:x.split(" ")})));
 const fks=Object.entries(p.fks??{}).map(([key,target])=>{const [table,column]=key.split(".");return{table,column,target};});
 const result=await query(CUSTODIA_DEPENDENCY_SQL,[JSON.stringify(columns),JSON.stringify(keys),JSON.stringify(fks)]);
 if(!Array.isArray(result.rows)||result.rows.length!==0)throw Error("custodia_schema_not_ready");
}
