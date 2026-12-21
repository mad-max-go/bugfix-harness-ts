# Some customer settings refuse to switch off

We let each organisation (and each user) override the standard settings. A
few of those overrides are silently ignored, and it is always the same kind:
the ones that turn something down or clear it.

Examples from support tickets:

- An organisation switched off the new checkout for itself. The standard
  setting has it on, and they still get the new checkout.
- A user set the nightly digest email to go out at midnight (hour 0). It still
  goes out at 9am, which is the standard time.
- An admin cleared the banner message (empty text) and the old standard banner
  keeps showing.
- An organisation marked its seat limit as "unlimited" and is still held to
  the standard limit.

Turning things on, or changing a value to some other value, works fine, and so
does overriding one nested setting without losing the others. I checked the
saved overrides in the admin screen and they are stored correctly, so the
problem is in what the app actually uses afterwards.
