# Customers charged twice when they press Pay twice

A few customers have been charged twice for a single order. Support's
finding is that they pressed the Pay button twice in quick succession (or the
mobile app resent the request because the first answer was slow). Both
attempts carried the same reference, and both went through: two identical
payments, two receipts with different numbers, and the order total in our
books is double.

What does work: if the same payment is sent again a bit later, after the
first one has finished, the customer correctly gets the original receipt back
and is not charged again. Payments that the bank declines can also be retried
with the same reference and go through when the card is fine, which is what we
want.

So it is only when the two requests are in flight at the same moment. Refunds
and the fraud checks behave normally.
