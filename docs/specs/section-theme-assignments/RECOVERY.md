# Recovering site appearance

The Core recovery console at `/admin/recovery` renders independently of the
site layout and theme. A visitor continues through the canonical sign-in form
in a Core presentation. Existing Identity rules govern password, one-time
codes, external sign-in, MFA, restrictions and session revocation.

A signed-in administrator with `settings.manage` can restore the built-in
Unified design and return Section assignments to inheritance. A separate
action clears active site custom CSS. Site History keeps the prior values. A
whole-site maintenance notice follows the existing access policy.

The recovery write checks the same-site Origin, requires the revision shown
in the console, and uses the existing Settings transaction for current
authority, the configuration claim, history and audit. If a valid setting
changed since the page opened, reopen the console before retrying. A damaged
configuration that fails strict parsing is held for repair.

Verify canonical sign-in with a local password and configured second factor,
permission denial, Origin, stale revision, recorded history and recovery
from CSS that hides the regular page body. Exercise the console at narrow
and wide widths and inspect keyboard navigation and axe findings.
