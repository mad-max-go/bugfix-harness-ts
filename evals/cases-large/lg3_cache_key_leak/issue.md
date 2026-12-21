# Customers are seeing another company's numbers

Two different customers have now reported seeing data that belongs to a
different company. One saw invoices they had never received in their filtered
invoice list; another saw a dashboard total that was clearly not theirs.
Support confirmed that both customers had applied a filter (a status or a
region) on a screen that another company had opened a moment earlier with the
same filter.

Opening a screen with no filter at all always shows the right data. It also
only seems to happen shortly after the other company looked: after a few
minutes everything is correct again.

There is a second report, which may or may not be related: the monthly
invoice CSV download for one company contained rows from a different company.
This happened to two customers who both downloaded the same month.

The database queries are fine, each one only ever returns that company's own
rows when you run it directly.
