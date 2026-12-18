# Work orders are stored in a hosted database with staff logins

Work orders, Subcontractors and Sites move out of each browser's local storage into a hosted database (such as Supabase), with a login for each staff member. Two people issue work orders, and the database is the only option considered that can hand out the next Work Order Number safely when both generate at once, and that keeps history permanently and shared.

## Considered Options

- **Google Sheet in Drive**: familiar and easy to inspect, but it cannot stop two people taking the same Work Order Number, and history can be edited by hand.
- **Exported backup file**: simplest, but not shared between staff.

## Consequences

Issuing a work order needs an internet connection; there is no offline mode.
