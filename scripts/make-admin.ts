/** Promotes an existing user to admin. Usage: npm run make-admin -- you@example.com */
import "./load-env";
import { setAdminByEmail } from "../src/server/data/account";

async function main() {
  const email = process.argv[2];
  if (!email || !email.includes("@")) {
    console.error("Usage: npm run make-admin -- you@example.com");
    process.exit(1);
  }
  const ok = await setAdminByEmail(email);
  if (!ok) {
    console.error(`No profile found for ${email}. Sign up and log in once first, then run this again.`);
    process.exit(1);
  }
  console.log(`✓ ${email} is now an admin. Visit /admin.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
