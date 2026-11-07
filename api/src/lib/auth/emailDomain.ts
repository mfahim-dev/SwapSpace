// Campus rule: only university email addresses may use SwapSpace.
// The domain must match EXACTLY one in the list. So with ["cuiatd.edu.pk"]:
//   ali@cuiatd.edu.pk            allowed
//   ali@evilcuiatd.edu.pk        rejected (not the same domain)
//   ali@cuiatd.edu.pk.evil.com   rejected (ends somewhere else)
//   ali@sub.cuiatd.edu.pk        rejected (subdomains must be listed explicitly)
export function isAllowedEmail(email: string, allowedDomains: readonly string[]): boolean {
  const at = email.lastIndexOf("@");
  if (at <= 0) return false; // no "@", or nothing before it

  const domain = email.slice(at + 1).toLowerCase();
  return allowedDomains.includes(domain);
}
