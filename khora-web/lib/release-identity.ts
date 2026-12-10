/** Hosting-neutral, non-secret release metadata. Never use request headers for identity. */
type Env = Readonly<Record<string, string | undefined>>;
type ReleaseSource = "vercel-git" | "netlify-git" | "manual-verified-clean-worktree" | "no-verificado";
export type ReleaseIdentity = { commit: string | null; branch: string | null; source: ReleaseSource; environment: string; fromGit: boolean; conflict: boolean };
const value = (v?: string): string | null => typeof v === "string" && v.trim() ? v.trim() : null;
export const validReleaseSha = (v?: string | null): string | null => {
  const s = value(v ?? undefined);
  return s && /^[a-f0-9]{40}$/i.test(s) ? s.toLowerCase() : null;
};
const branch = (v?: string): string | null => {
  const s = value(v);
  return s && s.length <= 256 && !/[\x00-\x1f\x7f]/.test(s) ? s : null;
};
const context = (v?: string): string => {
  const s = value(v);
  return s && ["production","preview","development","deploy-preview","branch-deploy","dev","local"].includes(s) ? s : "local";
};
/** Only these public provenance fields are compiled into Next; no secrets. */
export function captureNetlifyBuild(env: Env): Record<string, string> {
  const active = env.NETLIFY === "true";
  const sha = active ? validReleaseSha(env.COMMIT_REF) : null;
  if (active && !sha) throw new Error("netlify_build_commit_missing_or_invalid");
  return {
    KHORA_NETLIFY_BUILD_PROVIDER: active ? "netlify" : "",
    KHORA_NETLIFY_BUILD_SHA: sha ?? "",
    KHORA_NETLIFY_BUILD_BRANCH: active ? branch(env.BRANCH) ?? "" : "",
    KHORA_NETLIFY_BUILD_CONTEXT: active ? context(env.CONTEXT) : "",
  };
}
export function resolveReleaseIdentity(env: Env): ReleaseIdentity {
  const v1 = validReleaseSha(env.VERCEL_GIT_COMMIT_SHA);
  const v2 = validReleaseSha(env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA);
  const netlify = env.KHORA_NETLIFY_BUILD_PROVIDER === "netlify";
  const n = netlify ? validReleaseSha(env.KHORA_NETLIFY_BUILD_SHA) : null;
  const v = v1 ?? v2;
  const invalidV = Boolean((value(env.VERCEL_GIT_COMMIT_SHA) && !v1) || (value(env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA) && !v2));
  const conflict = invalidV || Boolean(v1 && v2 && v1 !== v2) || (netlify && (!n || Boolean(v)));
  const none = (conflict: boolean): ReleaseIdentity => ({
    commit: null, branch: null, source:"no-verificado",
    environment: conflict ? "no-verificado" : context(env.VERCEL_ENV), fromGit:false, conflict,
  });
  if (conflict) return none(true);
  if (netlify && n) return {commit:n,branch:branch(env.KHORA_NETLIFY_BUILD_BRANCH),source:"netlify-git",environment:context(env.KHORA_NETLIFY_BUILD_CONTEXT),fromGit:true,conflict:false};
  if (v) return {commit:v,branch:branch(env.VERCEL_GIT_COMMIT_REF),source:"vercel-git",environment:context(env.VERCEL_ENV),fromGit:true,conflict:false};
  const manual = validReleaseSha(env.KHORA_RELEASE_SHA);
  return manual ? {commit:manual,branch:branch(env.VERCEL_GIT_COMMIT_REF),source:"manual-verified-clean-worktree",environment:context(env.VERCEL_ENV),fromGit:false,conflict:false} : none(false);
}
export function getReleaseIdentity(): ReleaseIdentity {
  // Literal references are required for Next's compile-time env replacement.
  return resolveReleaseIdentity({
    KHORA_NETLIFY_BUILD_PROVIDER: process.env.KHORA_NETLIFY_BUILD_PROVIDER,
    KHORA_NETLIFY_BUILD_SHA: process.env.KHORA_NETLIFY_BUILD_SHA,
    KHORA_NETLIFY_BUILD_BRANCH: process.env.KHORA_NETLIFY_BUILD_BRANCH,
    KHORA_NETLIFY_BUILD_CONTEXT: process.env.KHORA_NETLIFY_BUILD_CONTEXT,
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
    VERCEL_ENV: process.env.VERCEL_ENV,
    KHORA_RELEASE_SHA: process.env.KHORA_RELEASE_SHA,
  });
}
