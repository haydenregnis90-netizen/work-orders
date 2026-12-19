# Attachments are kept in a database table, opened through the link's token

Files attached to a Work Order are stored in a table in the hosted database and listed by id in the Work Order's record. The link page opens one only through a database function that checks the link's token, that the link isn't revoked, and that the Work Order lists that file. This makes a revoked link stop opening its attachments at once, with nothing else to set up.

## Considered Options

- **Private file storage with signed links**: the database's file storage is the natural home for files, but only a server holding the secret key can create a link to a private file. That means writing and deploying a separate server function as well as the app.
- **File storage readable by anyone who knows a file's path**: no extra server, but the storage's access rules can't tell opening one file from listing them all, so anyone could list every attachment.

## Consequences

Attachments use database space. That's 500 MB on Supabase's free plan, shared with everything else. Photos are shrunk before upload and files are limited to 10 MB. If attachments outgrow the database, move them to file storage behind a small server function that checks the token the same way.
