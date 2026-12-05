# Usage numbers are off around midnight

Customers are writing in about their daily usage numbers. The pattern is
always the same: something that happened right at midnight seems to be
counted twice. For example, one customer has an event stamped at exactly
midnight their time, and it shows up in the total for the day that just ended
and again in the total for the new day.

Because of this, the seven daily numbers for a week add up to more than the
weekly number, and the same thing happens at the start of a month: the first
event of the month is billed in two invoices. Customers in other time zones
see it too, just at a different hour.

Events in the middle of the day are fine, the time zone conversion looks
right, and nothing is missing, only extra. I don't think the events
themselves are being stored twice.
