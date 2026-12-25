import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { makeApp, expire } from "./api.js";
let keys;
async function identity(req) {
  const issuer = env.TEAM_DOMAIN;
  if (!issuer || !env.POLICY_AUD || !env.ADMIN_EMAIL) return null;
  keys ??= createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
  try {
    const { payload } = await jwtVerify(
      req.get("cf-access-jwt-assertion"),
      keys,
      {
        issuer,
        audience: env.POLICY_AUD,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "email"],
      },
    );
    return payload.email.toLowerCase();
  } catch {
    return null;
  }
}
makeApp(env, identity).listen(3000);
export default {
  ...httpServerHandler({ port: 3000 }),
  async scheduled() {
    await expire(env.DB);
  },
};
