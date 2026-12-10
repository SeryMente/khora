import type { PoolConfig } from "pg";

type Env=Readonly<Record<string,string|undefined>>;
// These options do not override endpoint, credentials or TLS. Unknown options fail closed
// until reviewed against the actual provider's connection contract.
const allowed=new Set(["sslmode","channel_binding","application_name","options","connect_timeout","keepalives","keepalives_idle","keepalives_interval","keepalives_count","sslnegotiation"]);
export function securePostgresOptions(connectionString:string,env:Env=process.env):PoolConfig & {enableChannelBinding:boolean} {
  let url:URL;
  try{url=new URL(connectionString);}catch{throw new Error("postgres_connection_string_invalid");}
  if(!["postgres:","postgresql:"].includes(url.protocol)||!url.hostname||url.hash||!url.pathname||url.pathname==="/")throw new Error("postgres_connection_string_invalid");
  const host=url.hostname.toLowerCase();
  const loopback=["localhost","127.0.0.1","[::1]"].includes(host);
  if(!loopback&&(!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)||/^\d+(?:\.\d+){3}$/.test(host)||!url.username||!url.password))throw new Error("postgres_remote_endpoint_invalid");
  const seen=new Set<string>();
  for(const [key] of url.searchParams){
    if(!allowed.has(key)||seen.has(key))throw new Error("postgres_connection_option_unapproved");
    seen.add(key);
  }
  const mode=url.searchParams.get("sslmode");
  const localAllowed=env.NODE_ENV!=="production"||(env.CI==="true"&&env.PLAYWRIGHT_TEST_RUN==="1");
  if(loopback&&!localAllowed)throw new Error("postgres_production_loopback_forbidden");
  if(mode!==null&&!["disable","require","verify-ca","verify-full"].includes(mode))throw new Error("postgres_tls_mode_unapproved");
  if(!loopback&&mode==="disable")throw new Error("postgres_tls_required");
  const plaintext=loopback&&(mode===null||mode==="disable");
  const binding=url.searchParams.get("channel_binding");
  if(binding!==null&&!["disable","prefer","require"].includes(binding))throw new Error("postgres_channel_binding_invalid");
  if(plaintext&&binding==="require")throw new Error("postgres_channel_binding_requires_tls");
  const negotiation=url.searchParams.get("sslnegotiation");
  if(negotiation!==null&&negotiation!=="postgres")throw new Error("postgres_tls_negotiation_unapproved");
  // pg replaces ssl when sslmode etc. appear in connectionString. Remove them before
  // supplying the verified settings. All other SSL override options are rejected above.
  url.searchParams.delete("sslmode");
  url.searchParams.delete("channel_binding");
  url.searchParams.delete("sslnegotiation");
  if(url.searchParams.size===0)url.search="";
  return {
    connectionString:url.toString(),
    ssl:plaintext?false:{rejectUnauthorized:true,servername:host==="[::1]"?"::1":host},
    enableChannelBinding:!plaintext&&binding!=="disable",
  };
}
